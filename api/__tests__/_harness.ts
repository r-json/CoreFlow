import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { Keypair } from '@stellar/stellar-sdk';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { vi } from 'vitest';
import * as googleStart from '../auth/google/start.js';
import * as varialRoute from '../auth/varial.js';
import { onboardOrLoginGoogleUser } from '../_lib/auth/onboarding.js';
import { createUserSession } from '../_lib/auth/session.js';
import { getPlatformConfig } from '../_lib/config.js';
import { sha256Hex, signSep53Message } from '../_lib/crypto/envelope.js';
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
  // Every test request comes from one place. rate-limit.test.ts turns the limits back on.
  vi.stubEnv('RATE_LIMIT_MODE', 'record');
  // The only address that answers is Google's key list, with a key made for these tests.
  const jwk = { ...(await exportJWK((await googleKeys).publicKey)), kid: 'test', alg: 'RS256', use: 'sig' };
  vi.stubGlobal('fetch', async (url: unknown) => {
    if (String(url) !== 'https://www.googleapis.com/oauth2/v3/certs') throw new Error('network blocked in tests');
    return Response.json({ keys: [jwk] });
  });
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

const googleKeys = generateKeyPair('RS256');

export const cookiesOf = (res: Response) =>
  res.headers
    .getSetCookie()
    .map((c) => c.split(';')[0]!)
    .join('; ');

/** What the Google button does: ask for a one-time code, then return a token signed by Google. */
export async function googleCredential(email: string, sub = `sub:${email}`) {
  const res = await googleStart.GET(new Request(`${ORIGIN}/api/auth/google/start?mode=nonce`));
  const { nonce, clientId } = (await res.json()) as { nonce: string; clientId: string };
  const credential = await new SignJWT({ nonce, email, email_verified: true, name: 'Test Builder' })
    .setProtectedHeader({ alg: 'RS256', kid: 'test' })
    .setIssuer('https://accounts.google.com')
    .setAudience(clientId)
    .setSubject(sub)
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign((await googleKeys).privateKey);
  return { credential, nonceCookie: cookiesOf(res) };
}

/** Asks for a wallet challenge and signs it. Returns the body and the cookie that go back. */
export async function varialProof(kp: Keypair, purpose?: string) {
  const res = await varialRoute.POST(
    send('POST', '/api/auth/varial', { action: 'challenge', address: kp.publicKey(), ...(purpose ? { purpose } : {}) }),
  );
  const { challengeId, message } = (await res.json()) as { challengeId: string; message: string };
  return {
    message,
    cookie: cookiesOf(res),
    body: { action: 'verify', address: kp.publicKey(), challengeId, signedMessage: signSep53Message(message, kp) },
  };
}
