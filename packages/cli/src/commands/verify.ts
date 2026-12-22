import { parseArgs } from 'node:util';
import {
  ClaimError,
  claimFromJSON,
  encodeClaim,
  toHex,
  verifyClaim,
  type Claim,
  type ClaimContext,
  type ClaimErrorCode,
} from '@coreflow/sdk';
import { onChainCodeFor } from '../catalog.js';
import {
  CliFailure,
  EXIT_OK,
  EXIT_USAGE_OR_INPUT,
  EXIT_VERIFICATION_FAILED,
  type ExitCode,
} from '../exitCodes.js';
import { nowSeconds, parseHexStrict, parseU64Strict, resolveNetworkPassphrase } from '../format.js';
import { emitJson, readTextInput, type CliIO } from '../io.js';

export type StepStatus = 'pass' | 'fail' | 'not-reached' | 'contract-only';

export interface VerificationStep {
  n: number;
  id: 'registry' | 'window' | 'expiry' | 'replay-fields' | 'replay-state' | 'signature' | 'consume';
  title: string;
  rule: string;
  status: StepStatus;
  note?: string;
}

export interface VerificationFailure {
  code: ClaimErrorCode;
  message: string;
  nextStep: string;
  onChainCode?: number;
}

const STEPS: Omit<VerificationStep, 'status'>[] = [
  {
    n: 1,
    id: 'registry',
    title: 'Issuer registered',
    rule: "The issuer key is in the contract's issuer registry (1101).",
    note: 'Registry state lives on-chain. Only the contract can check it.',
  },
  { n: 2, id: 'window', title: 'Validity window', rule: 'expires_at is later than issued_at (1102).' },
  { n: 3, id: 'expiry', title: 'Not expired', rule: 'The current time is at or before expires_at (1103).' },
  {
    n: 4,
    id: 'replay-fields',
    title: 'Replay fields',
    rule: 'Sequence claims carry a zero claim_id; unique-id claims carry nonce 0 (1104).',
  },
  {
    n: 5,
    id: 'replay-state',
    title: 'Not replayed',
    rule: 'Sequence: nonce equals the next expected value (1105). Unique-id: never accepted before (1106).',
    note: 'Replay state lives on-chain. Only the contract can check it.',
  },
  {
    n: 6,
    id: 'signature',
    title: 'Signature',
    rule: 'Ed25519 over the 256-byte preimage, rebuilt for this network and contract.',
  },
  {
    n: 7,
    id: 'consume',
    title: 'Consume',
    rule: 'The contract stores nonce + 1 (overflow is 1107) or records the claim_id.',
    note: 'A write the contract makes when it accepts the claim.',
  },
];

const OFF_CHAIN: [VerificationStep['id'], ClaimErrorCode][] = [
  ['window', 'InvalidWindow'],
  ['expiry', 'ClaimExpired'],
  ['replay-fields', 'InvalidReplayFields'],
  ['signature', 'InvalidSignature'],
];

function failureOf(error: ClaimError): VerificationFailure {
  return {
    code: error.code,
    message: error.message,
    nextStep: error.nextStep,
    onChainCode: onChainCodeFor(error.code),
  };
}

/**
 * Mirrors apps/workbench/src/lib/verification.ts `runVerification` verbatim so
 * CLI output and Workbench golden files agree on every check and error code.
 */
export function evaluateVerification(claim: Claim, ctx: ClaimContext, signature: Uint8Array, now: bigint) {
  let preimageHex: string | undefined;
  try {
    preimageHex = toHex(encodeClaim(claim, ctx));
  } catch (e) {
    if (!(e instanceof ClaimError)) throw e;
    return {
      ok: false,
      steps: STEPS.map((s) => ({ ...s, status: (s.note ? 'contract-only' : 'not-reached') as StepStatus })),
      inputError: failureOf(e),
      now,
    };
  }

  let failure: VerificationFailure | undefined;
  let inputError: VerificationFailure | undefined;
  try {
    verifyClaim(claim, ctx, signature, { now });
  } catch (e) {
    if (!(e instanceof ClaimError)) throw e;
    if (e.code === 'InvalidInput') inputError = failureOf(e);
    else failure = failureOf(e);
  }

  const failedAt = failure ? OFF_CHAIN.findIndex(([, code]) => code === failure!.code) : -1;
  const steps = STEPS.map((s): VerificationStep => {
    if (s.note) return { ...s, status: 'contract-only' };
    if (inputError) return { ...s, status: 'not-reached' };
    const index = OFF_CHAIN.findIndex(([id]) => id === s.id);
    if (failure && failedAt === -1) return { ...s, status: 'not-reached' };
    if (failedAt === -1) return { ...s, status: 'pass' };
    if (index < failedAt) return { ...s, status: 'pass' };
    if (index === failedAt) return { ...s, status: 'fail' };
    return { ...s, status: 'not-reached' };
  });

  return { ok: !failure && !inputError, steps, failure, inputError, preimageHex, now };
}

export async function runVerify(argv: string[], io: CliIO, jsonMode: boolean): Promise<ExitCode> {
  const parsed = parseArgs({
    args: argv,
    options: {
      claim: { type: 'string' },
      signature: { type: 'string' },
      network: { type: 'string' },
      'network-passphrase': { type: 'string' },
      contract: { type: 'string' },
      now: { type: 'string' },
      json: { type: 'boolean', default: false },
    },
    allowPositionals: false,
    strict: true,
  });

  const v = parsed.values;
  const useJson = jsonMode || Boolean(v.json);

  if (!v.claim) {
    throw new CliFailure(EXIT_USAGE_OR_INPUT, 'InvalidInput', 'Missing --claim <file|->.');
  }

  const rawText = await readTextInput(v.claim, io, 'claim file');
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    throw new CliFailure(EXIT_USAGE_OR_INPUT, 'InvalidInput', 'Claim input is not valid JSON.');
  }

  let rawClaim: unknown = parsedJson;
  let bundlePassphrase: string | undefined;
  let bundleContractId: string | undefined;
  let bundleSignatureHex: string | undefined;

  if (
    typeof parsedJson === 'object' &&
    parsedJson !== null &&
    !Array.isArray(parsedJson) &&
    'claim' in parsedJson &&
    typeof (parsedJson as Record<string, unknown>).claim === 'object'
  ) {
    const bundle = parsedJson as Record<string, unknown>;
    rawClaim = bundle.claim;
    if (typeof bundle.signatureHex === 'string') bundleSignatureHex = bundle.signatureHex;
    else if (typeof bundle.signature === 'string') bundleSignatureHex = bundle.signature;
    else if (typeof bundle.signature_hex === 'string') bundleSignatureHex = bundle.signature_hex;

    if (typeof bundle.context === 'object' && bundle.context !== null) {
      const c = bundle.context as Record<string, unknown>;
      if (typeof c.networkPassphrase === 'string') bundlePassphrase = c.networkPassphrase;
      else if (typeof c.network_passphrase === 'string') bundlePassphrase = c.network_passphrase;
      if (typeof c.contractId === 'string') bundleContractId = c.contractId;
      else if (typeof c.contract_id === 'string') bundleContractId = c.contract_id;
    }
  }

  let claim: Claim;
  try {
    claim = claimFromJSON(rawClaim);
  } catch (e) {
    if (e instanceof ClaimError) {
      throw new CliFailure(EXIT_USAGE_OR_INPUT, e.code, e.message, e.nextStep);
    }
    throw e;
  }

  const sigHex = v.signature ?? bundleSignatureHex;
  if (!sigHex) {
    throw new CliFailure(EXIT_USAGE_OR_INPUT, 'InvalidInput', 'Missing --signature <64-byte-hex> (or bundle signatureHex).');
  }
  const signature = parseHexStrict(sigHex, 'signature', 64);

  const networkPassphrase = resolveNetworkPassphrase(v.network, v['network-passphrase']) ?? bundlePassphrase;
  const contractId = v.contract ?? bundleContractId;
  if (!networkPassphrase) {
    throw new CliFailure(EXIT_USAGE_OR_INPUT, 'InvalidInput', 'Missing --network or --network-passphrase.');
  }
  if (!contractId) {
    throw new CliFailure(EXIT_USAGE_OR_INPUT, 'InvalidInput', 'Missing --contract <C...>.');
  }

  const now = v.now !== undefined ? parseU64Strict(v.now, '--now') : nowSeconds();
  const report = evaluateVerification(claim, { networkPassphrase, contractId }, signature, now);
  const exitCode: ExitCode = report.ok
    ? EXIT_OK
    : report.inputError
      ? EXIT_USAGE_OR_INPUT
      : EXIT_VERIFICATION_FAILED;

  if (useJson) {
    emitJson(io, {
      ok: report.ok,
      exitCode,
      now: report.now.toString(),
      ...(report.preimageHex ? { preimageHex: report.preimageHex } : {}),
      steps: report.steps,
      ...(report.failure ? { failure: report.failure } : {}),
      ...(report.inputError ? { inputError: report.inputError } : {}),
    });
    return exitCode;
  }

  const lines: string[] = [
    report.ok ? 'PASS: All off-chain verification checks succeeded.' : 'FAIL: Off-chain verification failed.',
    ...report.steps.map((s) => `  [${s.status.toUpperCase().padEnd(13)}] ${s.n}. ${s.title} — ${s.rule}`),
  ];
  const err = report.failure ?? report.inputError;
  if (err) {
    const label = err.onChainCode !== undefined ? `${err.code} (#${err.onChainCode})` : err.code;
    lines.push(`Error: ${label}: ${err.message}`);
    lines.push(`Next step: ${err.nextStep}`);
  }
  io.stdout(lines.join('\n') + '\n');
  return exitCode;
}
