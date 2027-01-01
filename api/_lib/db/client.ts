import { neon } from '@neondatabase/serverless';
import { drizzle as drizzleNeon } from 'drizzle-orm/neon-http';
import { drizzle as drizzleNodePg } from 'drizzle-orm/node-postgres';
import { sql } from 'drizzle-orm';
import pg from 'pg';
import * as schema from './schema.js';
import { migrationSql, PLATFORM_MIGRATIONS } from './migrate-sql.js';

export type PlatformDb = ReturnType<typeof drizzleNodePg<typeof schema>> | ReturnType<typeof drizzleNeon<typeof schema>>;

interface DbHolder {
  url: string;
  db: PlatformDb;
  pool?: pg.Pool;
  isNeonHttp: boolean;
  schemaEnsured: boolean;
}

let cached: DbHolder | null = null;
let testOverride: { db: PlatformDb; schemaEnsured: boolean } | null = null;

/**
 * Allows Vitest integration tests to inject an isolated in-process PGlite Drizzle instance.
 */
export function setTestDbOverride(db: PlatformDb | null): void {
  testOverride = db ? { db, schemaEnsured: false } : null;
}

function isNeonServerlessUrl(url: string): boolean {
  return url.includes('neon.tech') || process.env.DATABASE_DRIVER === 'neon';
}

export function getDb(databaseUrl: string): DbHolder {
  if (testOverride) {
    return {
      url: 'pglite://test',
      db: testOverride.db,
      isNeonHttp: true,
      schemaEnsured: testOverride.schemaEnsured,
    };
  }
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is not configured.');
  }
  if (cached && cached.url === databaseUrl) {
    return cached;
  }

  if (isNeonServerlessUrl(databaseUrl)) {
    const client = neon(databaseUrl);
    const db = drizzleNeon(client, { schema });
    cached = { url: databaseUrl, db, isNeonHttp: true, schemaEnsured: false };
    return cached;
  }

  const pool = new pg.Pool({ connectionString: databaseUrl, max: 10 });
  const db = drizzleNodePg(pool, { schema });
  cached = { url: databaseUrl, db, pool, isNeonHttp: false, schemaEnsured: false };
  return cached;
}

export async function ensurePlatformSchema(databaseUrl: string): Promise<PlatformDb> {
  const holder = getDb(databaseUrl);
  if (!holder.schemaEnsured) {
    for (const migration of PLATFORM_MIGRATIONS) {
      await holder.db.execute(sql.raw(migrationSql(migration)));
    }
    if (testOverride) testOverride.schemaEnsured = true;
    else if (cached) cached.schemaEnsured = true;
  }
  return holder.db;
}

/**
 * Serializes Stellar Sponsor Treasury submissions on TCP PostgreSQL via advisory lock,
 * while remaining compatible with stateless Neon HTTP connections (paired with tx_bad_seq retry).
 */
export async function withSponsorSerialization<T>(databaseUrl: string, fn: () => Promise<T>): Promise<T> {
  const holder = getDb(databaseUrl);
  if (holder.isNeonHttp || !holder.pool) {
    return fn();
  }
  const client = await holder.pool.connect();
  try {
    await client.query(`SELECT pg_advisory_lock(hashtext('coreflow_stellar_sponsor_v1'))`);
    return await fn();
  } finally {
    try {
      await client.query(`SELECT pg_advisory_unlock(hashtext('coreflow_stellar_sponsor_v1'))`);
    } finally {
      client.release();
    }
  }
}

export async function closeDb(): Promise<void> {
  if (cached?.pool) {
    await cached.pool.end();
  }
  cached = null;
}
