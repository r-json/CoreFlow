import { asc, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as accountRoute from '../account/index.js';
import * as walletRoute from '../account/wallet.js';
import * as adminProofRoute from '../admin/onboarding-proof.js';
import { recordSecurityEvent, requestIdOf, verifySecurityLog } from '../_lib/audit.js';
import { getPlatformConfig } from '../_lib/config.js';
import type { PlatformDb } from '../_lib/db/client.js';
import { platformSecurityEvents, platformSessions, platformUsers, platformWallets } from '../_lib/db/schema.js';
import { ADMIN, ORIGIN, send, signUp, startPlatform } from './_harness.js';

// The in-memory database starts slowly on a busy machine.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

describe('Security log', () => {
  let db: PlatformDb;
  let stop: () => Promise<void>;
  let admin: Awaited<ReturnType<typeof signUp>>;

  const events = () => db.select().from(platformSecurityEvents).orderBy(asc(platformSecurityEvents.seq));
  const exec = (text: string) => db.execute(sql.raw(text));
  const exportKey = (cookie: string) =>
    walletRoute.POST(
      send('POST', '/api/account/wallet', { action: 'export_secret', acknowledgeCustodyRisk: true }, { cookie }),
    );
  const signInAgain = (userId: string) =>
    db.update(platformSessions).set({ stepUpAt: new Date() }).where(eq(platformSessions.userId, userId));
  const erase = (cookie: string) =>
    accountRoute.DELETE(send('DELETE', '/api/account', { confirmation: 'DELETE' }, { cookie }));
  const note = (recordCount: number) =>
    recordSecurityEvent(
      {
        action: 'proof.exported',
        outcome: 'ALLOWED',
        requestId: 'req-test',
        metadata: { format: 'json', includeEmail: false, recordCount, access: 'secret' },
      },
      getPlatformConfig(),
    );
  /** What only someone with full control of the database could do. */
  const tamper = async (text: string) => {
    await exec('ALTER TABLE platform_security_events DISABLE TRIGGER USER');
    await exec(text);
    await exec('ALTER TABLE platform_security_events ENABLE TRIGGER USER');
  };

  beforeAll(async () => {
    ({ db, stop } = await startPlatform());
  });
  beforeEach(async () => {
    vi.spyOn(console, 'info').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await tamper('TRUNCATE platform_security_events');
    await db.delete(platformUsers);
    admin = await signUp(ADMIN);
  });
  afterAll(() => stop());

  it('keeps the history after the account is erased, with no way back to the person', async () => {
    const { user, wallet, cookie } = await signUp('leaving@private-domain.example');
    expect((await exportKey(cookie)).status).toBe(200);
    await signInAgain(user.id);
    expect((await erase(cookie)).status).toBe(200);

    const mine = (await events()).filter((e) => e.actorRef === user.auditRef);
    expect(mine.map((e) => [e.action, e.outcome])).toEqual([
      ['wallet.key_exported', 'ALLOWED'],
      ['account.erased', 'ALLOWED'],
    ]);
    const log = JSON.stringify(await events());
    for (const detail of [user.id, user.email!, 'private-domain', user.displayName, wallet.publicKey]) {
      expect(log).not.toContain(detail);
    }
    expect(await db.select().from(platformUsers).where(eq(platformUsers.auditRef, user.auditRef))).toEqual([]);
    expect(await db.select().from(platformWallets).where(eq(platformWallets.userId, user.id))).toEqual([]);
  });

  it('records proof exports, including who asked and whether emails were included', async () => {
    vi.stubEnv('ADMIN_PROOF_SECRET', 'proof-secret-value');
    const proof = (query: string, headers: Record<string, string>) =>
      adminProofRoute.GET(new Request(`${ORIGIN}/api/admin/onboarding-proof${query}`, { headers }));
    await proof('?includeEmail=1&format=csv', { cookie: admin.cookie });
    await proof('', { authorization: 'Bearer proof-secret-value' });
    await proof('', {});
    vi.stubEnv('ADMIN_PROOF_SECRET', '');
    const exports = (await events()).filter((e) => e.action === 'proof.exported');
    expect(exports).toMatchObject([
      {
        actorRef: admin.user.auditRef,
        actorRole: 'ADMIN',
        metadata: { format: 'csv', includeEmail: true, recordCount: 1, access: 'session' },
      },
      { actorRef: null, actorRole: null, metadata: { format: 'json', includeEmail: false, access: 'secret' } },
    ]);
  });

  it('refuses changes and deletions, even from the server itself', async () => {
    await note(1);
    await expect(exec(`UPDATE platform_security_events SET outcome = 'DENIED'`)).rejects.toThrow();
    await expect(exec('DELETE FROM platform_security_events')).rejects.toThrow();
    await expect(exec('TRUNCATE platform_security_events')).rejects.toThrow();
    expect(await verifySecurityLog(getPlatformConfig())).toMatchObject({ intact: true });
  });

  it('numbers and links every record itself, whatever the writer sends', async () => {
    await note(1);
    await exec(`INSERT INTO platform_security_events (seq, occurred_at, action, outcome, request_id, prev_hash, hash)
      VALUES (999, '2001-01-01', 'proof.exported', 'ALLOWED', 'r', 'fake', 'fake')`);
    const rows = await events();
    expect(rows.map((r) => r.seq)).toEqual(rows.map((_, i) => i + 1));
    rows.forEach((r, i) => expect(r.prevHash).toBe(i === 0 ? '0'.repeat(64) : rows[i - 1]!.hash));
    expect(rows.at(-1)!.occurredAt.getFullYear()).toBeGreaterThan(2001);
    expect(await verifySecurityLog(getPlatformConfig())).toEqual({
      intact: true,
      count: rows.length,
      lastHash: rows.at(-1)!.hash,
    });
  });

  it.each([
    ['an edited record', `UPDATE platform_security_events SET metadata = '{"recordCount":7}' WHERE seq = 3`, 3],
    ['a changed person', `UPDATE platform_security_events SET actor_ref = gen_random_uuid() WHERE seq = 3`, 3],
    ['a changed time', `UPDATE platform_security_events SET occurred_at = occurred_at - interval '1 day' WHERE seq = 3`, 3],
    ['a removed record', 'DELETE FROM platform_security_events WHERE seq = 3', 4],
    ['a removed first record', 'DELETE FROM platform_security_events WHERE seq = 1', 2],
  ])('detects %s', async (_name, text, brokenAt) => {
    for (let i = 0; i < 4; i++) await note(i);
    await tamper(text);
    expect(await verifySecurityLog(getPlatformConfig())).toMatchObject({ intact: false, brokenAt });
  });

  it('stores only the details allowed for each action', async () => {
    await expect(
      recordSecurityEvent(
        {
          action: 'wallet.key_exported',
          outcome: 'ALLOWED',
          requestId: 'r',
          metadata: { network: 'testnet', email: 'a@b.example' } as never,
        },
        getPlatformConfig(),
      ),
    ).rejects.toThrow(/email/);
    expect((await events()).filter((e) => e.action === 'wallet.key_exported')).toEqual([]);
  });

  it('stops sensitive actions when the log cannot be written', async () => {
    const { user, cookie } = await signUp();
    await exec('ALTER TABLE platform_security_events RENAME TO platform_security_events_away');
    try {
      const exported = await exportKey(cookie);
      expect(exported.status).toBe(500);
      expect(await exported.text()).not.toMatch(/S[A-Z2-7]{55}/);
      await signInAgain(user.id);
      expect((await erase(cookie)).status).toBe(500);
      const proof = await adminProofRoute.GET(
        new Request(`${ORIGIN}/api/admin/onboarding-proof?includeEmail=1`, { headers: { cookie: admin.cookie } }),
      );
      expect(proof.status).toBe(500);
      expect(await proof.text()).not.toContain(user.email!);
    } finally {
      await exec('ALTER TABLE platform_security_events_away RENAME TO platform_security_events');
    }
    const [wallet] = await db.select().from(platformWallets).where(eq(platformWallets.userId, user.id));
    expect(wallet!.encryptedSeedBlob).not.toBeNull();
  });

  it('uses the host request ID when it looks like one, and a random one otherwise', () => {
    const id = (value?: string) => requestIdOf(new Request(ORIGIN, value ? { headers: { 'x-vercel-id': value } } : {}));
    expect(id('sin1::iad1::abcde-1700000000000-0123456789ab')).toBe('sin1::iad1::abcde-1700000000000-0123456789ab');
    expect(id('someone@example.com wrote this')).toMatch(/^[0-9a-f-]{36}$/);
    expect(id('x'.repeat(200))).toMatch(/^[0-9a-f-]{36}$/);
    expect(id()).toMatch(/^[0-9a-f-]{36}$/);
  });
});
