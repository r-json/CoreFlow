import { Keypair } from '@stellar/stellar-sdk';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as walletRoute from '../account/wallet.js';
import * as googleCallback from '../auth/google/callback.js';
import * as googleStart from '../auth/google/start.js';
import * as varialRoute from '../auth/varial.js';
import * as draftsRoute from '../drafts/index.js';
import { onboardOrLoginVarialUser } from '../_lib/auth/onboarding.js';
import { getPlatformConfig, LIMITS } from '../_lib/config.js';
import type { PlatformDb } from '../_lib/db/client.js';
import {
  platformClaimDrafts,
  platformRateLimits,
  platformSecurityEvents,
  platformSessions,
  platformUsers,
} from '../_lib/db/schema.js';
import { clientNetwork } from '../_lib/http.js';
import { countHit } from '../_lib/rate-limit.js';
import { errorCode, googleCredential, ORIGIN, send, signUp, startPlatform, transport, varialProof } from './_harness.js';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

const DAY = 86_400;
const from = (ip: string) => ({ 'x-forwarded-for': ip });

describe('Rate limits', () => {
  let db: PlatformDb;
  let stop: () => Promise<void>;

  const challenge = (ip: string) =>
    varialRoute.POST(
      send('POST', '/api/auth/varial', { action: 'challenge', address: Keypair.random().publicKey() }, from(ip)),
    );
  const draft = { title: 't', claimTypeName: 'kyc.v1', subject: 'a:1', payload: 'x', contractId: 'C'.repeat(56) };
  const saveDraft = (cookie: string) => draftsRoute.POST(send('POST', '/api/drafts', draft, { cookie }));

  beforeAll(async () => {
    ({ db, stop } = await startPlatform());
  });
  beforeEach(async () => {
    vi.stubEnv('RATE_LIMITS', '');
    vi.stubEnv('RATE_LIMIT_MODE', '');
    vi.spyOn(console, 'info').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await db.delete(platformRateLimits);
    await db.delete(platformUsers);
  });
  afterAll(() => stop());

  it('refuses the request after the limit, says when to retry, and leaves other networks alone', async () => {
    vi.stubEnv('RATE_LIMITS', `challenge=2/${DAY}`);
    expect((await challenge('203.0.113.7')).status).toBe(200);
    expect((await challenge('203.0.113.7')).status).toBe(200);
    const refused = await challenge('203.0.113.7');
    expect(refused.status).toBe(429);
    expect(Number(refused.headers.get('retry-after'))).toBeGreaterThan(0);
    expect(Number(refused.headers.get('retry-after'))).toBeLessThanOrEqual(DAY);
    expect(await errorCode(refused)).toBe('RATE_LIMITED');
    expect((await challenge('203.0.113.8')).status).toBe(200);

    // Google's one-time codes share the same allowance.
    const nonce = await googleStart.GET(
      new Request(`${ORIGIN}/api/auth/google/start?mode=nonce`, { headers: from('203.0.113.7') }),
    );
    expect(nonce.status).toBe(429);
  });

  it('counts simultaneous requests exactly', async () => {
    vi.stubEnv('RATE_LIMITS', `challenge=5/${DAY}`);
    const all = await Promise.all(Array.from({ length: 12 }, () => challenge('203.0.113.7')));
    expect(all.filter((r) => r.status === 200)).toHaveLength(5);
  });

  it('starts again in the next period and clears out old counts', async () => {
    vi.stubEnv('RATE_LIMITS', `challenge=1/${DAY}`);
    await challenge('203.0.113.7');
    expect((await challenge('203.0.113.7')).status).toBe(429);
    await db.execute(sql`UPDATE platform_rate_limits SET window_start = window_start - interval '3 days'`);
    expect((await challenge('203.0.113.7')).status).toBe(200);
    expect(await db.select().from(platformRateLimits)).toHaveLength(1);
  });

  it('stores no IP address and no user ID', async () => {
    const { user, cookie } = await signUp();
    await challenge('203.0.113.7');
    await saveDraft(cookie);
    const stored = JSON.stringify(await db.select().from(platformRateLimits));
    expect(stored).not.toContain('203.0.113');
    expect(stored).not.toContain(user.id);
  });

  it('can be switched to record only', async () => {
    vi.stubEnv('RATE_LIMITS', `challenge=1/${DAY}`);
    vi.stubEnv('RATE_LIMIT_MODE', 'record');
    await challenge('203.0.113.7');
    expect((await challenge('203.0.113.7')).status).toBe(200);
    expect(vi.mocked(console.info).mock.calls.flat().join()).toContain('rate_limited');
  });

  it('ignores settings it cannot read and keeps the built-in limits', () => {
    vi.stubEnv('RATE_LIMITS', 'challenge=0/60, sign_in=abc, unknown=5/60, export_key=9/60, save_draft=-1/5');
    const { rateLimits } = getPlatformConfig();
    expect(rateLimits).toEqual({ export_key: { max: 9, seconds: 60 } });
    expect(LIMITS.challenge.max).toBeGreaterThan(0);
  });

  it('limits sign-ins', async () => {
    vi.stubEnv('RATE_LIMITS', `sign_in=1/${DAY}`);
    const signIn = async () => {
      const { credential, nonceCookie } = await googleCredential('a@example.com');
      return googleCallback.POST(
        send('POST', '/api/auth/google/callback', { credential }, { cookie: nonceCookie, ...from('203.0.113.7') }),
      );
    };
    expect((await signIn()).status).toBe(200);
    expect((await signIn()).status).toBe(429);
  });

  it('limits new accounts from one network, but not people who already have one', async () => {
    vi.stubEnv('RATE_LIMITS', `new_account=1/${DAY}`);
    const signIn = async (kp: Keypair) => {
      const proof = await varialProof(kp);
      return varialRoute.POST(
        send('POST', '/api/auth/varial', proof.body, { cookie: proof.cookie, ...from('203.0.113.7') }),
      );
    };
    const first = Keypair.random();
    expect((await signIn(first)).status).toBe(200);
    const second = await signIn(Keypair.random());
    expect(second.status).toBe(429);
    expect(second.headers.get('retry-after')).not.toBeNull();
    expect((await signIn(first)).status).toBe(200);
    expect(await db.select().from(platformUsers)).toHaveLength(1);
  });

  it('limits key exports and setup retries per person', async () => {
    vi.stubEnv('RATE_LIMITS', `export_key=1/${DAY},retry_sponsorship=1/${DAY}`);
    const { user, cookie } = await signUp();
    const post = (body: unknown) => walletRoute.POST(send('POST', '/api/account/wallet', body, { cookie }));
    const exportKey = { action: 'export_secret', acknowledgeCustodyRisk: true };
    expect((await post(exportKey)).status).toBe(200);
    await db.update(platformSessions).set({ stepUpAt: new Date() }).where(eq(platformSessions.userId, user.id));
    expect((await post(exportKey)).status).toBe(429);
    expect((await post({ action: 'retry_sponsor' })).status).toBe(200);
    expect((await post({ action: 'retry_sponsor' })).status).toBe(429);
  });

  it('limits how fast drafts are saved and how many are kept', async () => {
    const { user, cookie } = await signUp();
    await db.insert(platformClaimDrafts).values(
      Array.from({ length: 99 }, (_, i) => ({ ...draft, id: `drf_${i}`, userId: user.id })),
    );
    expect((await saveDraft(cookie)).status).toBe(201);
    const full = await saveDraft(cookie);
    expect(full.status).toBe(409);
    expect(await errorCode(full)).toBe('DRAFT_LIMIT_REACHED');

    vi.stubEnv('RATE_LIMITS', `save_draft=1/${DAY}`);
    await db.delete(platformRateLimits);
    const other = await signUp();
    expect((await saveDraft(other.cookie)).status).toBe(201);
    expect((await saveDraft(other.cookie)).status).toBe(429);
  });

  it.each(['', 'record'])('logs a suspended account’s repeated sign-ins once an hour (mode "%s")', async (mode) => {
    vi.stubEnv('RATE_LIMIT_MODE', mode);
    vi.stubEnv('RATE_LIMITS', `refused_sign_in_log=1/${DAY}`);
    const address = Keypair.random().publicKey();
    const { user } = await onboardOrLoginVarialUser(address, getPlatformConfig(), transport);
    await db.update(platformUsers).set({ status: 'SUSPENDED' }).where(eq(platformUsers.id, user.id));
    for (let i = 0; i < 3; i++) {
      await expect(onboardOrLoginVarialUser(address, getPlatformConfig(), transport)).rejects.toThrow();
    }
    const events = await db.select().from(platformSecurityEvents).where(eq(platformSecurityEvents.actorRef, user.auditRef));
    expect(events).toHaveLength(1);
  });

  it('groups IPv6 by network, because one person holds a whole range', () => {
    const of = (ip?: string) => clientNetwork(new Request(ORIGIN, ip ? { headers: from(ip) } : {}));
    expect(of('203.0.113.7, 10.0.0.1')).toBe('203.0.113.7');
    expect(of('2001:db8:1:2:aaaa::1')).toBe(of('2001:db8:1:2:bbbb:cccc:dddd:eeee'));
    expect(of('2001:db8:1:2::1')).not.toBe(of('2001:db8:1:3::1'));
    expect(of('2001:db8::1')).toBe(of('2001:0db8:0:0:ffff::2'));
    expect(of('::ffff:203.0.113.7')).toBe('203.0.113.7');
    expect(of('not an ip')).toBe('unknown');
    expect(of()).toBe('unknown');
  });

  it('hands out the count, so callers can act on the first hit', async () => {
    const config = getPlatformConfig();
    expect((await countHit('challenge', 'x', config)).hits).toBe(1);
    expect((await countHit('challenge', 'x', config)).hits).toBe(2);
  });
});
