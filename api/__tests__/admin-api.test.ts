import { Keypair } from '@stellar/stellar-sdk';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as adminRoute from '../admin/[resource].js';
import * as healthRoute from '../health.js';
import { verifySecurityLog } from '../_lib/audit.js';
import { onboardOrLoginVarialUser, provisionSponsoredAccountForWallet } from '../_lib/auth/onboarding.js';
import { getPlatformConfig } from '../_lib/config.js';
import type { PlatformDb } from '../_lib/db/client.js';
import * as schema from '../_lib/db/schema.js';
import { liveHorizonSponsorTransport, type SponsorTransport } from '../_lib/stellar/sponsor.js';
import { ADMIN, errorCode, ORIGIN, send, signUp, startPlatform, transport } from './_harness.js';

const { platformSecurityEvents, platformSessions, platformSystemConfig, platformUsers, platformWallets } = schema;

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

type Person = Awaited<ReturnType<typeof signUp>>;
interface Item {
  id: string;
  email: string | null;
  role: string;
  status: string;
  isYou: boolean;
  statusReason?: string | null;
  wallet: { publicKey: string; provisioningStatus: string; canRetry: boolean } | null;
}

describe('Admin API', () => {
  let db: PlatformDb;
  let stop: () => Promise<void>;
  let admin: Person;
  let auditor: Person;
  let user: Person;

  const get = (path: string, cookie?: string) =>
    adminRoute.GET(new Request(`${ORIGIN}/api/admin/${path}`, cookie ? { headers: { cookie } } : {}));
  const post = (path: string, body: unknown, cookie?: string) =>
    adminRoute.POST(send('POST', `/api/admin/${path}`, body, cookie ? { cookie } : {}));
  const json = async <T>(res: Response | Promise<Response>) => (await (await res).json()) as T;
  const list = (query = '', cookie = admin.cookie) =>
    json<{ accounts: Item[]; nextCursor: string | null }>(get(`users${query}`, cookie));
  const setUser = (id: string, set: Partial<typeof platformUsers.$inferInsert>) =>
    db.update(platformUsers).set(set).where(eq(platformUsers.id, id));
  const setWallet = (id: string, set: Partial<typeof platformWallets.$inferInsert>) =>
    db.update(platformWallets).set(set).where(eq(platformWallets.id, id));
  const events = async () => db.select().from(platformSecurityEvents).orderBy(platformSecurityEvents.seq);
  const lastEvent = async () => (await events()).at(-1)!;
  const staleSignIn = () => db.update(platformSessions).set({ stepUpAt: new Date(Date.now() - 11 * 60_000) });

  beforeAll(async () => {
    ({ db, stop } = await startPlatform());
    vi.stubEnv('STELLAR_HORIZON_URL', 'http://127.0.0.1:1');
  });
  beforeEach(async () => {
    vi.restoreAllMocks();
    vi.spyOn(console, 'info').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubEnv('RATE_LIMIT_MODE', 'record');
    await db.delete(platformUsers);
    await db.delete(platformSystemConfig);
    admin = await signUp(ADMIN);
    auditor = await signUp('auditor@example.com');
    user = await signUp('person@example.com');
    await setUser(auditor.user.id, { role: 'AUDITOR' });
  });
  afterAll(() => stop());

  describe('access', () => {
    const reads = ['overview', 'users', 'audit', 'onboarding-proof'];
    const actions = (): Array<[string, unknown]> => [
      ['users', { action: 'reveal', userId: user.user.id }],
      ['users', { action: 'retry', userId: user.user.id }],
      ['users', { action: 'set_status', userId: user.user.id, status: 'SUSPENDED', reason: 'Test' }],
      ['users', { action: 'set_role', userId: user.user.id, role: 'ADMIN' }],
      ['sponsorship', { action: 'pause' }],
      ['sponsorship', { action: 'resume' }],
    ];

    it('gives reads to auditors and admins only', async () => {
      for (const path of reads) {
        const statuses = [];
        for (const cookie of [undefined, user.cookie, auditor.cookie, admin.cookie]) {
          statuses.push((await get(path, cookie)).status);
        }
        expect([path, statuses]).toEqual([path, [401, 403, 200, 200]]);
      }
    });

    it('gives actions to admins only, and a refused one changes nothing', async () => {
      const before = (await events()).length;
      for (const [path, body] of actions()) {
        const statuses = [];
        for (const cookie of [undefined, user.cookie, auditor.cookie]) {
          statuses.push((await post(path, body, cookie)).status);
        }
        expect([path, body, statuses]).toEqual([path, body, [401, 403, 403]]);
      }
      expect(await events()).toHaveLength(before);
      const [same] = await db.select().from(platformUsers).where(eq(platformUsers.id, user.user.id));
      expect(same).toMatchObject({ role: 'USER', status: 'ACTIVE' });
    });

    it('answers a refused caller the same way whether or not the account exists', async () => {
      const real = await post('users', { action: 'reveal', userId: user.user.id }, auditor.cookie);
      const missing = await post('users', { action: 'reveal', userId: 'usr_missing' }, auditor.cookie);
      expect([missing.status, await missing.text()]).toEqual([real.status, await real.text()]);
    });

    it('needs a recent sign-in for every action except a retry, and the role is checked first', async () => {
      await staleSignIn();
      for (const [path, body] of actions().filter(([, b]) => (b as { action: string }).action !== 'retry')) {
        const res = await post(path, body, admin.cookie);
        expect([body, res.status, await errorCode(res)]).toEqual([body, 403, 'FRESH_SIGN_IN_REQUIRED']);
        expect(await errorCode(await post(path, body, auditor.cookie))).toBe('FORBIDDEN');
      }
    });

    it('refuses requests from other sites, unknown pages and wrong methods', async () => {
      const foreign = send('POST', '/api/admin/sponsorship', { action: 'pause' }, {
        cookie: admin.cookie,
        'sec-fetch-site': 'cross-site',
      });
      expect((await adminRoute.POST(foreign)).status).toBe(403);
      for (const path of ['nope', 'toString', '__proto__', '']) {
        expect([path, (await get(path, admin.cookie)).status]).toEqual([path, 404]);
        expect([path, (await post(path, {}, admin.cookie)).status]).toEqual([path, 404]);
      }
      expect((await get('sponsorship', admin.cookie)).status).toBe(405);
      expect((await post('audit', {}, admin.cookie)).status).toBe(405);
    });

    it('refuses bodies that are not exactly one known action', async () => {
      const id = user.user.id;
      for (const body of [
        null,
        {},
        { action: 'delete', userId: id },
        { action: 'set_role', userId: id, role: 'OWNER' },
        { action: 'set_role', userId: id, role: 'ADMIN', status: 'ACTIVE' },
        { action: 'set_status', userId: id, status: 'SUSPENDED' },
        { action: 'set_status', userId: id, status: 'SUSPENDED', reason: '   ' },
        { action: 'set_status', userId: id, status: 'SUSPENDED', reason: 'x'.repeat(201) },
        { action: 'reveal', userId: { $ne: '' } },
      ]) {
        expect([body, (await post('users', body, admin.cookie)).status]).toEqual([body, 400]);
      }
    });

    it('limits how many changes one admin can make', async () => {
      vi.stubEnv('RATE_LIMIT_MODE', '');
      vi.stubEnv('RATE_LIMITS', 'admin_change=2/600,reveal_email=1/3600');
      const role = (r: string) => post('users', { action: 'set_role', userId: user.user.id, role: r }, admin.cookie);
      const reveal = () => post('users', { action: 'reveal', userId: user.user.id }, admin.cookie);
      expect([(await role('AUDITOR')).status, (await role('USER')).status]).toEqual([200, 200]);
      const refused = await post('sponsorship', { action: 'pause' }, admin.cookie);
      expect(refused.status).toBe(429);
      expect(Number(refused.headers.get('retry-after'))).toBeGreaterThan(0);
      expect([(await reveal()).status, (await reveal()).status]).toEqual([200, 429]);
      vi.stubEnv('RATE_LIMITS', '');
    });
  });

  describe('accounts', () => {
    it('masks emails and never sends private fields', async () => {
      const text = await (await get('users', admin.cookie)).text();
      expect(text).toContain('p•••@example.com');
      for (const secret of ['person@example.com', 'encryptedSeedBlob', 'signupEnvelope', 'googleSub', 'auditRef', 'Salt', 'Test Builder']) {
        expect(text).not.toContain(secret);
      }
      const { accounts } = await list();
      expect(accounts.filter((a) => a.isYou).map((a) => a.id)).toEqual([admin.user.id]);
    });

    it('shows the reason for a suspension to admins, not auditors', async () => {
      await setUser(user.user.id, { status: 'SUSPENDED', statusReason: 'Names someone' });
      expect((await list('?status=SUSPENDED')).accounts).toMatchObject([{ statusReason: 'Names someone' }]);
      expect(await (await get('users', auditor.cookie)).text()).not.toContain('Names someone');
    });

    it('finds an account by its full email, address or ID, and by nothing shorter', async () => {
      const search = (q: string, cookie = admin.cookie) =>
        json<{ accounts: Item[] }>(post('users', { action: 'search', q }, cookie));
      const ids = async (q: string) => (await search(q)).accounts.map((a) => a.id);
      expect(await ids(' Person@Example.com ')).toEqual([user.user.id]);
      expect(await ids(user.wallet.publicKey)).toEqual([user.user.id]);
      expect(await ids(user.user.id)).toEqual([user.user.id]);
      expect((await search(user.user.id, auditor.cookie)).accounts).toMatchObject([{ email: 'p•••@example.com' }]);
      expect(await ids('nobody@example.com')).toEqual([]);
      expect(await ids('%@example.com')).toEqual([]);
      for (const q of ['person', 'example.com', '%', user.wallet.publicKey.slice(0, 20)]) {
        expect([q, (await post('users', { action: 'search', q }, admin.cookie)).status]).toEqual([q, 400]);
      }
    });

    it('filters by role, status and set-up that needs attention', async () => {
      await setWallet(user.wallet.id, { provisioningStatus: 'FAILED_RETRYABLE', signupTxHash: null });
      expect((await list('?role=AUDITOR')).accounts.map((a) => a.id)).toEqual([auditor.user.id]);
      expect((await list('?status=SUSPENDED')).accounts).toEqual([]);
      const failed = (await list('?setup=needs_attention')).accounts;
      expect(failed).toMatchObject([{ id: user.user.id, wallet: { provisioningStatus: 'FAILED_RETRYABLE', canRetry: true } }]);
      for (const query of ['?role=OWNER', '?status=x', '?setup=x', '?cursor=abc', `?cursor=${btoa('["x","y"]')}`]) {
        expect([query, (await get(`users${query}`, admin.cookie)).status]).toEqual([query, 400]);
      }
    });

    it('pages through every account once, also when many were created in the same millisecond', async () => {
      const base = { displayName: 'x', signupCommitmentSalt: 'x' };
      await db.insert(platformUsers).values(
        Array.from({ length: 60 }, (_, i) => ({ ...base, id: `usr_page_${i}`, email: `page${i}@example.com` })),
      );
      const seen: string[] = [];
      let cursor: string | null = '';
      for (let page = 0; cursor !== null && page < 10; page++) {
        const reply: { accounts: Item[]; nextCursor: string | null } = await list(cursor ? `?cursor=${cursor}` : '');
        expect(reply.accounts.length).toBeLessThanOrEqual(25);
        seen.push(...reply.accounts.map((a) => a.id));
        cursor = reply.nextCursor;
      }
      expect(seen).toHaveLength(63);
      expect(new Set(seen).size).toBe(63);
    });
  });

  describe('actions', () => {
    it('reveals one email and records who looked at whom, without the email', async () => {
      const res = await post('users', { action: 'reveal', userId: user.user.id }, admin.cookie);
      expect(await res.json()).toMatchObject({ ok: true, email: 'person@example.com' });
      expect(res.headers.get('cache-control')).toContain('no-store');
      const event = await lastEvent();
      expect(event).toMatchObject({
        action: 'account.email_revealed',
        actorRef: admin.user.auditRef,
        targetRef: user.user.auditRef,
      });
      expect(JSON.stringify(event)).not.toContain('person');
      expect((await post('users', { action: 'reveal', userId: 'usr_missing' }, admin.cookie)).status).toBe(404);
    });

    it('changes a role or status once, however often it is asked', async () => {
      const suspend = { action: 'set_status', userId: user.user.id, status: 'SUSPENDED', reason: 'Spam' };
      const before = (await events()).length;
      expect(await json(post('users', suspend, admin.cookie))).toEqual({ ok: true, changed: true });
      expect(await json(post('users', suspend, admin.cookie))).toEqual({ ok: true, changed: false });
      expect((await events()).length).toBe(before + 1);
      expect((await get('users', user.cookie)).status).toBe(401);
      await post('users', { action: 'set_status', userId: user.user.id, status: 'ACTIVE' }, admin.cookie);
      expect(await json(post('users', { action: 'set_role', userId: user.user.id, role: 'AUDITOR' }, admin.cookie))).toEqual({
        ok: true,
        changed: true,
      });
    });

    it('refuses to change yourself or an account that is not there', async () => {
      const self = await post('users', { action: 'set_role', userId: admin.user.id, role: 'USER' }, admin.cookie);
      expect([self.status, await errorCode(self)]).toEqual([409, 'CANNOT_CHANGE_SELF']);
      const gone = await post('users', { action: 'set_role', userId: 'usr_missing', role: 'USER' }, admin.cookie);
      expect([gone.status, await errorCode(gone)]).toEqual([404, 'ACCOUNT_NOT_FOUND']);
    });

    it('retries a failed set-up, and refuses one that is finished or suspended', async () => {
      const submit = vi
        .spyOn(liveHorizonSponsorTransport, 'submitSponsoredCreateAccount')
        .mockImplementation(transport.submitSponsoredCreateAccount);
      vi.spyOn(liveHorizonSponsorTransport as Required<SponsorTransport>, 'findExistingRegistration').mockResolvedValue(null);
      const retry = () => post('users', { action: 'retry', userId: user.user.id }, admin.cookie);
      expect((await retry()).status).toBe(409);

      await setWallet(user.wallet.id, { provisioningStatus: 'FAILED_RETRYABLE', signupTxHash: null });
      await setUser(user.user.id, { status: 'SUSPENDED' });
      expect((await retry()).status).toBe(409);
      expect(submit).not.toHaveBeenCalled();

      await setUser(user.user.id, { status: 'ACTIVE' });
      expect(await json(retry())).toMatchObject({ ok: true, wallet: { provisioningStatus: 'CONFIRMED', canRetry: false } });
      expect(submit).toHaveBeenCalledTimes(1);
      expect(await lastEvent()).toMatchObject({ action: 'account.setup_retried', targetRef: user.user.auditRef });
    });
  });

  describe('pausing sponsorship', () => {
    const pause = () => json(post('sponsorship', { action: 'pause' }, admin.cookie));
    const resume = () => json(post('sponsorship', { action: 'resume' }, admin.cookie));

    it('stops new Stellar accounts, keeps sign-in working, and can be undone', async () => {
      const before = (await events()).length;
      expect(await resume()).toEqual({ ok: true, changed: false });
      expect(await pause()).toEqual({ ok: true, changed: true });
      expect(await pause()).toEqual({ ok: true, changed: false });

      const late = await signUp('late@example.com');
      expect(late.wallet).toMatchObject({ provisioningStatus: 'FAILED_RETRYABLE', signupTxHash: null });
      expect(late.wallet.provisioningError).toMatch(/paused/);
      const self = await onboardOrLoginVarialUser(Keypair.random().publicKey(), getPlatformConfig(), transport);
      expect(self.primaryWallet.provisioningStatus).toBe('FAILED_RETRYABLE');
      const health = await json<{ sponsorStatus: string }>(
        healthRoute.GET(new Request(`${ORIGIN}/api/health?check=sponsor`)),
      );
      expect(health.sponsorStatus).toBe('paused');

      expect(await resume()).toEqual({ ok: true, changed: true });
      const again = await provisionSponsoredAccountForWallet(late.wallet, getPlatformConfig(), transport);
      expect(again.provisioningStatus).toBe('CONFIRMED');
      expect((await events()).slice(before).map((e) => e.action)).toEqual(['sponsorship.paused', 'sponsorship.resumed']);
      expect((await verifySecurityLog(getPlatformConfig())).intact).toBe(true);
    });

    it('records one change when two admins press it together', async () => {
      const before = (await events()).length;
      const replies = (await Promise.all([pause(), pause()])) as Array<{ changed: boolean }>;
      expect(replies.map((r) => r.changed).sort()).toEqual([false, true]);
      expect((await events()).length).toBe(before + 1);
    });
  });

  describe('overview', () => {
    it('adds up accounts, sign-ups and settings without revealing any key', async () => {
      await setWallet(user.wallet.id, { provisioningStatus: 'FAILED_RETRYABLE', signupTxHash: null });
      await setUser(auditor.user.id, { status: 'SUSPENDED' });
      const text = await (await get('overview', admin.cookie)).text();
      expect(JSON.parse(text)).toMatchObject({
        ok: true,
        network: 'testnet',
        accounts: { total: 3, confirmed: 2, needsAttention: 1, suspended: 1, admins: 1 },
        sponsorship: { paused: false, last24h: { max: 200, walletMax: 100 } },
        setup: { walletKey: 'dedicated', sessionSecret: 'dedicated', sponsorKey: 'dedicated' },
      });
      for (const name of ['SESSION_SECRET', 'WALLET_ENCRYPTION_KEY', 'STELLAR_SPONSOR_SECRET']) {
        expect(text).not.toContain(process.env[name]);
      }
    });

    it('still answers, with the last known balance, when Stellar cannot be reached', async () => {
      const { treasury } = await json<{ treasury: unknown }>(get('overview', admin.cookie));
      expect(treasury).toBeNull();
      const saved = { state: 'low', spendableXlm: '41.5', checkedAt: '2026-01-01T00:00:00.000Z' };
      await db.insert(platformSystemConfig).values({ key: 'sponsor_status_testnet', valueJson: saved });
      expect(await json(get('overview', admin.cookie))).toMatchObject({ treasury: { ...saved, floorXlm: 25 } });
    });
  });

  describe('security log', () => {
    it('lists the newest first, names people by masked email, and says if it is intact', async () => {
      await post('users', { action: 'set_role', userId: user.user.id, role: 'AUDITOR' }, admin.cookie);
      const page = await json<{ events: unknown[]; log: unknown }>(get('audit?action=account.role_changed', auditor.cookie));
      expect(page.events[0]).toMatchObject({
        action: 'account.role_changed',
        outcome: 'ALLOWED',
        actor: { label: 'a•••@example.com', role: 'ADMIN' },
        target: { label: 'p•••@example.com' },
        metadata: { from: 'USER', to: 'AUDITOR' },
      });
      expect(page.log).toMatchObject({ intact: true });

      // After an erasure the record stays, and nothing leads back to the person.
      await db.delete(platformUsers).where(eq(platformUsers.id, user.user.id));
      const after = await json<{ events: unknown[] }>(get('audit?action=account.role_changed', auditor.cookie));
      expect(after.events[0]).toMatchObject({ target: { label: null } });
    });

    it('pages without repeating or skipping', async () => {
      for (let i = 0; i < 30; i++) {
        await post('sponsorship', { action: i % 2 ? 'resume' : 'pause' }, admin.cookie);
      }
      const seqs: number[] = [];
      let cursor: string | null = '';
      while (cursor !== null) {
        const page: { events: Array<{ seq: number }>; nextCursor: string | null } = await json(
          get(`audit?limit=7${cursor ? `&cursor=${cursor}` : ''}`, admin.cookie),
        );
        seqs.push(...page.events.map((e) => e.seq));
        cursor = page.nextCursor;
      }
      expect(seqs).toEqual((await events()).map((e) => e.seq).reverse());
      for (const query of ['?cursor=-1', '?cursor=x', '?limit=0', '?limit=1000', '?action=%27']) {
        expect([query, (await get(`audit${query}`, admin.cookie)).status]).toEqual([query, 400]);
      }
    });
  });
});
