import {
  Horizon,
  Keypair,
  Memo,
  StrKey,
  TransactionBuilder,
  type FeeBumpTransaction,
  type Transaction,
} from '@stellar/stellar-sdk';
import { and, eq, sql } from 'drizzle-orm';
import { assertNetworkSponsorAllowed, type PlatformConfig } from '../config.js';
import { generateId } from '../crypto/envelope.js';
import { ensurePlatformSchema } from '../db/client.js';
import { platformLocks, platformSystemConfig } from '../db/schema.js';
import { logApiError, logApiEvent } from '../http.js';

/** A sign-up that has to wait. Its message is safe to show to the person. */
export class SignupWaitError extends Error {
  override name = 'SignupWaitError';
}

/** Stellar certainly did not and will not apply the signed transaction, so a new one may replace it. */
export class SignupRefusedError extends Error {
  override name = 'SignupRefusedError';
}

const UNCONFIRMED_MESSAGE = 'Stellar has not confirmed this account yet. Please try again in a minute.';

/** The transaction was sent, and it is not known yet whether it landed. Keep it, never replace it. */
export class SignupUnconfirmedError extends SignupWaitError {
  override name = 'SignupUnconfirmedError';
  constructor() {
    super(UNCONFIRMED_MESSAGE);
  }
}

export function horizonServer(config: PlatformConfig): Horizon.Server {
  // Plain HTTP only for a server on this computer.
  return new Horizon.Server(config.stellarHorizonUrl, {
    allowHttp: /^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(config.stellarHorizonUrl),
  });
}

type HorizonError = {
  status?: number;
  message?: string;
  response?: { status?: number; data?: { extras?: { result_codes?: { transaction?: string } } } };
};

export function isNotFoundError(err: unknown): boolean {
  const e = (err ?? {}) as HorizonError;
  return e.response?.status === 404 || e.status === 404;
}

export function formatHorizonError(err: unknown): string {
  const e = (err ?? {}) as HorizonError;
  const codes = e.response?.data?.extras?.result_codes;
  if (codes) return `Stellar Horizon rejected transaction: ${JSON.stringify(codes)}`;
  return e.message || String(err);
}

/**
 * True when Stellar gave a final no: the transaction was turned away, or it failed on the ledger and
 * changed nothing but the fee. A sequence error is left out: it can also mean that the transaction
 * already landed.
 */
function wasRefused(err: unknown): boolean {
  const e = (err ?? {}) as HorizonError;
  const code = e.response?.data?.extras?.result_codes?.transaction;
  return e.response?.status === 400 && Boolean(code) && code !== 'tx_bad_seq' && code !== 'tx_internal_error';
}

const LOCK_SECONDS = 60;
const LOCK_WAIT_MS = 20_000;

/**
 * Runs `work` while no other server uses the treasury. Stellar takes one transaction per account per
 * ledger, so sending them one by one is also the fastest way that works.
 */
export async function withTreasuryLock<T>(config: PlatformConfig, work: () => Promise<T>): Promise<T> {
  const db = await ensurePlatformSchema(config.databaseUrl);
  const name = `sponsor:${config.stellarNetwork}`;
  const holder = generateId('lck');
  const expiresAt = sql`NOW() + make_interval(secs => ${LOCK_SECONDS})`;
  const giveUpAt = performance.now() + LOCK_WAIT_MS;
  for (;;) {
    const [got] = await db
      .insert(platformLocks)
      .values({ name, holder, expiresAt })
      .onConflictDoUpdate({
        target: platformLocks.name,
        set: { holder, expiresAt },
        setWhere: sql`${platformLocks.expiresAt} < NOW()`,
      })
      .returning();
    if (got) break;
    if (performance.now() > giveUpAt) {
      throw new SignupWaitError(SIGNUPS_BUSY_MESSAGE);
    }
    await new Promise((r) => setTimeout(r, 250 + Math.random() * 250));
  }
  try {
    return await work();
  } finally {
    await db
      .delete(platformLocks)
      .where(and(eq(platformLocks.name, name), eq(platformLocks.holder, holder)))
      .catch((err: unknown) => logApiError('treasury_unlock_failed', err));
  }
}

const SIGNUPS_BUSY_MESSAGE = 'Many accounts are being set up right now. Please try again in a minute.';
export const SIGNUP_LIMIT_MESSAGE =
  'CoreFlow has set up as many new Stellar accounts as it can today. You can keep using CoreFlow and try again tomorrow.';
export const SIGNUPS_PAUSED_MESSAGE =
  'New Stellar accounts are paused for now. You can keep using CoreFlow and try again later.';

/** What the account owner reads when set-up did not finish. Anything we did not write for them stays with the admins. */
export function setupProblemFor(reason: string | null): string | null {
  const ours = [UNCONFIRMED_MESSAGE, SIGNUPS_BUSY_MESSAGE, SIGNUP_LIMIT_MESSAGE, SIGNUPS_PAUSED_MESSAGE];
  if (!reason || ours.includes(reason)) return reason;
  return 'We could not finish setting up your Stellar account. Nothing was lost. Please try again in a few minutes.';
}

export type TreasuryState = 'ok' | 'low' | 'paused';

const STROOPS = 10_000_000n;
const toStroops = (xlm: string): bigint => {
  const [whole = '0', part = ''] = xlm.split('.');
  return BigInt(whole) * STROOPS + BigInt(part.padEnd(7, '0').slice(0, 7));
};

/** Spendable balance: what is left after the reserves the treasury must keep, including sponsored ones. */
export function spendableStroops(account: Horizon.AccountResponse, baseReserve: number): bigint {
  const native = account.balances.find((b) => b.asset_type === 'native');
  if (!native) return 0n;
  const entries = 2 + account.subentry_count + account.num_sponsoring - account.num_sponsored;
  const selling = 'selling_liabilities' in native ? toStroops(native.selling_liabilities) : 0n;
  return toStroops(native.balance) - BigInt(entries) * BigInt(baseReserve) - selling;
}

const statusKey = (config: PlatformConfig) => `sponsor_status_${config.stellarNetwork}`;

export interface TreasuryStatus {
  state: TreasuryState;
  spendableXlm: string;
  checkedAt: string;
}

export async function readTreasuryStatus(config: PlatformConfig): Promise<TreasuryStatus | null> {
  const db = await ensurePlatformSchema(config.databaseUrl);
  const [row] = await db.select().from(platformSystemConfig).where(eq(platformSystemConfig.key, statusKey(config)));
  return (row?.valueJson as unknown as TreasuryStatus | undefined) ?? null;
}

/** A balance older than this is read again when someone opens the admin overview. */
const STATUS_MAX_AGE_MS = 5 * 60 * 1000;

/** The treasury's state, read from Stellar if the saved one is old. Falls back to the saved one. */
export async function refreshTreasuryStatus(
  publicKey: string | null,
  config: PlatformConfig,
): Promise<TreasuryStatus | null> {
  const saved = await readTreasuryStatus(config);
  if (!publicKey || (saved && Date.now() - Date.parse(saved.checkedAt) < STATUS_MAX_AGE_MS)) return saved;
  try {
    const server = horizonServer(config);
    const read = Promise.all([server.loadAccount(publicKey), server.ledgers().order('desc').limit(1).call()]);
    const [account, ledgers] = await Promise.race([
      read,
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Stellar took too long to answer.')), 4_000).unref()),
    ]);
    await checkBalance(account, ledgers.records[0]!.base_reserve_in_stroops, config);
    return await readTreasuryStatus(config);
  } catch (err) {
    logApiError('treasury_refresh_failed', err);
    return saved;
  }
}

async function checkBalance(
  account: Horizon.AccountResponse,
  baseReserve: number,
  config: PlatformConfig,
): Promise<TreasuryState> {
  const spendable = spendableStroops(account, baseReserve);
  const floor = BigInt(config.sponsorFloorXlm) * STROOPS;
  const state: TreasuryState = spendable <= floor ? 'paused' : spendable <= 2n * floor ? 'low' : 'ok';
  const status: TreasuryStatus = {
    state,
    spendableXlm: String(spendable / STROOPS),
    checkedAt: new Date().toISOString(),
  };
  if (state !== 'ok') logApiEvent('sponsor_treasury_low', { ...status });
  if (config.databaseUrl) {
    try {
      const valueJson = status as unknown as Record<string, unknown>;
      const db = await ensurePlatformSchema(config.databaseUrl);
      await db
        .insert(platformSystemConfig)
        .values({ key: statusKey(config), valueJson })
        .onConflictDoUpdate({ target: platformSystemConfig.key, set: { valueJson, updatedAt: new Date() } });
    } catch (err) {
      logApiError('sponsor_status_save_failed', err);
    }
  }
  return state;
}

/** Horizon runs on several servers, and one can be a ledger or two behind another. */
const LAG_MARGIN_SECONDS = 30;
const LAG_RECHECK_MS = 2_000;

/** What became of a transaction that was sent earlier. */
type Outcome = { landed: true; hash: string; ledger: number } | { landed: false } | 'UNKNOWN';

function parse(xdr: string, config: PlatformConfig): Transaction {
  const tx: Transaction | FeeBumpTransaction = TransactionBuilder.fromXDR(xdr, config.stellarNetworkPassphrase);
  if ('innerTransaction' in tx) throw new Error('Unexpected fee-bump transaction.');
  return tx;
}

/**
 * Asks the ledger what became of a transaction, in the order Stellar's guide gives: the source
 * account's sequence number first, then the transaction itself. The newest ledger is read before
 * both, so "expired" is judged by what Horizon has really seen and never by our own clock.
 * https://developers.stellar.org/docs/data/apis/horizon/api-reference/errors/error-handling#before-rebuilding-a-transaction
 */
async function outcomeOf(tx: Transaction, config: PlatformConfig): Promise<Outcome> {
  const server = horizonServer(config);
  const hash = tx.hash().toString('hex');
  const newest = (await server.ledgers().order('desc').limit(1).call()).records[0];
  const maxTime = Number(tx.timeBounds?.maxTime ?? 0);
  const expired = Boolean(newest && maxTime > 0 && Date.parse(newest.closed_at) / 1000 > maxTime + LAG_MARGIN_SECONDS);

  let sequence: bigint | null = null;
  try {
    sequence = BigInt((await server.loadAccount(tx.source)).sequence);
  } catch (err) {
    if (!isNotFoundError(err)) throw err; // A Testnet reset removes the account.
  }
  const used = sequence !== null && sequence >= BigInt(tx.sequence);
  if (!used) return expired ? { landed: false } : 'UNKNOWN';

  for (const last of [false, true]) {
    try {
      const found = await server.transactions().transaction(hash).call();
      return found.successful ? { landed: true, hash, ledger: found.ledger_attr } : { landed: false };
    } catch (err) {
      if (!isNotFoundError(err)) throw err;
      if (!last) await new Promise((r) => setTimeout(r, LAG_RECHECK_MS));
    }
  }
  return { landed: false }; // Another transaction used that sequence number.
}

export interface Submitted {
  hash: string;
  ledger: number;
}

const submittedFrom = (res: { hash: string; ledger: number }): Submitted => ({
  hash: res.hash,
  ledger: Number(res.ledger ?? 0),
});

/**
 * Settles a saved transaction. While it could still land, sends the same one again, which is safe
 * because the ledger accepts it once at most. Returns null when it never landed and never will.
 */
export async function settleTransaction(xdr: string, config: PlatformConfig): Promise<Submitted | null> {
  const tx = parse(xdr, config);
  const look = async () => {
    try {
      return await outcomeOf(tx, config);
    } catch (err) {
      logApiError('signup_tx_lookup_failed', err);
      return 'UNKNOWN' as const;
    }
  };
  let outcome = await look();
  if (outcome === 'UNKNOWN') {
    try {
      return submittedFrom(await horizonServer(config).submitTransaction(tx));
    } catch {
      outcome = await look();
    }
  }
  if (outcome === 'UNKNOWN') throw new SignupUnconfirmedError();
  return outcome.landed ? outcome : null;
}

/**
 * Builds, saves and sends one transaction from the treasury. `onSigned` must store it before it is
 * sent, so that a lost reply or a stopped server never leads to a second one.
 */
export async function submitFromTreasury(
  input: {
    commitmentHashHex: string;
    addOperations: (builder: TransactionBuilder, sponsorPublicKey: string) => void;
    coSigner?: Keypair;
    onSigned?: (xdr: string) => Promise<void>;
  },
  config: PlatformConfig,
): Promise<Submitted & { sponsorPublicKey: string }> {
  assertNetworkSponsorAllowed(config);
  if (!StrKey.isValidEd25519SecretSeed(config.stellarSponsorSecret)) {
    throw new Error('STELLAR_SPONSOR_SECRET is missing or not a valid Stellar S... secret seed.');
  }
  if (!/^[0-9a-fA-F]{64}$/.test(input.commitmentHashHex)) {
    throw new Error('commitmentHashHex must be a 32-byte (64-char) hex SHA-256 digest.');
  }
  const sponsor = Keypair.fromSecret(config.stellarSponsorSecret);
  const sponsorPublicKey = sponsor.publicKey();
  const server = horizonServer(config);

  for (let attempt = 1; attempt <= 3; attempt++) {
    let tx: Transaction;
    try {
      const account = await server.loadAccount(sponsorPublicKey);
      const newest = (await server.ledgers().order('desc').limit(1).call()).records[0];
      if (!newest) throw new Error('Stellar Horizon returned no ledgers.');
      if ((await checkBalance(account, newest.base_reserve_in_stroops, config)) === 'paused') {
        throw new SignupWaitError(SIGNUPS_PAUSED_MESSAGE);
      }
      const builder = new TransactionBuilder(account, {
        fee: String(Math.max(newest.base_fee_in_stroops, 500)),
        networkPassphrase: config.stellarNetworkPassphrase,
      });
      input.addOperations(builder, sponsorPublicKey);
      tx = builder.addMemo(Memo.hash(input.commitmentHashHex)).setTimeout(60).build();
      tx.sign(sponsor, ...(input.coSigner ? [input.coSigner] : []));
    } catch (err) {
      throw err instanceof SignupWaitError ? err : new Error(formatHorizonError(err));
    }

    await input.onSigned?.(tx.toXDR());
    try {
      return { ...submittedFrom(await server.submitTransaction(tx)), sponsorPublicKey };
    } catch (err) {
      if (wasRefused(err)) throw new SignupRefusedError(formatHorizonError(err));
      const outcome = await outcomeOf(tx, config).catch(() => 'UNKNOWN' as const);
      if (outcome === 'UNKNOWN') {
        logApiError('signup_tx_unconfirmed', err);
        throw new SignupUnconfirmedError();
      }
      if (outcome.landed) return { hash: outcome.hash, ledger: outcome.ledger, sponsorPublicKey };
      if (attempt === 3) throw new SignupRefusedError(formatHorizonError(err));
    }
  }
  throw new Error('Unreachable');
}
