import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ensurePlatformSchema, setTestDbOverride, type PlatformDb } from '../_lib/db/client.js';
import { migrationChecksum, PLATFORM_MIGRATIONS } from '../_lib/db/migrate-sql.js';
import * as schema from '../_lib/db/schema.js';

// The in-memory database starts slowly on a busy machine.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

describe('Versioned database changes', () => {
  let pglite: PGlite;
  /** A cold server start against the same database. */
  const start = () => {
    setTestDbOverride(drizzlePglite(pglite, { schema }) as unknown as PlatformDb);
    return ensurePlatformSchema('postgresql://pglite@localhost/x');
  };
  const applied = async () =>
    (await pglite.query<{ id: number; checksum: string; applied_at: Date }>(
      'SELECT * FROM platform_schema_migrations ORDER BY id',
    )).rows;

  beforeAll(() => {
    pglite = new PGlite();
  });
  beforeEach(async () => {
    await pglite.exec('DROP SCHEMA public CASCADE; CREATE SCHEMA public');
  });
  afterAll(async () => {
    setTestDbOverride(null);
    await pglite.close();
  });

  it('applies each change once, in order, and records it', async () => {
    await start();
    const first = await applied();
    expect(first.map((m) => [m.id, m.checksum])).toEqual(PLATFORM_MIGRATIONS.map((m) => [m.id, migrationChecksum(m)]));
    expect(first.map((m) => m.id)).toEqual(first.map((_, i) => i + 1));
    await start();
    expect(await applied()).toEqual(first);
  });

  it('upgrades a live database from before this release without losing anything', async () => {
    for (const statement of PLATFORM_MIGRATIONS[0]!.statements) await pglite.exec(statement);
    await pglite.exec(`
      INSERT INTO platform_users (id, email, email_verified, display_name, signup_commitment_salt)
        VALUES ('usr_old1', 'old1@example.com', true, 'Old One', 'salt1'), ('usr_old2', 'old2@example.com', true, 'Old Two', 'salt2');
      INSERT INTO platform_wallets (id, user_id, public_key, public_key_hash, encrypted_seed_blob)
        VALUES ('wal_old', 'usr_old1', 'GOLD', 'hash', '{"v":1}');
      INSERT INTO platform_audit_events (id, user_id, action) VALUES ('aud_old', 'usr_old1', 'SIGNUP_GOOGLE');`);
    const before = (await pglite.query('SELECT * FROM platform_wallets')).rows;

    const db = await start();
    const users = await db.select().from(schema.platformUsers).orderBy(schema.platformUsers.id);
    expect(users).toMatchObject([
      { id: 'usr_old1', email: 'old1@example.com', role: 'USER', status: 'ACTIVE', signupCommitmentSalt: 'salt1' },
      { id: 'usr_old2', email: 'old2@example.com', role: 'USER', status: 'ACTIVE', signupCommitmentSalt: 'salt2' },
    ]);
    expect(users[0]!.auditRef).not.toBe(users[1]!.auditRef);
    expect((await pglite.query('SELECT * FROM platform_wallets')).rows).toMatchObject(before);
    expect((await pglite.query('SELECT * FROM platform_audit_events')).rows).toHaveLength(1);
  });

  it('still accepts the previous release, so a rollback works', async () => {
    await start();
    // The previous release runs its own statements at start and knows nothing of the new columns.
    for (const statement of PLATFORM_MIGRATIONS[0]!.statements) await pglite.exec(statement);
    await pglite.exec(`INSERT INTO platform_users (id, display_name, signup_commitment_salt) VALUES ('usr_rb', 'x', 's')`);
    await pglite.exec(`DELETE FROM platform_users WHERE id = 'usr_rb'`);
  });

  it('applies nothing from a change that fails halfway', async () => {
    await pglite.exec('CREATE VIEW platform_security_events AS SELECT 1 AS seq');
    await expect(start().then(() => 'started')).rejects.toThrow();
    expect((await applied()).map((m) => m.id)).toEqual([1]);
    const { rows } = await pglite.query(
      `SELECT 1 FROM information_schema.columns WHERE table_name = 'platform_users' AND column_name = 'role'`,
    );
    expect(rows).toEqual([]);
  });

  it('refuses to start if a change that already ran was edited afterwards', async () => {
    await start();
    await pglite.exec(`UPDATE platform_schema_migrations SET checksum = 'other' WHERE id = 1`);
    await expect(start().then(() => 'started')).rejects.toThrow();
  });
});
