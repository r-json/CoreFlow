import fs from 'node:fs';
import { CliFailure, EXIT_IO_OR_ENV, EXIT_USAGE_OR_INPUT } from './exitCodes.js';

export interface CliIO {
  stdout: (chunk: string) => void;
  stderr: (chunk: string) => void;
  env: Record<string, string | undefined>;
  readStdin: () => Promise<string>;
  /** Network access for `state` and `simulate`. Default: the global `fetch`. */
  fetch?: typeof fetch;
}

export async function readTextInput(source: string, io: CliIO, label: string): Promise<string> {
  if (source === '-') {
    return io.readStdin();
  }
  try {
    return fs.readFileSync(source, 'utf8');
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'unreadable file';
    throw new CliFailure(EXIT_IO_OR_ENV, 'FileReadError', `Could not read ${label} "${source}": ${detail}`);
  }
}

const FORBIDDEN_SECRET_FLAGS = new Set([
  '--secret',
  '--key',
  '--private-key',
  '--seed',
  '--issuer-secret',
  '-s',
  '-k',
]);

/**
 * Scan raw argv before flag parsing and immediately reject any attempt to pass
 * an issuer secret on the command line (shell history / process-list exposure).
 * Never echoes any argument value in the error message.
 */
export function assertNoSecretCliArgs(argv: readonly string[]): void {
  for (const token of argv) {
    const flag = token.includes('=') ? token.slice(0, token.indexOf('=')) : token;
    if (FORBIDDEN_SECRET_FLAGS.has(flag)) {
      throw new CliFailure(
        EXIT_USAGE_OR_INPUT,
        'SecretArgForbidden',
        `Passing an issuer secret via CLI flag (${flag}) is forbidden because command-line arguments are exposed in shell history and process listings.`,
        'Set COREFLOW_ISSUER_SECRET (or pass --key-env <VAR>) or store the key in a local file and pass --key-file <path>.',
      );
    }
  }
}

/**
 * Replace any occurrence of loaded secret strings before emitting output or errors.
 */
export function scrubSecrets(text: string, secrets: readonly string[]): string {
  let out = text;
  for (const secret of secrets) {
    if (!secret || secret.length < 4) continue;
    out = out.split(secret).join('[REDACTED]');
  }
  return out;
}

export function emitJson(io: CliIO, payload: unknown, secrets: readonly string[] = []): void {
  const serialized = JSON.stringify(payload, null, 2) + '\n';
  io.stdout(scrubSecrets(serialized, secrets));
}
