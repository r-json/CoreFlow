import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { Keypair } from '@stellar/stellar-sdk';
import { eq } from 'drizzle-orm';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as accountRoute from '../account/index.js';
import * as walletRoute from '../account/wallet.js';
import * as adminProofRoute from '../admin/onboarding-proof.js';
import * as googleCallback from '../auth/google/callback.js';
import * as googleStart from '../auth/google/start.js';
import * as sessionRoute from '../auth/session.js';
import * as varialRoute from '../auth/varial.js';
import * as draftsRoute from '../drafts/index.js';
import { onboardOrLoginGoogleUser, onboardOrLoginVarialUser } from '../_lib/auth/onboarding.js';
import { createUserSession } from '../_lib/auth/session.js';
import { getPlatformConfig } from '../_lib/config.js';
import { sha256Hex, signSep53Message } from '../_lib/crypto/envelope.js';
import { closeDb, ensurePlatformSchema, setTestDbOverride, type PlatformDb } from '../_lib/db/client.js';
import * as schema from '../_lib/db/schema.js';
import type { SponsorProvisionResult, SponsorTransport } from '../_lib/stellar/sponsor.js';

const ORIGIN = 'https://app.example.com';
const ADMIN = 'admin@example.com';
const SAME_ORIGIN = { 'sec-fetch-site': 'same-origin' };
const EXPORT_KEY = { action: 'export_secret', acknowledgeCustodyRisk: true };

let ledger = 0;
const confirmed = (key: string): SponsorProvisionResult => ({
  txHash: sha256Hex(`${++ledger}:${key}`),
  ledger,
  explorerUrl: 'https://stellar.expert/explorer/testnet/tx/x',
  sponsorPublicKey: key,
  network: 'testnet',
  registrationMode: 'CAP33_SPONSORED_CREATE',
});
const transport: SponsorTransport = {
  submitSponsoredCreateAccount: async (input) => confirmed(input.userKeypair.publicKey()),
  submitWalletRegistrationTx: async (input) => confirmed(input.userPublicKey),
};

type Headers_ = Record<string, string>;
function send(method: string, path: string, body?: unknown, headers: Headers_ = {}): Request {
  return new Request(`${ORIGIN}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...headers },
    ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
  });
}
const errorCode = async (res: Response) => ((await res.json()) as { error: { code: string } }).error.code;
const firstCookie = (header: string | null) => header!.split(';')[0]!;

describe('Security boundaries: sign-in identity, request origin and admin access', () => {
  let pglite: PGlite;
  let db: PlatformDb;
  let n = 0;

  const signUp = async (email = `user${++n}@example.com`) => {
    const { user, primaryWallet } = await onboardOrLoginGoogleUser(
      { googleSub: `sub:${email}`, email, emailVerified: true, displayName: 'Test Builder' },
      getPlatformConfig(),
      transport,
    );
    const { cookieHeader } = await createUserSession(user.id, new Request(ORIGIN), getPlatformConfig());
    return { user, wallet: primaryWallet, cookie: firstCookie(cookieHeader) };
  };
  const exportKey = async (cookie: string) => {
    const res = await walletRoute.POST(send('POST', '/api/account/wallet', EXPORT_KEY, { ...SAME_ORIGIN, cookie }));
    return Keypair.fromSecret(((await res.json()) as { secretKey: string }).secretKey);
  };
  const varialVerifyBody = async (kp: Keypair) => {
    const res = await varialRoute.POST(
      send('POST', '/api/auth/varial', { action: 'challenge', address: kp.publicKey() }, SAME_ORIGIN),
    );
    const { challengeId, message } = (await res.json()) as { challengeId: string; message: string };
    return {
      action: 'verify',
      address: kp.publicKey(),
      challengeId,
      signedMessage: signSep53Message(message, kp),
    };
  };
  const proof = (query: string, headers: Headers_) =>
    adminProofRoute.GET(new Request(`${ORIGIN}/api/admin/onboarding-proof${query}`, { headers }));

  beforeAll(async () => {
    vi.stubEnv('DATABASE_URL', 'postgresql://pglite@localhost/coreflow_test');
    vi.stubEnv('APP_BASE_URL', ORIGIN);
    vi.stubEnv('SESSION_SECRET', randomBytes(32).toString('hex'));
    vi.stubEnv('WALLET_ENCRYPTION_KEY', randomBytes(32).toString('hex'));
    vi.stubEnv('STELLAR_NETWORK', 'testnet');
    vi.stubEnv('STELLAR_SPONSOR_SECRET', Keypair.random().secret());
    // Nothing in this file may reach a real network.
    vi.stubGlobal('fetch', () => Promise.reject(new Error('network blocked in tests')));
    pglite = new PGlite();
    setTestDbOverride(drizzlePglite(pglite, { schema }) as unknown as PlatformDb);
    db = await ensurePlatformSchema(process.env.DATABASE_URL!);
  });

  beforeEach(() => {
    vi.stubEnv('ADMIN_PROOF_EMAILS', ADMIN);
    vi.stubEnv('ADMIN_PROOF_SECRET', '');
    vi.spyOn(console, 'info').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    setTestDbOverride(null);
    await closeDb();
    await pglite.close();
  });

  describe('a wallet key is not a way into a Google account', () => {
    it('refuses wallet sign-in with the exported key of a Google user', async () => {
      const owner = await signUp();
      const leaked = await exportKey(owner.cookie);

      const res = await varialRoute.POST(
        send('POST', '/api/auth/varial', await varialVerifyBody(leaked), SAME_ORIGIN),
      );
      expect(res.status).toBe(409);
      expect(res.headers.get('set-cookie')).toBeNull();
      expect(await errorCode(res)).toBe('ADDRESS_USES_GOOGLE_SIGN_IN');
    });

    it('refuses it too when the user row lost its address, and creates no second account', async () => {
      const owner = await signUp();
      await db
        .update(schema.platformUsers)
        .set({ primaryStellarAddress: null })
        .where(eq(schema.platformUsers.id, owner.user.id));
      const before = (await db.select().from(schema.platformUsers)).length;

      await expect(
        onboardOrLoginVarialUser(owner.wallet.publicKey, getPlatformConfig(), transport),
      ).rejects.toMatchObject({ code: 'ADDRESS_USES_GOOGLE_SIGN_IN' });
      expect(await db.select().from(schema.platformUsers)).toHaveLength(before);
    });

    it('still signs Varial users in, and lets a key start fresh once its Google account is deleted', async () => {
      const varial = Keypair.random();
      const config = getPlatformConfig();
      const first = await onboardOrLoginVarialUser(varial.publicKey(), config, transport);
      const again = await varialRoute.POST(
        send('POST', '/api/auth/varial', await varialVerifyBody(varial), SAME_ORIGIN),
      );
      expect(again.status).toBe(200);
      expect(((await again.json()) as { user: { id: string } }).user.id).toBe(first.user.id);

      const owner = await signUp();
      await db.delete(schema.platformUsers).where(eq(schema.platformUsers.id, owner.user.id));
      const fresh = await onboardOrLoginVarialUser(owner.wallet.publicKey, config, transport);
      expect(fresh.isNewUser).toBe(true);
    });
  });

  describe('requests that change something must come from our own site', () => {
    type Handler = (request: Request) => Promise<Response>;
    const routes: Array<[string, Handler, string, string, unknown]> = [
      ['Varial sign-in', varialRoute.POST, 'POST', '/api/auth/varial', { action: 'challenge' }],
      ['Google sign-in', googleCallback.POST, 'POST', '/api/auth/google/callback', { credential: 'x'.repeat(40) }],
      ['sign out', sessionRoute.POST, 'POST', '/api/auth/session', { action: 'logout' }],
      ['account update', accountRoute.PATCH, 'PATCH', '/api/account', { displayName: 'Mallory' }],
      ['account deletion', accountRoute.DELETE, 'DELETE', '/api/account', { confirmation: 'DELETE' }],
      ['wallet action', walletRoute.POST, 'POST', '/api/account/wallet', EXPORT_KEY],
      ['draft create', draftsRoute.POST, 'POST', '/api/drafts', { title: 't' }],
      ['draft update', draftsRoute.PATCH, 'PATCH', '/api/drafts', { id: 'drf_x' }],
      ['draft delete', draftsRoute.DELETE, 'DELETE', '/api/drafts?id=drf_x', undefined],
    ];
    const hostile: Array<[string, Headers_]> = [
      ['another site', { 'sec-fetch-site': 'cross-site', origin: 'https://evil.example' }],
      ['a sibling subdomain', { 'sec-fetch-site': 'same-site', origin: 'https://blog.example.com' }],
      ['an older browser on another site', { origin: 'https://evil.example' }],
      ['a sandboxed frame', { origin: 'null' }],
      ['an unknown source', {}],
    ];

    it.each(routes)('%s refuses every foreign source', async (_name, handler, method, path, body) => {
      const { user, cookie } = await signUp();
      for (const [source, headers] of hostile) {
        const res = await handler(send(method, path, body, { ...headers, cookie }));
        expect(res.status, source).toBe(403);
        expect(await errorCode(res), source).toBe('CROSS_SITE_REQUEST');
        expect(res.headers.get('set-cookie'), source).toBeNull();
      }
      const [row] = await db.select().from(schema.platformUsers).where(eq(schema.platformUsers.id, user.id));
      expect(row?.displayName).toBe('Test Builder');
    });

    it('accepts our own site, with or without the newer browser header', async () => {
      const { cookie } = await signUp();
      for (const headers of [SAME_ORIGIN, { origin: ORIGIN }] as Headers_[]) {
        const res = await accountRoute.PATCH(send('PATCH', '/api/account', { bio: 'hi' }, { ...headers, cookie }));
        expect(res.status).toBe(200);
      }
    });

    it('accepts a preview deployment calling its own address', async () => {
      const preview = 'https://coreflow-git-branch.vercel.app';
      const res = await sessionRoute.POST(
        new Request(`${preview}/api/auth/session`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', origin: preview },
          body: JSON.stringify({ action: 'logout' }),
        }),
      );
      expect(res.status).toBe(200);
    });

    it('refuses a sign-in posted by a plain HTML form', async () => {
      const body = JSON.stringify(await varialVerifyBody(Keypair.random()));
      const res = await varialRoute.POST(
        send('POST', '/api/auth/varial', body, { ...SAME_ORIGIN, 'content-type': 'text/plain' }),
      );
      expect(res.status).toBe(415);
      expect(res.headers.get('set-cookie')).toBeNull();
    });

    it('refuses oversized bodies, whether or not their length is declared', async () => {
      const { cookie } = await signUp();
      const huge = JSON.stringify({ bio: 'x'.repeat(9 * 1024) });
      const declared = await accountRoute.PATCH(
        send('PATCH', '/api/account', huge, { ...SAME_ORIGIN, cookie, 'content-length': String(huge.length) }),
      );
      expect(declared.status).toBe(413);

      const streamed = await accountRoute.PATCH(
        new Request(`${ORIGIN}/api/account`, {
          method: 'PATCH',
          headers: { 'content-type': 'application/json', ...SAME_ORIGIN, cookie },
          body: new Blob([huge]).stream(),
          duplex: 'half',
        } as RequestInit),
      );
      expect(streamed.status).toBe(413);
    });

    it('accepts the largest valid draft and refuses unknown fields', async () => {
      const { cookie } = await signUp();
      const draft = {
        title: 'Largest draft',
        claimTypeName: 'kyc.verified.v1',
        subject: 'account:1',
        payload: '\u0001'.repeat(4000),
        contractId: 'C'.repeat(56),
      };
      const headers = { ...SAME_ORIGIN, cookie };
      expect((await draftsRoute.POST(send('POST', '/api/drafts', draft, headers))).status).toBe(201);
      expect((await draftsRoute.POST(send('POST', '/api/drafts', { ...draft, userId: 'x' }, headers))).status).toBe(400);
      const patch = await accountRoute.PATCH(send('PATCH', '/api/account', { role: 'ADMIN' }, headers));
      expect(patch.status).toBe(400);
    });
  });

  describe('admin access comes only from explicit settings', () => {
    it('has no built-in admin and borrows no other secret', async () => {
      const config = getPlatformConfig({
        DATABASE_URL: 'postgresql://x@localhost/y',
        CRON_SECRET: 'cron-value',
        INDEXER_SECRET: 'indexer-value',
      } as unknown as NodeJS.ProcessEnv);
      expect(config.adminProofEmails).toEqual([]);
      expect(config.adminProofSecret).toBe('');

      vi.stubEnv('ADMIN_PROOF_EMAILS', '');
      vi.stubEnv('CRON_SECRET', 'cron-value');
      expect((await proof('', { authorization: 'Bearer cron-value' })).status).toBe(401);
      expect((await proof('', { authorization: 'Bearer ' })).status).toBe(401);
      const { cookie } = await signUp();
      expect((await proof('', { cookie })).status).toBe(403);
      vi.stubEnv('CRON_SECRET', '');
    });

    it('lets a listed Google admin export emails, but not the shared secret', async () => {
      vi.stubEnv('ADMIN_PROOF_SECRET', 'proof-secret-value');
      const admin = await signUp(ADMIN);
      const full = await proof('?includeEmail=1', { cookie: admin.cookie });
      expect(full.status).toBe(200);
      expect(await full.text()).toContain(ADMIN);

      const bearer = { authorization: 'Bearer proof-secret-value' };
      const masked = await proof('', bearer);
      expect(masked.status).toBe(200);
      expect(await masked.text()).not.toContain(ADMIN);
      const refused = await proof('?includeEmail=1', bearer);
      expect(refused.status).toBe(403);
      expect(await errorCode(refused)).toBe('EMAIL_EXPORT_REQUIRES_ADMIN_SESSION');
    });

    it('allows developer sign-in only on this computer', async () => {
      const dev = (env: Record<string, string>) =>
        getPlatformConfig({ COREFLOW_DEV_AUTH_MODE: '1', ...env } as unknown as NodeJS.ProcessEnv).devAuthMode;
      expect(dev({})).toBe(true);
      expect(dev({ APP_BASE_URL: 'http://localhost:5173' })).toBe(true);
      expect(dev({ APP_BASE_URL: 'http://127.0.0.1:5173' })).toBe(true);
      expect(dev({ APP_BASE_URL: 'https://staging.example.com' })).toBe(false);
      expect(dev({ APP_BASE_URL: 'http://localhost.evil.example' })).toBe(false);
      expect(dev({ APP_BASE_URL: 'not a url' })).toBe(false);
      expect(dev({ VERCEL: '1' })).toBe(false);
      expect(dev({ VERCEL_ENV: 'preview' })).toBe(false);
      expect(dev({ VERCEL_ENV: 'preview', APP_BASE_URL: 'http://localhost:5173' })).toBe(false);
      expect(dev({ NODE_ENV: 'production' })).toBe(false);

      vi.stubEnv('COREFLOW_DEV_AUTH_MODE', '1');
      const res = await googleStart.GET(
        new Request(`${ORIGIN}/api/auth/google/start?mode=dev&email=${encodeURIComponent(ADMIN)}`),
      );
      vi.stubEnv('COREFLOW_DEV_AUTH_MODE', '');
      expect(res.headers.get('set-cookie') ?? '').not.toContain('cf_session=');
    });
  });

  it('neutralizes spreadsheet formulas in the CSV export', async () => {
    const { cookie } = await signUp(ADMIN);
    // Google supplies emails, so write hostile values straight to the table to cover every trigger.
    for (const [i, lead] of ['=', '+', '-', '@', '\t', '\r'].entries()) {
      const { user } = await signUp();
      await db
        .update(schema.platformUsers)
        .set({ email: `${lead}cmd${i}"@example.com` })
        .where(eq(schema.platformUsers.id, user.id));
    }
    const csv = await (await proof('?format=csv&includeEmail=1', { cookie })).text();
    for (const [i, lead] of ['=', '+', '-', '@', '\t', '\r'].entries()) {
      expect(csv).toContain(`"'${lead}cmd${i}""@example.com"`);
    }
  });

  it('keeps no personal detail in the log line written after an account is deleted', async () => {
    const { user, cookie } = await signUp('someone@private-domain.example');
    const res = await accountRoute.DELETE(
      send('DELETE', '/api/account', { confirmation: 'DELETE' }, { ...SAME_ORIGIN, cookie }),
    );
    expect(res.status).toBe(200);
    const deletionLog = vi
      .mocked(console.info)
      .mock.calls.map((c) => String(c[0]))
      .filter((line) => line.includes('account_deleted'));
    expect(deletionLog).toHaveLength(1);
    expect(deletionLog[0]).not.toContain(user.id);
    expect(deletionLog[0]).not.toContain('private-domain');
  });
});
