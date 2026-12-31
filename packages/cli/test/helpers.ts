import fs from 'node:fs';
import path from 'node:path';
import { runCli, type CliIO } from '../src/cli.js';

const VECTORS_PATH = path.resolve(import.meta.dirname, '../../test-vectors/vectors/claim-v1.json');

export interface VectorIssuer {
  name: string;
  seed_hex: string;
  public_key_hex: string;
}

export interface VectorEntry {
  name: string;
  description?: string;
  reason?: string;
  expected_error?: string;
  context: {
    network_passphrase: string;
    network_id_hex: string;
    contract_id: string;
    contract_digest_hex: string;
  };
  claim: {
    issuer_hex: string;
    claim_type_hex: string;
    claim_type_string?: string;
    subject_hex: string;
    payload_hex?: string;
    payload_hash_hex: string;
    payload_encoding: number;
    replay_mode: number;
    nonce: string;
    claim_id_hex: string;
    issued_at: string;
    expires_at: string;
  };
  now: string;
  preimage_hex: string;
  signature_hex: string;
}

export interface VectorFile {
  version: number;
  issuers: VectorIssuer[];
  valid: VectorEntry[];
  invalid: VectorEntry[];
}

export const VECTORS: VectorFile = JSON.parse(fs.readFileSync(VECTORS_PATH, 'utf8'));

export function vectorToClaimJSON(v: VectorEntry) {
  return {
    issuer: v.claim.issuer_hex,
    claim_type: v.claim.claim_type_hex,
    subject: v.claim.subject_hex,
    payload_hash: v.claim.payload_hash_hex,
    payload_encoding: v.claim.payload_encoding,
    replay_mode: v.claim.replay_mode,
    nonce: v.claim.nonce,
    claim_id: v.claim.claim_id_hex,
    issued_at: v.claim.issued_at,
    expires_at: v.claim.expires_at,
  };
}

export interface RunResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

export async function invokeCli(
  argv: string[],
  opts: { env?: Record<string, string | undefined>; stdin?: string; fetch?: typeof fetch } = {},
): Promise<RunResult> {
  let stdout = '';
  let stderr = '';
  const io: CliIO = {
    stdout: (chunk) => {
      stdout += chunk;
    },
    stderr: (chunk) => {
      stderr += chunk;
    },
    env: opts.env ?? {},
    readStdin: async () => opts.stdin ?? '',
    // Tests never reach the network: a command that tries fails here.
    fetch: opts.fetch ?? (() => Promise.reject(new Error('unexpected network access'))),
  };
  const exitCode = await runCli(argv, io);
  return { exitCode, stdout, stderr };
}
