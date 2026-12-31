import { ClaimError } from '@coreflow/sdk';
import { RpcError, type EntryStatus, type RpcOptions } from '@coreflow/sdk/rpc';
import { CliFailure, EXIT_IO_OR_ENV, EXIT_USAGE_OR_INPUT } from './exitCodes.js';
import { resolveNetworkPassphrase } from './format.js';
import type { CliIO } from './io.js';

/** Flags shared by the commands that read from a Stellar RPC server. */
export const RPC_FLAGS = {
  contract: { type: 'string' },
  'rpc-url': { type: 'string' },
  network: { type: 'string' },
  'network-passphrase': { type: 'string' },
  json: { type: 'boolean', default: false },
} as const;

interface RpcFlagValues {
  'rpc-url'?: string;
  network?: string;
  'network-passphrase'?: string;
}

export function rpcOptions(v: RpcFlagValues, io: CliIO, filePassphrase?: string): RpcOptions {
  return {
    rpcUrl: v['rpc-url'],
    networkPassphrase: resolveNetworkPassphrase(v.network, v['network-passphrase']) ?? filePassphrase,
    fetch: io.fetch,
  };
}

export function requireContract(contractId: string | undefined): string {
  if (contractId) return contractId;
  throw new CliFailure(EXIT_USAGE_OR_INPUT, 'InvalidInput', 'Missing --contract <C...>.');
}

/** Run an RPC call, turning its errors into exit codes: 2 for a refused target, 3 for a server that failed. */
export async function withRpc<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (e) {
    if (e instanceof ClaimError) throw new CliFailure(EXIT_USAGE_OR_INPUT, e.code, e.message, e.nextStep);
    if (e instanceof RpcError) {
      const badTarget = e.code === 'MainnetRefused' || e.code === 'NetworkRefused' || e.code === 'InvalidRpcUrl';
      throw new CliFailure(badTarget ? EXIT_USAGE_OR_INPUT : EXIT_IO_OR_ENV, e.code, e.message, e.nextStep);
    }
    throw e;
  }
}

export const STATUS_TEXT: Record<EntryStatus, string> = {
  live: 'live',
  archived: 'archived (rent ran out; the value is kept and restored when a transaction uses it)',
  absent: 'absent (never written, or removed)',
};
