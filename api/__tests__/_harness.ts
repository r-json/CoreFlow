import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { Keypair } from '@stellar/stellar-sdk';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import { vi } from 'vitest';
import { onboardOrLoginGoogleUser } from '../_lib/auth/onboarding.js';
import { createUserSession } from '../_lib/auth/session.js';
import { getPlatformConfig } from '../_lib/config.js';
import { sha256Hex } from '../_lib/crypto/envelope.js';
import { closeDb, ensurePlatformSchema, setTestDbOverride, type PlatformDb } from '../_lib/db/client.js';
import * as schema from '../_lib/db/schema.js';
import type { SponsorProvisionResult, SponsorTransport } from '../_lib/stellar/sponsor.js';

export const ORIGIN = 'https://app.example.com';
export const ADMIN = 'admin@example.com';
export const SAME_ORIGIN = { 'sec-fetch-site': 'same-origin' };

let ledger = 0;
const confirmed = (key: string): SponsorProvisionResult => ({
  txHash: sha256Hex(`${++ledger}:${key}`),
  ledger,
  explorerUrl: 'https://stellar.expert/explorer/testnet/tx/x',
  sponsorPublicKey: key,
  network: 'testnet',
  registrationMode: 'CAP33_SPONSORED_CREATE',
});
export const transport: SponsorTransport = {
  submitSponsoredCreateAccount: async (input) => confirmed(input.userKeypair.publicKey()),
  submitWalletRegistrationTx: async (input) => confirmed(input.userPublicKey),
};

/** A same-origin JSON request, as our own pages send it. */
export function send(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Request {
  return new Request(`${ORIGIN}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...SAME_ORIGIN, ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

export const errorCode = async (res: Response) =>
  ((await res.json()) as { error: { code: string } }).error.code;

export function signInGoogle(email: string, extra: { emailVerified?: boolean; googleSub?: string } = {}) {
  return onboardOrLoginGoogleUser(
    { googleSub: `sub:${email}`, email, emailVerified: true, displayName: 'Test Builder', ...extra },
    getPlatformConfig(),
    transport,
  );
}

let n = 0;
export async function signUp(email = `user${++n}@example.com`) {
  const { user, primaryWallet } = await signInGoogle(email);
  const { cookieHeader } = await createUserSession(user.id, new Request(ORIGIN), getPlatformConfig());
  return { user, wallet: primaryWallet, cookie: cookieHeader.split(';')[0]! };
}

/** An empty in-memory database with the platform settings every route needs, and no network. */
export async function startPlatform(): Promise<{ db: PlatformDb; pglite: PGlite; stop: () => Promise<void> }> {
  vi.stubEnv('DATABASE_URL', 'postgresql://pglite@localhost/coreflow_test');
  vi.stubEnv('APP_BASE_URL', ORIGIN);
  vi.stubEnv('SESSION_SECRET', randomBytes(32).toString('hex'));
  vi.stubEnv('WALLET_ENCRYPTION_KEY', randomBytes(32).toString('hex'));
  vi.stubEnv('STELLAR_NETWORK', 'testnet');
  vi.stubEnv('STELLAR_SPONSOR_SECRET', Keypair.random().secret());
  vi.stubEnv('ADMIN_PROOF_EMAILS', ADMIN);
  vi.stubEnv('ADMIN_PROOF_SECRET', '');
  vi.stubGlobal('fetch', () => Promise.reject(new Error('network blocked in tests')));
  const pglite = new PGlite();
  setTestDbOverride(drizzlePglite(pglite, { schema }) as unknown as PlatformDb);
  const db = await ensurePlatformSchema(process.env.DATABASE_URL!);
  return {
    db,
    pglite,
    stop: async () => {
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
      setTestDbOverride(null);
      await closeDb();
      await pglite.close();
    },
  };
}
