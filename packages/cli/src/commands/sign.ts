import { parseArgs } from 'node:util';
import {
  ClaimError,
  claimFromJSON,
  claimToJSON,
  claimType,
  fromHex,
  issuerPublicKey,
  randomClaimId,
  sha256,
  signClaim,
  toHex,
  type Claim,
  type ClaimContext,
  type IssuerSecret,
} from '@coreflow/sdk';
import {
  CliFailure,
  EXIT_IO_OR_ENV,
  EXIT_OK,
  EXIT_USAGE_OR_INPUT,
  EXIT_VERIFICATION_FAILED,
  type ExitCode,
} from '../exitCodes.js';
import { nowSeconds, parseHexStrict, parseU64Strict, resolveNetworkPassphrase } from '../format.js';
import { assertNoSecretCliArgs, emitJson, readTextInput, scrubSecrets, type CliIO } from '../io.js';

const HEX64_RE = /^[0-9a-fA-F]{64}$/;

function parseIssuerSecret(rawValue: string, sourceLabel: string): IssuerSecret {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    throw new CliFailure(
      EXIT_IO_OR_ENV,
      'EmptySecret',
      `Issuer secret from ${sourceLabel} is empty.`,
      'Provide a valid S... Ed25519 secret strkey or a 64-character hex 32-byte seed.',
    );
  }
  if (HEX64_RE.test(trimmed)) {
    return fromHex(trimmed);
  }
  if (/^S[A-Z2-7]{55}$/.test(trimmed)) {
    return trimmed;
  }
  // Deliberately never echo rawValue or trimmed in the error message.
  throw new CliFailure(
    EXIT_USAGE_OR_INPUT,
    'InvalidSecretFormat',
    `Issuer secret from ${sourceLabel} is invalid: expected an S... Ed25519 strkey or a 64-character hex 32-byte seed.`,
  );
}

function hashOrHex32(value: string, mode: 'claimType' | 'subject'): Uint8Array {
  if (HEX64_RE.test(value.trim())) {
    return fromHex(value.trim());
  }
  return mode === 'claimType' ? claimType(value) : sha256(value);
}

export async function runSign(argv: string[], io: CliIO, jsonMode: boolean): Promise<ExitCode> {
  assertNoSecretCliArgs(argv);

  const parsed = parseArgs({
    args: argv,
    options: {
      claim: { type: 'string' },
      network: { type: 'string' },
      'network-passphrase': { type: 'string' },
      contract: { type: 'string' },
      'key-env': { type: 'string' },
      'key-file': { type: 'string' },
      'claim-type': { type: 'string' },
      subject: { type: 'string' },
      payload: { type: 'string' },
      'payload-hash': { type: 'string' },
      'payload-encoding': { type: 'string' },
      replay: { type: 'string' },
      nonce: { type: 'string' },
      'claim-id': { type: 'string' },
      'issued-at': { type: 'string' },
      'expires-at': { type: 'string' },
      ttl: { type: 'string' },
      json: { type: 'boolean', default: false },
    },
    allowPositionals: false,
    strict: true,
  });

  const v = parsed.values;
  const useJson = jsonMode || Boolean(v.json);

  if (v['key-env'] !== undefined && v['key-file'] !== undefined) {
    throw new CliFailure(
      EXIT_USAGE_OR_INPUT,
      'InvalidInput',
      'Pass either --key-env or --key-file, not both.',
    );
  }

  let rawSecret: string;
  let secretSourceLabel: string;
  if (v['key-file'] !== undefined) {
    secretSourceLabel = `file "${v['key-file']}"`;
    rawSecret = await readTextInput(v['key-file'], io, 'key file');
  } else {
    const envName = v['key-env'] ?? 'COREFLOW_ISSUER_SECRET';
    secretSourceLabel = `environment variable ${envName}`;
    const envVal = io.env[envName];
    if (envVal === undefined || envVal.trim().length === 0) {
      throw new CliFailure(
        EXIT_IO_OR_ENV,
        'MissingSecretEnv',
        `Environment variable ${envName} is not set or is empty.`,
        `Export ${envName} or pass --key-file <path>. Never pass secrets as CLI arguments.`,
      );
    }
    rawSecret = envVal;
  }

  const loadedSecrets = [rawSecret, rawSecret.trim()].filter((s) => s.length > 0);

  try {
    const issuerSecret = parseIssuerSecret(rawSecret, secretSourceLabel);
    let derivedIssuer: Uint8Array;
    try {
      derivedIssuer = issuerPublicKey(issuerSecret);
    } catch {
      throw new CliFailure(
        EXIT_USAGE_OR_INPUT,
        'InvalidSecretFormat',
        `Issuer secret from ${secretSourceLabel} could not be parsed as a valid Ed25519 key.`,
      );
    }

    let claim: Claim;
    let bundleCtx: Partial<ClaimContext> = {};

    if (v.claim !== undefined) {
      const rawClaimText = await readTextInput(v.claim, io, 'claim file');
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(rawClaimText);
      } catch {
        throw new CliFailure(EXIT_USAGE_OR_INPUT, 'InvalidInput', 'Claim input is not valid JSON.');
      }

      let claimObj: Record<string, unknown>;
      if (
        typeof parsedJson === 'object' &&
        parsedJson !== null &&
        !Array.isArray(parsedJson) &&
        'claim' in parsedJson &&
        typeof (parsedJson as Record<string, unknown>).claim === 'object'
      ) {
        const bundle = parsedJson as Record<string, unknown>;
        claimObj = { ...(bundle.claim as Record<string, unknown>) };
        if (typeof bundle.context === 'object' && bundle.context !== null) {
          const c = bundle.context as Record<string, unknown>;
          if (typeof c.networkPassphrase === 'string') bundleCtx.networkPassphrase = c.networkPassphrase;
          else if (typeof c.network_passphrase === 'string') bundleCtx.networkPassphrase = c.network_passphrase;
          if (typeof c.contractId === 'string') bundleCtx.contractId = c.contractId;
          else if (typeof c.contract_id === 'string') bundleCtx.contractId = c.contract_id;
        }
      } else if (typeof parsedJson === 'object' && parsedJson !== null && !Array.isArray(parsedJson)) {
        claimObj = { ...(parsedJson as Record<string, unknown>) };
      } else {
        throw new CliFailure(EXIT_USAGE_OR_INPUT, 'InvalidInput', 'Claim JSON must be an object.');
      }

      if (claimObj.issuer === undefined) {
        claimObj.issuer = toHex(derivedIssuer);
      }
      claim = claimFromJSON(claimObj);
    } else {
      if (!v['claim-type']) {
        throw new CliFailure(EXIT_USAGE_OR_INPUT, 'InvalidInput', 'Missing --claim or --claim-type.');
      }
      if (!v.subject) {
        throw new CliFailure(EXIT_USAGE_OR_INPUT, 'InvalidInput', 'Missing --subject.');
      }
      let payloadHash: Uint8Array;
      if (v['payload-hash'] !== undefined) {
        payloadHash = parseHexStrict(v['payload-hash'], '--payload-hash', 32);
      } else if (v.payload !== undefined) {
        payloadHash = sha256(v.payload);
      } else {
        throw new CliFailure(EXIT_USAGE_OR_INPUT, 'InvalidInput', 'Provide either --payload or --payload-hash.');
      }

      const encodingRaw = (v['payload-encoding'] ?? 'raw').toLowerCase();
      if (encodingRaw !== 'raw' && encodingRaw !== 'xdr') {
        throw new CliFailure(EXIT_USAGE_OR_INPUT, 'InvalidInput', '--payload-encoding must be "raw" or "xdr".');
      }

      const replayRaw = (v.replay ?? 'sequence').toLowerCase();
      let replay: Claim['replay'];
      if (replayRaw === 'sequence') {
        const nonce = v.nonce !== undefined ? parseU64Strict(v.nonce, '--nonce') : 0n;
        replay = { mode: 'sequence', nonce };
      } else if (replayRaw === 'unique-id') {
        const claimId =
          v['claim-id'] === undefined || v['claim-id'] === 'random'
            ? randomClaimId()
            : parseHexStrict(v['claim-id'], '--claim-id', 32);
        replay = { mode: 'unique-id', claimId };
      } else {
        throw new CliFailure(EXIT_USAGE_OR_INPUT, 'InvalidInput', '--replay must be "sequence" or "unique-id".');
      }

      const issuedAt = v['issued-at'] !== undefined ? parseU64Strict(v['issued-at'], '--issued-at') : nowSeconds();
      let expiresAt: bigint;
      if (v['expires-at'] !== undefined) {
        expiresAt = parseU64Strict(v['expires-at'], '--expires-at');
      } else if (v.ttl !== undefined) {
        expiresAt = issuedAt + parseU64Strict(v.ttl, '--ttl');
      } else {
        expiresAt = issuedAt + 900n;
      }

      claim = {
        issuer: derivedIssuer,
        claimType: hashOrHex32(v['claim-type'], 'claimType'),
        subject: hashOrHex32(v.subject, 'subject'),
        payloadHash,
        payloadEncoding: encodingRaw,
        replay,
        issuedAt,
        expiresAt,
      };
    }

    const networkPassphrase =
      resolveNetworkPassphrase(v.network, v['network-passphrase']) ?? bundleCtx.networkPassphrase;
    const contractId = v.contract ?? bundleCtx.contractId;
    if (!networkPassphrase) {
      throw new CliFailure(EXIT_USAGE_OR_INPUT, 'InvalidInput', 'Missing --network or --network-passphrase.');
    }
    if (!contractId) {
      throw new CliFailure(EXIT_USAGE_OR_INPUT, 'InvalidInput', 'Missing --contract <C...>.');
    }

    const ctx: ClaimContext = { networkPassphrase, contractId };
    const { preimage, signature } = signClaim(claim, ctx, issuerSecret);
    const claimJson = claimToJSON(claim);
    const preimageHex = toHex(preimage);
    const signatureHex = toHex(signature);

    if (useJson) {
      emitJson(
        io,
        {
          ok: true,
          exitCode: EXIT_OK,
          claim: claimJson,
          context: ctx,
          preimageHex,
          signatureHex,
        },
        loadedSecrets,
      );
      return EXIT_OK;
    }

    const lines = [
      `Signed claim for contract ${contractId}`,
      `Network:   ${networkPassphrase}`,
      `Preimage:  ${preimageHex}`,
      `Signature: ${signatureHex}`,
    ];
    io.stdout(scrubSecrets(lines.join('\n') + '\n', loadedSecrets));
    return EXIT_OK;
  } catch (err) {
    if (err instanceof CliFailure) {
      throw new CliFailure(
        err.exitCode,
        err.code,
        scrubSecrets(err.message, loadedSecrets),
        err.nextStep ? scrubSecrets(err.nextStep, loadedSecrets) : undefined,
      );
    }
    if (err instanceof ClaimError) {
      const code = err.code === 'IssuerMismatch' || err.code === 'InvalidReplayFields' ? EXIT_VERIFICATION_FAILED : EXIT_USAGE_OR_INPUT;
      throw new CliFailure(
        code,
        err.code,
        scrubSecrets(err.message, loadedSecrets),
        scrubSecrets(err.nextStep, loadedSecrets),
      );
    }
    const detail = err instanceof Error ? scrubSecrets(err.message, loadedSecrets) : 'Unexpected signing error.';
    throw new CliFailure(EXIT_USAGE_OR_INPUT, 'SignError', detail);
  }
}
