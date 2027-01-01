/**
 * `@coreflow/sdk/rpc`: read what a contract built on `coreflow-attest` has
 * stored, and dry-run a claim, through a Stellar RPC server.
 *
 * Read-only: this module calls `getNetwork`, `getLedgerEntries` and
 * `simulateTransaction`. It holds no key and never signs or submits anything.
 *
 * Testnet-only: every call first refuses Mainnet passphrases and endpoints, then
 * asks the server which network it serves and refuses anything but Testnet.
 */
import { Account, Address, Operation, StrKey, TransactionBuilder, scValToNative, xdr } from '@stellar/stellar-base';
import { assertBytes, isZero } from './bytes.js';
import { claimWireValues } from './encode.js';
import { ClaimError, fromContractErrorCode } from './errors.js';
import { sha256 } from './hash.js';
import type { Claim } from './types.js';

export const TESTNET_PASSPHRASE = 'Test SDF Network ; September 2015';
export const TESTNET_RPC_URL = 'https://soroban-testnet.stellar.org';

const MAINNET_PASSPHRASE = 'Public Global Stellar Network ; September 2015';
const MAINNET_ENDPOINT = /mainnet|pubnet|public-global|(^|\.)horizon\.stellar\.org$/i;
/** Simulation needs a well-formed source account, not a real one: this is the all-zero key. */
const SIMULATION_SOURCE = StrKey.encodeEd25519PublicKey(new Uint8Array(32) as never);

// ---- errors ----

export type RpcErrorCode =
  | 'MainnetRefused'
  | 'NetworkRefused'
  | 'InvalidRpcUrl'
  | 'RpcUnavailable'
  | 'RpcRejected'
  | 'UnexpectedResponse';

const NEXT_STEPS: Record<RpcErrorCode, string> = {
  MainnetRefused: `CoreFlow is unaudited and Testnet-only. Use a Testnet endpoint such as ${TESTNET_RPC_URL}.`,
  NetworkRefused: `Use a Stellar Testnet endpoint such as ${TESTNET_RPC_URL}.`,
  InvalidRpcUrl: `Pass an https:// Stellar RPC endpoint such as ${TESTNET_RPC_URL}.`,
  RpcUnavailable: 'Check your connection and the endpoint, then try again.',
  RpcRejected: 'Check the contract id and arguments, then try again.',
  UnexpectedResponse: 'Check that the endpoint is a Stellar RPC server (not Horizon) and is up to date.',
};

/** Thrown when the RPC server cannot or must not be used. Claim problems are `ClaimError`s. */
export class RpcError extends Error {
  readonly code: RpcErrorCode;
  readonly nextStep: string;

  constructor(code: RpcErrorCode, message: string) {
    super(message);
    this.name = 'RpcError';
    this.code = code;
    this.nextStep = NEXT_STEPS[code];
  }
}

// ---- transport ----

export interface RpcOptions {
  /** Stellar RPC endpoint, `https://` only. Default: the public Testnet endpoint. */
  rpcUrl?: string;
  /** Must be the Testnet passphrase, which is the default. */
  networkPassphrase?: string;
  /** Replacement for the global `fetch`, for tests or a proxy. */
  fetch?: typeof fetch;
  /** Per-request limit in milliseconds. Default 15000. */
  timeoutMs?: number;
}

/**
 * Throw unless `options` point at Testnet. Runs before any network traffic, so a
 * Mainnet endpoint never receives a request.
 *
 * @throws {RpcError} `MainnetRefused`, `NetworkRefused` or `InvalidRpcUrl`
 */
export function assertTestnetTarget(options: RpcOptions = {}): URL {
  const passphrase = options.networkPassphrase ?? TESTNET_PASSPHRASE;
  // check:mainnet-passphrase begin
  if (passphrase.trim() === MAINNET_PASSPHRASE) {
    throw new RpcError('MainnetRefused', 'Refusing the Stellar Mainnet passphrase.');
  }
  // check:mainnet-passphrase end
  if (passphrase !== TESTNET_PASSPHRASE) {
    throw new RpcError('NetworkRefused', `Refusing network "${passphrase}": only Stellar Testnet is supported.`);
  }

  let url: URL;
  try {
    url = new URL(options.rpcUrl ?? TESTNET_RPC_URL);
  } catch {
    throw new RpcError('InvalidRpcUrl', 'The RPC URL is not a valid URL.');
  }
  // Messages name the host only: some providers put an API key in the path.
  if (url.protocol !== 'https:') {
    throw new RpcError('InvalidRpcUrl', `The RPC URL must use https:// (host ${url.host || 'unknown'}).`);
  }
  // check:mainnet-endpoint begin
  if (MAINNET_ENDPOINT.test(url.hostname) || MAINNET_ENDPOINT.test(url.pathname)) {
    throw new RpcError('MainnetRefused', `Refusing the Mainnet endpoint at ${url.host}.`);
  }
  // check:mainnet-endpoint end
  return url;
}

type Json = Record<string, unknown>;

async function call(url: URL, method: string, params: Json | undefined, options: RpcOptions): Promise<Json> {
  const request = options.fetch ?? fetch;
  const timeoutMs = options.timeoutMs ?? 15_000;
  let body: unknown;
  try {
    const response = await request(url.href, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, ...(params ? { params } : {}) }),
      // A redirect could lead to a host that the Testnet check never saw.
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      throw new RpcError('RpcUnavailable', `${url.host} answered ${method} with HTTP ${response.status}.`);
    }
    body = await response.json();
  } catch (e) {
    if (e instanceof RpcError) throw e;
    if (e instanceof SyntaxError) {
      throw new RpcError('UnexpectedResponse', `${url.host} did not answer ${method} with JSON.`);
    }
    const timedOut = (e as { name?: string } | null)?.name === 'TimeoutError';
    throw new RpcError(
      'RpcUnavailable',
      timedOut ? `${url.host} did not answer within ${timeoutMs} ms.` : `Could not reach ${url.host}.`,
    );
  }
  const { result, error } = (body ?? {}) as { result?: unknown; error?: { message?: unknown } };
  if (error) {
    const reason = String(error.message ?? 'no reason');
    // A busy server says so in an ordinary error. The request itself is fine.
    if (/queue full|retry later/i.test(reason)) throw new RpcError('RpcUnavailable', `${url.host} is busy: ${reason}`);
    throw new RpcError('RpcRejected', `${url.host} rejected ${method}: ${reason}`);
  }
  if (typeof result !== 'object' || result === null) throw unexpected(method, 'no result');
  return result as Json;
}

function unexpected(method: string, detail: string): RpcError {
  return new RpcError('UnexpectedResponse', `Unexpected ${method} response: ${detail}.`);
}

/** Every read goes through here, so no request is made before the server proves it serves Testnet. */
async function callTestnet(method: string, params: Json, options: RpcOptions): Promise<Json> {
  const url = assertTestnetTarget(options);
  const { passphrase } = await call(url, 'getNetwork', undefined, options);
  if (typeof passphrase !== 'string') throw unexpected('getNetwork', 'no passphrase');
  // check:server-network begin
  if (passphrase !== TESTNET_PASSPHRASE) {
    const code = passphrase === MAINNET_PASSPHRASE ? 'MainnetRefused' : 'NetworkRefused';
    throw new RpcError(code, `${url.host} serves "${passphrase}", not Stellar Testnet.`);
  }
  // check:server-network end
  return call(url, method, params, options);
}

// ---- ledger keys (packages/attest/src/storage.rs) ----

export type StateKind = 'CfaIssuer' | 'CfaSeq' | 'CfaUsed';

const bytesVal = (bytes: Uint8Array) => xdr.ScVal.scvBytes(bytes as never);

function storageKey(contractId: string, kind: StateKind, ...parts: Uint8Array[]): string {
  if (typeof contractId !== 'string' || !StrKey.isValidContract(contractId)) {
    throw new ClaimError('InvalidInput', 'contractId: expected a valid C... contract strkey');
  }
  return xdr.LedgerKey.contractData(
    new xdr.LedgerKeyContractData({
      contract: new Address(contractId).toScAddress(),
      // A #[contracttype] enum variant is stored as [Symbol(name), ...values].
      key: xdr.ScVal.scvVec([xdr.ScVal.scvSymbol(kind), ...parts.map(bytesVal)]),
      durability: xdr.ContractDataDurability.persistent(),
    }),
  ).toXDR('base64');
}

/** Base64 `LedgerKey` of an issuer's registry entry. */
export function issuerLedgerKey(contractId: string, issuer: Uint8Array): string {
  assertBytes(issuer, 32, 'issuer');
  return storageKey(contractId, 'CfaIssuer', issuer);
}

/** What one nonce sequence is counted for. */
export interface SequenceScope {
  issuer: Uint8Array;
  claimType: Uint8Array;
  subject: Uint8Array;
}

/** Base64 `LedgerKey` of the next-nonce entry for a sequence scope. */
export function sequenceLedgerKey(contractId: string, scope: SequenceScope): string {
  assertBytes(scope.issuer, 32, 'issuer');
  assertBytes(scope.claimType, 32, 'claimType');
  assertBytes(scope.subject, 32, 'subject');
  const joined = new Uint8Array(96);
  joined.set(scope.issuer, 0);
  joined.set(scope.claimType, 32);
  joined.set(scope.subject, 64);
  return storageKey(contractId, 'CfaSeq', sha256(joined));
}

/** Base64 `LedgerKey` of the used marker for a unique-id claim. */
export function usedClaimLedgerKey(contractId: string, issuer: Uint8Array, claimId: Uint8Array): string {
  assertBytes(issuer, 32, 'issuer');
  assertBytes(claimId, 32, 'claimId');
  return storageKey(contractId, 'CfaUsed', issuer, claimId);
}

// ---- reads ----

/**
 * - `live`: stored and readable.
 * - `archived`: its rent ran out. The value is kept, and is restored when a
 *   transaction uses it, so an archived claim still counts as used.
 * - `absent`: never written, or removed.
 */
export type EntryStatus = 'live' | 'archived' | 'absent';

export interface StateEntry {
  kind: StateKind;
  status: EntryStatus;
  /** `coreflow-attest` stores all of its state in persistent storage. */
  durability: 'persistent';
  /** Base64 `LedgerKey` that was read. */
  ledgerKey: string;
  /** Last ledger the entry is live in. 0 when archived; missing when absent. */
  liveUntilLedgerSeq?: number;
  lastModifiedLedgerSeq?: number;
  /** Latest ledger the server knew when it answered. */
  latestLedger: number;
}

async function readEntry(kind: StateKind, ledgerKey: string, options: RpcOptions) {
  const method = 'getLedgerEntries';
  const result = await callTestnet(method, { keys: [ledgerKey] }, options);
  const { latestLedger } = result;
  if (typeof latestLedger !== 'number') throw unexpected(method, 'no latestLedger');
  const base = { kind, durability: 'persistent' as const, ledgerKey, latestLedger };
  const entries = Array.isArray(result.entries) ? (result.entries as Json[]) : [];
  const found = entries.find((e) => e.key === ledgerKey);
  if (!found) {
    if (entries.length) throw unexpected(method, 'an entry for a different key');
    return { entry: { ...base, status: 'absent' } as StateEntry, value: undefined };
  }
  const { liveUntilLedgerSeq, lastModifiedLedgerSeq } = found;
  if (typeof liveUntilLedgerSeq !== 'number') throw unexpected(method, 'no liveUntilLedgerSeq');
  let value: unknown;
  try {
    value = scValToNative(xdr.LedgerEntryData.fromXDR(String(found.xdr), 'base64').contractData().val());
  } catch {
    throw unexpected(method, 'an entry that is not contract data');
  }
  const entry: StateEntry = {
    ...base,
    // check:archived begin
    status: liveUntilLedgerSeq < latestLedger ? 'archived' : 'live',
    // check:archived end
    liveUntilLedgerSeq,
    ...(typeof lastModifiedLedgerSeq === 'number' ? { lastModifiedLedgerSeq } : {}),
  };
  return { entry, value };
}

function flagOf(kind: StateKind, value: unknown): boolean {
  if (value === undefined) return false;
  if (typeof value !== 'boolean') throw unexpected('getLedgerEntries', `${kind} is not a bool`);
  return value;
}

/**
 * Whether the contract trusts this issuer key.
 *
 * @example
 * const { registered } = await readIssuerStatus('C...', claim.issuer);
 */
export async function readIssuerStatus(
  contractId: string,
  issuer: Uint8Array,
  options: RpcOptions = {},
): Promise<{ registered: boolean; entry: StateEntry }> {
  const { entry, value } = await readEntry('CfaIssuer', issuerLedgerKey(contractId, issuer), options);
  return { registered: flagOf('CfaIssuer', value), entry };
}

/**
 * The nonce the next sequence claim for this scope must carry (0 for a new scope).
 *
 * @example
 * const { nextNonce } = await readNextNonce('C...', { issuer, claimType, subject });
 */
export async function readNextNonce(
  contractId: string,
  scope: SequenceScope,
  options: RpcOptions = {},
): Promise<{ nextNonce: bigint; entry: StateEntry }> {
  const { entry, value } = await readEntry('CfaSeq', sequenceLedgerKey(contractId, scope), options);
  if (value !== undefined && typeof value !== 'bigint') throw unexpected('getLedgerEntries', 'CfaSeq is not a u64');
  return { nextNonce: value ?? 0n, entry };
}

/**
 * Whether the contract already accepted this unique-id claim.
 *
 * @example
 * const { used } = await isClaimUsed('C...', { issuer, claimId });
 */
export async function isClaimUsed(
  contractId: string,
  claim: { issuer: Uint8Array; claimId: Uint8Array },
  options: RpcOptions = {},
): Promise<{ used: boolean; entry: StateEntry }> {
  const key = usedClaimLedgerKey(contractId, claim.issuer, claim.claimId);
  const { entry, value } = await readEntry('CfaUsed', key, options);
  return { used: flagOf('CfaUsed', value), entry };
}

// ---- simulation ----

/** The `Claim` struct as the contract receives it: a map with keys in symbol order. */
export function claimToScVal(claim: Claim): xdr.ScVal {
  const wire = claimWireValues(claim);
  // Keep a non-zero inactive replay field, so the contract itself reports 1104.
  const replay = claim.replay as { nonce?: unknown; claimId?: unknown };
  const nonce = typeof replay.nonce === 'bigint' ? replay.nonce : wire.nonce;
  const claimId = replay.claimId instanceof Uint8Array && !isZero(replay.claimId) ? replay.claimId : wire.claimId;
  assertBytes(claimId, 32, 'claim.replay.claimId');
  const u64 = (n: bigint) => xdr.ScVal.scvU64(xdr.Uint64.fromString(n.toString()));
  const fields: [string, xdr.ScVal][] = [
    ['claim_id', bytesVal(claimId)],
    ['claim_type', bytesVal(claim.claimType)],
    ['expires_at', u64(claim.expiresAt)],
    ['issued_at', u64(claim.issuedAt)],
    ['issuer', bytesVal(claim.issuer)],
    ['nonce', u64(nonce)],
    ['payload_encoding', xdr.ScVal.scvU32(wire.encoding)],
    ['payload_hash', bytesVal(claim.payloadHash)],
    ['replay_mode', xdr.ScVal.scvU32(wire.mode)],
    ['subject', bytesVal(claim.subject)],
  ];
  return xdr.ScVal.scvMap(
    fields.map(([name, val]) => new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(name), val })),
  );
}

export interface SimulateOptions extends RpcOptions {
  /** Contract function to call. Default `act`, the entry point `coreflow create` scaffolds. */
  functionName?: string;
  /** Arguments that come before the claim, e.g. a hold id. Default none. */
  leadingArgs?: xdr.ScVal[];
}

interface SimulationBase {
  latestLedger: number;
}

export type SimulationResult =
  /** The call would succeed. `restoredEntries` > 0 means it also restores archived entries by itself. */
  | (SimulationBase & {
      status: 'success';
      returnValue: unknown;
      minResourceFee: string;
      restoredEntries: number;
    })
  /** The call works only after a separate RestoreFootprint transaction (`restorePreamble`). */
  | (SimulationBase & {
      status: 'restore-required';
      restore: { minResourceFee: string; transactionData: string };
    })
  /** A `coreflow-attest` check refused the claim (1101-1109). */
  | (SimulationBase & { status: 'coreflow-error'; contractCode: number; error: ClaimError })
  /** The contract refused with an error of its own. */
  | (SimulationBase & { status: 'contract-error'; contractCode: number })
  /** The host aborted the call. A bad signature is `Crypto` / `InvalidInput`. */
  | (SimulationBase & { status: 'host-trap'; errorType: string; errorCode: string });

/**
 * Dry-run `act(claim, signature)` and report what the contract would do. Nothing
 * is signed or submitted, no fee is paid and the claim is not consumed.
 *
 * @example
 * const result = await simulateAct('C...', claim, signature);
 * if (result.status === 'coreflow-error') console.log(result.error.code, result.error.nextStep);
 */
export async function simulateAct(
  contractId: string,
  claim: Claim,
  signature: Uint8Array,
  options: SimulateOptions = {},
): Promise<SimulationResult> {
  if (typeof contractId !== 'string' || !StrKey.isValidContract(contractId)) {
    throw new ClaimError('InvalidInput', 'contractId: expected a valid C... contract strkey');
  }
  assertBytes(signature, 64, 'signature');
  const functionName = options.functionName ?? 'act';
  if (!/^[A-Za-z0-9_]{1,32}$/.test(functionName)) {
    throw new ClaimError('InvalidInput', 'functionName: expected 1-32 letters, digits or underscores');
  }
  const operation = Operation.invokeContractFunction({
    contract: contractId,
    function: functionName,
    args: [...(options.leadingArgs ?? []), claimToScVal(claim), bytesVal(signature)],
  });
  const transaction = new TransactionBuilder(new Account(SIMULATION_SOURCE, '0'), {
    fee: '100',
    networkPassphrase: TESTNET_PASSPHRASE,
  })
    .addOperation(operation)
    .setTimeout(0)
    .build()
    .toXDR();
  return parseSimulation(await callTestnet('simulateTransaction', { transaction }, options));
}

function parseSimulation(result: Json): SimulationResult {
  const method = 'simulateTransaction';
  const { latestLedger, minResourceFee, transactionData } = result;
  if (typeof latestLedger !== 'number') throw unexpected(method, 'no latestLedger');

  if (typeof result.error === 'string') {
    // The first Error(...) is the one that ended the call; later ones are diagnostics.
    const match = /Error\((\w+),\s*(#?\w+)\)/.exec(result.error);
    if (!match) throw unexpected(method, `an unrecognised failure (${result.error.split('\n')[0]})`);
    const [, errorType, errorCode] = match as unknown as [string, string, string];
    if (errorType !== 'Contract') return { status: 'host-trap', errorType, errorCode, latestLedger };
    const contractCode = Number(errorCode.replace('#', ''));
    const error = fromContractErrorCode(contractCode);
    return error
      ? { status: 'coreflow-error', contractCode, error, latestLedger }
      : { status: 'contract-error', contractCode, latestLedger };
  }

  const preamble = result.restorePreamble as Json | undefined;
  // check:restore-preamble begin
  if (preamble) {
    if (typeof preamble.minResourceFee !== 'string' || typeof preamble.transactionData !== 'string') {
      throw unexpected(method, 'an incomplete restorePreamble');
    }
    const restore = { minResourceFee: preamble.minResourceFee, transactionData: preamble.transactionData };
    return { status: 'restore-required', restore, latestLedger };
  }
  // check:restore-preamble end

  const returned = (result.results as Json[] | undefined)?.[0]?.xdr;
  if (typeof returned !== 'string' || typeof transactionData !== 'string' || typeof minResourceFee !== 'string') {
    throw unexpected(method, 'neither a result nor an error');
  }
  try {
    const ext = xdr.SorobanTransactionData.fromXDR(transactionData, 'base64').ext();
    return {
      status: 'success',
      returnValue: scValToNative(xdr.ScVal.fromXDR(returned, 'base64')),
      minResourceFee,
      // Protocol 23+: archived entries listed here are restored by the call itself.
      restoredEntries: ext.switch() === 1 ? ext.resourceExt().archivedSorobanEntries().length : 0,
      latestLedger,
    };
  } catch {
    throw unexpected(method, 'undecodable XDR');
  }
}
