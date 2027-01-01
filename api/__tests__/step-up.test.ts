import { Keypair } from '@stellar/stellar-sdk';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as accountRoute from '../account/index.js';
import * as walletRoute from '../account/wallet.js';
import * as adminProofRoute from '../admin/onboarding-proof.js';
import * as googleCallback from '../auth/google/callback.js';
import * as sessionRoute from '../auth/session.js';
import * as varialRoute from '../auth/varial.js';
import { consumeGisNonce, createGoogleOAuthStart } from '../_lib/auth/google.js';
import { onboardOrLoginVarialUser } from '../_lib/auth/onboarding.js';
import { PERMISSIONS, requirePermission, type Permission } from '../_lib/auth/permissions.js';
import { createUserSession } from '../_lib/auth/session.js';
import { getPlatformConfig } from '../_lib/config.js';
import type { PlatformDb } from '../_lib/db/client.js';
import { platformSessions, platformUsers, platformWallets } from '../_lib/db/schema.js';
import {
  ADMIN,
  cookiesOf,
  errorCode,
  googleCredential,
  ORIGIN,
  send,
  signUp,
  startPlatform,
  transport,
  varialProof,
} from './_harness.js';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

describe('Fresh sign-in and session lifetime', () => {
  let db: PlatformDb;
  let stop: () => Promise<void>;

  const exportKey = (cookie: string) =>
    walletRoute.POST(
      send('POST', '/api/account/wallet', { action: 'export_secret', acknowledgeCustodyRisk: true }, { cookie }),
    );
  const erase = (cookie: string) =>
    accountRoute.DELETE(send('DELETE', '/api/account', { confirmation: 'DELETE' }, { cookie }));
  const google = async (email: string, cookie = '', extra: Record<string, unknown> = {}, sub?: string) => {
    const { credential, nonceCookie } = await googleCredential(email, sub);
    return googleCallback.POST(
      send('POST', '/api/auth/google/callback', { credential, ...extra }, { cookie: `${nonceCookie}; ${cookie}` }),
    );
  };
  const age = (userId: string, set: Partial<typeof platformSessions.$inferInsert>) =>
    db.update(platformSessions).set(set).where(eq(platformSessions.userId, userId));
  const ago = (ms: number) => new Date(Date.now() - ms);
  const signedIn = async (cookie: string) =>
    (
      (await (
        await sessionRoute.GET(new Request(`${ORIGIN}/api/auth/session`, { headers: { cookie } }))
      ).json()) as { authenticated: boolean }
    ).authenticated;
  const users = async () => (await db.select().from(platformUsers)).length;
  const sessionCookie = (res: Response) =>
    cookiesOf(res)
      .split('; ')
      .find((c) => c.startsWith('cf_session=') && c.length > 'cf_session='.length);

  beforeAll(async () => {
    ({ db, stop } = await startPlatform());
  });
  beforeEach(async () => {
    vi.stubEnv('RATE_LIMIT_MODE', 'record');
    vi.spyOn(console, 'info').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await db.delete(platformUsers);
  });
  afterAll(() => stop());

  it('exports a key once per fresh sign-in', async () => {
    const { cookie } = await signUp();
    expect((await exportKey(cookie)).status).toBe(200);
    const again = await exportKey(cookie);
    expect(again.status).toBe(403);
    expect(await errorCode(again)).toBe('FRESH_SIGN_IN_REQUIRED');
  });

  it('lets only one of two simultaneous exports through', async () => {
    const { cookie } = await signUp();
    const both = await Promise.all([exportKey(cookie), exportKey(cookie)]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 403]);
  });

  it('asks for a fresh sign-in after 10 minutes, and for sessions from before this release', async () => {
    const { user, cookie } = await signUp();
    for (const stepUpAt of [ago(11 * MINUTE), null]) {
      await age(user.id, { stepUpAt });
      expect((await exportKey(cookie)).status).toBe(403);
      expect(await errorCode(await erase(cookie))).toBe('FRESH_SIGN_IN_REQUIRED');
    }
    await age(user.id, { stepUpAt: ago(9 * MINUTE) });
    expect((await erase(cookie)).status).toBe(200);
  });

  it('asks admins for one before the sensitive permissions and before emails are exported', async () => {
    const { user, cookie } = await signUp(ADMIN);
    await age(user.id, { stepUpAt: null });
    const stale: string[] = [];
    for (const permission of Object.keys(PERMISSIONS) as Permission[]) {
      const check = await requirePermission(new Request(ORIGIN, { headers: { cookie } }), permission, getPlatformConfig());
      if (!check.ok) {
        expect(await errorCode(check.response)).toBe('FRESH_SIGN_IN_REQUIRED');
        stale.push(permission);
      }
    }
    expect(stale.sort()).toEqual(['sponsorship:pause', 'users:reveal_pii', 'users:set_role', 'users:set_status']);
    const proof = (query: string) =>
      adminProofRoute.GET(new Request(`${ORIGIN}/api/admin/onboarding-proof${query}`, { headers: { cookie } }));
    expect((await proof('')).status).toBe(200);
    expect(await errorCode(await proof('?includeEmail=1'))).toBe('FRESH_SIGN_IN_REQUIRED');
  });

  describe('with Google', () => {
    it('refreshes the same session under a new token', async () => {
      const { user, cookie } = await signUp();
      await age(user.id, { stepUpAt: null });
      const res = await google(user.email!, cookie, { purpose: 'step_up' });
      expect(res.status).toBe(200);
      const fresh = sessionCookie(res)!;
      expect(fresh).not.toBe(cookie);
      expect(await signedIn(cookie)).toBe(false);
      expect(await db.select().from(platformSessions)).toHaveLength(1);
      expect((await exportKey(fresh)).status).toBe(200);
    });

    it('refuses a different Google account, and neither switches to it nor creates it', async () => {
      const { user, cookie } = await signUp();
      await signUp('other@example.com');
      await age(user.id, { stepUpAt: null });
      const before = await users();
      for (const email of ['other@example.com', 'brand-new@example.com']) {
        const res = await google(email, cookie, { purpose: 'step_up' });
        expect(res.status).toBe(403);
        expect(await errorCode(res)).toBe('DIFFERENT_ACCOUNT');
        expect(sessionCookie(res)).toBeUndefined();
      }
      // Same email, different Google account.
      expect((await google(user.email!, cookie, { purpose: 'step_up' }, 'sub:impostor')).status).toBe(403);
      expect(await users()).toBe(before);
      expect((await exportKey(cookie)).status).toBe(403);
    });

    it('needs someone to be signed in already', async () => {
      const res = await google('nobody@example.com', '', { purpose: 'step_up' });
      expect(res.status).toBe(401);
      expect(await users()).toBe(0);
    });

    it('accepts each one-time code once, even when its cookie is sent again', async () => {
      const { credential, nonceCookie } = await googleCredential('once@example.com');
      const post = () =>
        googleCallback.POST(send('POST', '/api/auth/google/callback', { credential }, { cookie: nonceCookie }));
      const results = await Promise.all([post(), post()]);
      expect(results.map((r) => r.status).sort()).toEqual([200, 401]);
      expect((await post()).status).toBe(401);
    });

    it('still remembers a used code at the moment it expires', async () => {
      // The age check can pass just before this moment and the code be recorded just after it.
      const expired = { nonce: 'used-once', issuedAt: Date.now() - 15 * MINUTE - 1 };
      expect(await consumeGisNonce(expired, getPlatformConfig())).toBe(true);
      expect(await consumeGisNonce(expired, getPlatformConfig())).toBe(false);
    });

    it('sends a one-time code with the redirect sign-in too', () => {
      const { authUrl } = createGoogleOAuthStart({ ...getPlatformConfig(), googleClientSecret: 'x' });
      expect(new URL(authUrl).searchParams.get('nonce')).toMatch(/^[\w-]{20,}$/);
    });
  });

  describe('with a wallet', () => {
    const wallet = async () => {
      const kp = Keypair.random();
      const { user } = await onboardOrLoginVarialUser(kp.publicKey(), getPlatformConfig(), transport);
      const { cookieHeader } = await createUserSession(user.id, new Request(ORIGIN), getPlatformConfig());
      return { kp, user, cookie: cookieHeader.split(';')[0]! };
    };
    const verify = (proof: Awaited<ReturnType<typeof varialProof>>, cookie = '') =>
      varialRoute.POST(send('POST', '/api/auth/varial', proof.body, { cookie: `${proof.cookie}; ${cookie}` }));

    it('refreshes the session of the same wallet only', async () => {
      const { kp, user, cookie } = await wallet();
      await age(user.id, { stepUpAt: null });
      const other = await verify(await varialProof(Keypair.random(), 'step_up'), cookie);
      expect(await errorCode(other)).toBe('DIFFERENT_ACCOUNT');
      expect(await users()).toBe(1);
      const res = await verify(await varialProof(kp, 'step_up'), cookie);
      expect(res.status).toBe(200);
      expect((await erase(sessionCookie(res)!)).status).toBe(200);
    });

    it('works only in the browser that asked for the message', async () => {
      const kp = Keypair.random();
      const proof = await varialProof(kp);
      expect((await verify({ ...proof, cookie: '' })).status).toBe(401);
      const someoneElse = await varialProof(Keypair.random());
      expect((await verify({ ...proof, cookie: someoneElse.cookie })).status).toBe(401);
      expect((await verify(proof)).status).toBe(200);
      expect((await verify(proof)).status).toBe(401);
    });

    it('says in the message what the signature is for', async () => {
      const kp = Keypair.random();
      const texts = await Promise.all([undefined, 'step_up', 'link_address'].map(async (p) => (await varialProof(kp, p)).message));
      const purposes = texts.map((t) => /^Purpose: (.+)$/m.exec(t)?.[1]);
      expect(new Set(purposes).size).toBe(3);
      expect(purposes.every(Boolean)).toBe(true);
    });

    it('links an address only to a signed-in account, and only with its signature', async () => {
      const { user, cookie } = await signUp();
      const kp = Keypair.random();
      const typed = await accountRoute.PATCH(
        send('PATCH', '/api/account', { linkExternalAddress: kp.publicKey() }, { cookie }),
      );
      expect(typed.status).toBe(400);

      expect((await verify(await varialProof(kp, 'link_address'))).status).toBe(401);
      const before = await users();
      const res = await verify(await varialProof(kp, 'link_address'), cookie);
      expect(res.status).toBe(200);
      expect(sessionCookie(res)).toBeUndefined();
      expect(await users()).toBe(before);
      await verify(await varialProof(kp, 'link_address'), cookie);
      const linked = (await db.select().from(platformWallets).where(eq(platformWallets.userId, user.id))).filter(
        (w) => w.custodyMode === 'EXTERNAL_LINKED',
      );
      expect(linked.map((w) => w.publicKey)).toEqual([kp.publicKey()]);
    });

    it('does not accept a signature with someone else’s key', async () => {
      const proof = await varialProof(Keypair.random(), 'link_address');
      const { cookie } = await signUp();
      const forged = { ...proof, body: { ...proof.body, signedMessage: Keypair.random().sign(Buffer.from('x')).toString('base64') } };
      expect((await verify(forged, cookie)).status).toBe(401);
    });
  });

  it('ends sessions after 7 days without use, and admin sessions after 12 hours', async () => {
    const user = await signUp();
    await age(user.user.id, { lastSeenAt: ago(6 * 24 * HOUR), createdAt: ago(13 * 24 * HOUR) });
    expect(await signedIn(user.cookie)).toBe(true);
    await age(user.user.id, { lastSeenAt: ago(8 * 24 * HOUR) });
    expect(await signedIn(user.cookie)).toBe(false);

    const admin = await signUp(ADMIN);
    await age(admin.user.id, { createdAt: ago(11 * HOUR) });
    expect(await signedIn(admin.cookie)).toBe(true);
    await age(admin.user.id, { createdAt: ago(13 * HOUR) });
    expect(await signedIn(admin.cookie)).toBe(false);
  });
});
