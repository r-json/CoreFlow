import { parseArgs } from 'node:util';
import { claimType, issuerFromStrkey, toHex } from '@coreflow/sdk';
import { isClaimUsed, readIssuerStatus, readNextNonce, type StateEntry } from '@coreflow/sdk/rpc';
import { readClaimInput } from '../claimInput.js';
import { CliFailure, EXIT_OK, EXIT_USAGE_OR_INPUT, type ExitCode } from '../exitCodes.js';
import { cleanHex, parseHexStrict } from '../format.js';
import { emitJson, type CliIO } from '../io.js';
import { RPC_FLAGS, STATUS_TEXT, requireContract, rpcOptions, withRpc } from '../rpcInput.js';

const usage = (message: string) => new CliFailure(EXIT_USAGE_OR_INPUT, 'InvalidInput', message);

/** What to look up. The issuer is always read; the other two only when asked for. */
interface Query {
  issuer: Uint8Array;
  scope?: { claimType: Uint8Array; subject: Uint8Array };
  claimId?: Uint8Array;
}

function entryLine(name: string, entry: StateEntry): string {
  const until = entry.status === 'live' ? ` until ledger ${entry.liveUntilLedgerSeq}` : '';
  return `    ${name}, ${entry.durability} storage: ${STATUS_TEXT[entry.status]}${until}`;
}

export async function runState(argv: string[], io: CliIO, jsonMode: boolean): Promise<ExitCode> {
  const { values: v } = parseArgs({
    args: argv,
    options: {
      ...RPC_FLAGS,
      claim: { type: 'string' },
      issuer: { type: 'string' },
      'claim-type': { type: 'string' },
      subject: { type: 'string' },
      'claim-id': { type: 'string' },
    },
    allowPositionals: false,
    strict: true,
  });

  const file = v.claim ? await readClaimInput(v.claim, io) : undefined;
  const contractId = requireContract(v.contract ?? file?.contractId);

  let query: Query;
  if (file) {
    if (v.issuer || v['claim-type'] || v.subject || v['claim-id']) {
      throw usage('Pass --claim, or --issuer with its own flags, not both.');
    }
    const { issuer, claimType: type, subject, replay } = file.claim;
    query =
      replay.mode === 'sequence'
        ? { issuer, scope: { claimType: type, subject } }
        : { issuer, claimId: replay.claimId };
  } else {
    if (!v.issuer) throw usage('Missing --issuer <G...|hex> (or --claim <file|->).');
    if (Boolean(v['claim-type']) !== Boolean(v.subject)) {
      throw usage('A nonce is counted per claim type and subject: pass both --claim-type and --subject.');
    }
    const type = v['claim-type'];
    query = {
      issuer: v.issuer.startsWith('G') ? await withRpc(async () => issuerFromStrkey(v.issuer!)) : parseHexStrict(v.issuer, '--issuer', 32),
      ...(type && v.subject
        ? {
            scope: {
              claimType: /^[0-9a-f]{64}$/.test(cleanHex(type)) ? parseHexStrict(type, '--claim-type', 32) : claimType(type),
              subject: parseHexStrict(v.subject, '--subject', 32),
            },
          }
        : {}),
      ...(v['claim-id'] ? { claimId: parseHexStrict(v['claim-id'], '--claim-id', 32) } : {}),
    };
  }

  const options = rpcOptions(v, io, file?.networkPassphrase);
  const { issuer, scope, claimId } = query;
  const [status, nonce, used] = await withRpc(() =>
    Promise.all([
      readIssuerStatus(contractId, issuer, options),
      scope ? readNextNonce(contractId, { issuer, ...scope }, options) : undefined,
      claimId ? isClaimUsed(contractId, { issuer, claimId }, options) : undefined,
    ]),
  );
  const { latestLedger } = status.entry;

  if (jsonMode || v.json) {
    emitJson(io, {
      ok: true,
      exitCode: EXIT_OK,
      network: 'testnet',
      contractId,
      latestLedger,
      issuer: { publicKey: toHex(issuer), ...status },
      ...(nonce ? { sequence: { nextNonce: nonce.nextNonce.toString(), entry: nonce.entry } } : {}),
      ...(used ? { uniqueId: { claimId: toHex(claimId!), ...used } } : {}),
    });
    return EXIT_OK;
  }

  const lines = [
    `Contract ${contractId}`,
    `Stellar Testnet, ledger ${latestLedger}`,
    '',
    `  Issuer ${toHex(issuer)}: ${status.registered ? 'registered' : 'NOT registered (claims fail with 1101)'}`,
    entryLine('CfaIssuer', status.entry),
  ];
  if (nonce) lines.push(`  Next nonce for this claim type and subject: ${nonce.nextNonce}`, entryLine('CfaSeq', nonce.entry));
  if (used) {
    lines.push(
      `  Claim id ${toHex(claimId!)}: ${used.used ? 'already used (a replay fails with 1106)' : 'not used yet'}`,
      entryLine('CfaUsed', used.entry),
    );
  }
  io.stdout(lines.join('\n') + '\n');
  return EXIT_OK;
}
