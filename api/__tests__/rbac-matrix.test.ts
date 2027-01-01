import { Keypair } from '@stellar/stellar-sdk';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as accountRoute from '../account/index.js';
import * as walletRoute from '../account/wallet.js';
import * as adminProofRoute from '../admin/onboarding-proof.js';
import * as sessionRoute from '../auth/session.js';
import * as varialRoute from '../auth/varial.js';
import * as draftsRoute from '../drafts/index.js';
import { changeAccountAccess } from '../_lib/auth/access.js';
import { onboardOrLoginVarialUser } from '../_lib/auth/onboarding.js';
import { PERMISSIONS, permissionsFor, requirePermission, type Permission } from '../_lib/auth/permissions.js';
import { createUserSession } from '../_lib/auth/session.js';
import { getPlatformConfig } from '../_lib/config.js';
import { signSep53Message } from '../_lib/crypto/envelope.js';
import type { PlatformDb } from '../_lib/db/client.js';
import * as schema from '../_lib/db/schema.js';
import { ADMIN, errorCode, ORIGIN, send, signInGoogle, signUp, startPlatform, transport } from './_harness.js';

const { platformSecurityEvents, platformSessions, platformUsers, platformWallets } = schema;

// The in-memory database starts slowly on a busy machine.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

describe('Roles, suspension and the first admin', () => {
  let db: PlatformDb;
  let stop: () => Promise<void>;
  let admin: Awaited<ReturnType<typeof signUp>>;

  const reload = async (id: string) =>
    (await db.select().from(platformUsers).where(eq(platformUsers.id, id)))[0];
  const setUser = (id: string, set: Partial<typeof platformUsers.$inferInsert>) =>
    db.update(platformUsers).set(set).where(eq(platformUsers.id, id));
  const change = (actorId: string, targetId: string, to: Parameters<typeof changeAccountAccess>[2]) =>
    changeAccountAccess(actorId, targetId, to, 'req-test', getPlatformConfig());
  const eventsFor = async (auditRef: string) =>
    (await db.select().from(platformSecurityEvents).orderBy(platformSecurityEvents.seq)).filter(
      (e) => e.targetRef === auditRef || e.actorRef === auditRef,
    );
  const session = async (cookie: string) =>
    (await (await sessionRoute.GET(new Request(`${ORIGIN}/api/auth/session`, { headers: { cookie } }))).json()) as {
      authenticated: boolean;
      role?: string;
      permissions?: string[];
      user?: Record<string, unknown>;
    };

  beforeAll(async () => {
    ({ db, stop } = await startPlatform());
  });
  beforeEach(async () => {
    vi.stubEnv('ADMIN_PROOF_EMAILS', ADMIN);
    vi.stubEnv('ADMIN_PROOF_SECRET', '');
    vi.spyOn(console, 'info').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await db.delete(platformUsers);
    admin = await signUp(ADMIN);
  });
  afterAll(() => stop());

  describe('permission table', () => {
    const all = Object.keys(PERMISSIONS) as Permission[];
    const view: Permission[] = ['overview:read', 'users:read', 'proof:export', 'audit:read'];
    const act: Permission[] = [
      'users:reveal_pii',
      'users:retry_provisioning',
      'users:set_status',
      'users:set_role',
      'sponsorship:pause',
    ];
    const ask = (permission: Permission, cookie?: string) =>
      requirePermission(new Request(ORIGIN, cookie ? { headers: { cookie } } : {}), permission, getPlatformConfig());

    it('lists exactly the approved permissions', () => {
      expect([...all].sort()).toEqual([...view, ...act].sort());
      expect(permissionsFor('USER')).toEqual([]);
      expect([...permissionsFor('AUDITOR')].sort()).toEqual([...view].sort());
      expect([...permissionsFor('ADMIN')].sort()).toEqual([...all].sort());
    });

    it('answers every cell of the role and permission table', async () => {
      const user = await signUp();
      const auditor = await signUp();
      const suspended = await signUp();
      await setUser(auditor.user.id, { role: 'AUDITOR' });
      await setUser(suspended.user.id, { role: 'ADMIN', status: 'SUSPENDED' });
      for (const permission of all) {
        const status = async (cookie?: string) => {
          const res = await ask(permission, cookie);
          return res.ok ? 200 : res.response.status;
        };
        expect([permission, await status()]).toEqual([permission, 401]);
        expect([permission, await status(suspended.cookie)]).toEqual([permission, 401]);
        expect([permission, await status(user.cookie)]).toEqual([permission, 403]);
        expect([permission, await status(auditor.cookie)]).toEqual([permission, view.includes(permission) ? 200 : 403]);
        expect([permission, await status(admin.cookie)]).toEqual([permission, 200]);
      }
    });

    it('refuses a permission or a role that is not in the table', async () => {
      const unknown = await ask('users:read_keys' as Permission, admin.cookie);
      expect(unknown.ok).toBe(false);
      const inherited = await ask('toString' as Permission, admin.cookie);
      expect(inherited.ok).toBe(false);
      expect(permissionsFor('OWNER' as never)).toEqual([]);
      await expect(setUser(admin.user.id, { role: 'OWNER' as never })).rejects.toThrow();
      await expect(setUser(admin.user.id, { status: 'BANNED' as never })).rejects.toThrow();
    });
  });

  describe('session reply', () => {
    it('reports the role and permissions the server will enforce', async () => {
      expect(await session(admin.cookie)).toMatchObject({ role: 'ADMIN', permissions: permissionsFor('ADMIN') });
      const { cookie } = await signUp();
      const reply = await session(cookie);
      expect(reply).toMatchObject({ authenticated: true, role: 'USER', permissions: [] });
      expect(Object.keys(reply.user!)).not.toEqual(expect.arrayContaining(['auditRef']));
      expect(JSON.stringify(reply)).not.toContain('statusReason');
    });
  });

  describe('first admin', () => {
    it('promotes a listed, verified Google sign-in only while there is no active admin', async () => {
      expect((await reload(admin.user.id))!.role).toBe('ADMIN');
      expect((await eventsFor(admin.user.auditRef)).map((e) => e.action)).toEqual(['admin.bootstrapped']);

      vi.stubEnv('ADMIN_PROOF_EMAILS', `${ADMIN},second@example.com`);
      const second = await signInGoogle('second@example.com');
      expect(second.user.role).toBe('USER');
      // Signing in again adds nothing.
      await signInGoogle(ADMIN);
      expect(await eventsFor(admin.user.auditRef)).toHaveLength(1);
    });

    it('never promotes an unlisted, unverified or suspended account, or a wallet account', async () => {
      await db.delete(platformUsers);
      expect((await signInGoogle('nobody@example.com')).user.role).toBe('USER');
      expect((await signInGoogle(ADMIN, { emailVerified: false })).user.role).toBe('USER');
      const wallet = await onboardOrLoginVarialUser(Keypair.random().publicKey(), getPlatformConfig(), transport);
      expect(wallet.user.role).toBe('USER');
      await setUser((await signInGoogle(ADMIN, { emailVerified: false })).user.id, { status: 'SUSPENDED' });
      await expect(signInGoogle(ADMIN)).rejects.toMatchObject({ code: 'ACCOUNT_SUSPENDED' });
      const admins = await db.select().from(platformUsers).where(eq(platformUsers.role, 'ADMIN'));
      expect(admins).toEqual([]);
    });

    it('goes by the email Google verified just now, not the one saved earlier', async () => {
      await db.delete(platformUsers);
      vi.stubEnv('ADMIN_PROOF_EMAILS', '');
      await signInGoogle(ADMIN);
      vi.stubEnv('ADMIN_PROOF_EMAILS', ADMIN);
      const moved = await signInGoogle('renamed@example.com', { googleSub: `sub:${ADMIN}` });
      expect(moved.user.role).toBe('USER');
      expect((await signInGoogle(ADMIN)).user.role).toBe('ADMIN');
    });
  });

  describe('changing roles and status', () => {
    it('lets an admin change someone else and records it', async () => {
      const { user } = await signUp();
      expect(await change(admin.user.id, user.id, { role: 'AUDITOR' })).toBe('CHANGED');
      expect((await reload(user.id))!.role).toBe('AUDITOR');
      expect(await change(admin.user.id, user.id, { role: 'AUDITOR' })).toBe('UNCHANGED');
      const events = await eventsFor(user.auditRef);
      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({
        action: 'account.role_changed',
        outcome: 'ALLOWED',
        actorRef: admin.user.auditRef,
        actorRole: 'ADMIN',
        requestId: 'req-test',
        metadata: { from: 'USER', to: 'AUDITOR' },
      });
    });

    it('refuses to change your own role or status, and records the attempt', async () => {
      await change(admin.user.id, (await signUp()).user.id, { role: 'ADMIN' });
      expect(await change(admin.user.id, admin.user.id, { role: 'USER' })).toBe('SELF');
      expect(await change(admin.user.id, admin.user.id, { status: 'SUSPENDED', reason: 'x' })).toBe('SELF');
      expect(await reload(admin.user.id)).toMatchObject({ role: 'ADMIN', status: 'ACTIVE' });
      const denied = (await eventsFor(admin.user.auditRef)).filter((e) => e.outcome === 'DENIED');
      expect(denied.map((e) => e.action)).toEqual(['account.role_changed', 'account.status_changed']);
    });

    it('refuses anyone who is not an active admin at that moment', async () => {
      const user = await signUp();
      const other = await signUp();
      const auditor = await signUp();
      await setUser(auditor.user.id, { role: 'AUDITOR' });
      for (const actor of [user, auditor]) {
        expect(await change(actor.user.id, other.user.id, { role: 'ADMIN' })).toBe('NOT_ALLOWED');
      }
      await setUser(user.user.id, { role: 'ADMIN', status: 'SUSPENDED' });
      expect(await change(user.user.id, other.user.id, { role: 'ADMIN' })).toBe('NOT_ALLOWED');
      expect(await change('usr_missing', other.user.id, { role: 'ADMIN' })).toBe('NOT_ALLOWED');
      expect(await change(admin.user.id, 'usr_missing', { role: 'ADMIN' })).toBe('NOT_FOUND');
      expect((await reload(other.user.id))!.role).toBe('USER');
    });

    it('always leaves an active admin when two admins demote each other', async () => {
      const second = await signUp();
      await change(admin.user.id, second.user.id, { role: 'ADMIN' });
      const results = await Promise.all([
        change(admin.user.id, second.user.id, { role: 'USER' }),
        change(second.user.id, admin.user.id, { role: 'USER' }),
      ]);
      expect([...results].sort()).toEqual(['CHANGED', 'NOT_ALLOWED']);
    });

    it('will not erase the only active admin', async () => {
      const erase = () => accountRoute.DELETE(send('DELETE', '/api/account', { confirmation: 'DELETE' }, { cookie: admin.cookie }));
      const refused = await erase();
      expect(refused.status).toBe(409);
      expect(await errorCode(refused)).toBe('LAST_ADMIN');
      const [kept] = await db.select().from(platformWallets).where(eq(platformWallets.userId, admin.user.id));
      expect(kept!.encryptedSeedBlob).not.toBeNull();

      const second = await signUp();
      await change(admin.user.id, second.user.id, { role: 'ADMIN' });
      expect((await erase()).status).toBe(200);
      expect(await reload(admin.user.id)).toBeUndefined();
    });
  });

  describe('suspension', () => {
    it('locks an account out at once, on every route, and can be undone', async () => {
      const { user, cookie } = await signUp();
      expect(await change(admin.user.id, user.id, { status: 'SUSPENDED', reason: 'Spam' })).toBe('CHANGED');
      const row = await reload(user.id);
      expect(row).toMatchObject({ status: 'SUSPENDED', statusReason: 'Spam' });
      expect(row!.statusChangedAt).toBeInstanceOf(Date);
      const sessions = await db.select().from(platformSessions).where(eq(platformSessions.userId, user.id));
      expect(sessions.every((s) => s.revokedAt !== null)).toBe(true);

      const calls: Array<[string, Promise<Response>]> = [
        ['account GET', accountRoute.GET(new Request(`${ORIGIN}/api/account`, { headers: { cookie } }))],
        ['account export', accountRoute.GET(new Request(`${ORIGIN}/api/account?export=1`, { headers: { cookie } }))],
        ['account PATCH', accountRoute.PATCH(send('PATCH', '/api/account', { displayName: 'x' }, { cookie }))],
        ['account DELETE', accountRoute.DELETE(send('DELETE', '/api/account', { confirmation: 'DELETE' }, { cookie }))],
        [
          'key export',
          walletRoute.POST(
            send('POST', '/api/account/wallet', { action: 'export_secret', acknowledgeCustodyRisk: true }, { cookie }),
          ),
        ],
        ['drafts GET', draftsRoute.GET(new Request(`${ORIGIN}/api/drafts`, { headers: { cookie } }))],
        ['drafts POST', draftsRoute.POST(send('POST', '/api/drafts', {}, { cookie }))],
        ['drafts PATCH', draftsRoute.PATCH(send('PATCH', '/api/drafts', {}, { cookie }))],
        ['drafts DELETE', draftsRoute.DELETE(send('DELETE', '/api/drafts?id=drf_x', undefined, { cookie }))],
        ['proof', adminProofRoute.GET(new Request(`${ORIGIN}/api/admin/onboarding-proof`, { headers: { cookie } }))],
      ];
      for (const [name, call] of calls) expect([name, (await call).status]).toEqual([name, 401]);
      expect((await session(cookie)).authenticated).toBe(false);

      // The reason may name someone, so it stays on the account and out of the log.
      expect(JSON.stringify(await eventsFor(user.auditRef))).not.toContain('Spam');

      expect(await change(admin.user.id, user.id, { status: 'ACTIVE' })).toBe('CHANGED');
      expect((await reload(user.id))!.statusReason).toBeNull();
      expect((await session(cookie)).authenticated).toBe(false);
      await expect(signInGoogle(user.email!)).resolves.toBeTruthy();
    });

    it('refuses a session that exists although the account is suspended', async () => {
      const { user } = await signUp();
      await setUser(user.id, { status: 'SUSPENDED' });
      const { cookieHeader } = await createUserSession(user.id, new Request(ORIGIN), getPlatformConfig());
      expect((await session(cookieHeader.split(';')[0]!)).authenticated).toBe(false);
    });

    it('refuses a fresh wallet sign-in with a clear answer, no cookie and a log entry', async () => {
      const kp = Keypair.random();
      const { user } = await onboardOrLoginVarialUser(kp.publicKey(), getPlatformConfig(), transport);
      await setUser(user.id, { status: 'SUSPENDED' });
      const challenge = (await (
        await varialRoute.POST(send('POST', '/api/auth/varial', { action: 'challenge', address: kp.publicKey() }))
      ).json()) as { challengeId: string; message: string };
      const res = await varialRoute.POST(
        send('POST', '/api/auth/varial', {
          action: 'verify',
          address: kp.publicKey(),
          challengeId: challenge.challengeId,
          signedMessage: signSep53Message(challenge.message, kp),
        }),
      );
      expect(res.status).toBe(403);
      expect(res.headers.get('set-cookie')).toBeNull();
      expect(await errorCode(res)).toBe('ACCOUNT_SUSPENDED');
      expect(await eventsFor(user.auditRef)).toMatchObject([{ action: 'sign_in.refused', outcome: 'DENIED' }]);
    });
  });

  describe('onboarding proof', () => {
    const proof = (query: string, headers: Record<string, string>) =>
      adminProofRoute.GET(new Request(`${ORIGIN}/api/admin/onboarding-proof${query}`, { headers }));

    it('gives auditors the masked export and keeps emails for admins', async () => {
      const auditor = await signUp();
      await setUser(auditor.user.id, { role: 'AUDITOR' });
      const masked = await proof('', { cookie: auditor.cookie });
      expect(masked.status).toBe(200);
      expect(await masked.text()).not.toContain(ADMIN);
      expect((await proof('?includeEmail=1', { cookie: auditor.cookie })).status).toBe(403);
      expect(await (await proof('?includeEmail=1', { cookie: admin.cookie })).text()).toContain(ADMIN);
    });

    it('follows the saved role, not the email list', async () => {
      const listedOnly = await signUp('listed@example.com');
      vi.stubEnv('ADMIN_PROOF_EMAILS', 'listed@example.com');
      expect((await proof('', { cookie: listedOnly.cookie })).status).toBe(403);
      expect((await proof('', { cookie: admin.cookie })).status).toBe(200);
    });
  });
});
