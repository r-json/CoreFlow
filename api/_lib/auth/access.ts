import { sql, type SQL } from 'drizzle-orm';
import type { PlatformConfig } from '../config.js';
import { ensurePlatformSchema } from '../db/client.js';
import type { AccountStatus, PlatformRole } from '../db/schema.js';

/**
 * Changes to who can do what. Each one runs as a single database function that locks, checks,
 * changes and writes the security log together, so none of those can happen without the others.
 * The rules themselves are in migrate-sql.ts.
 */
async function call<T>(query: SQL, config: PlatformConfig): Promise<T> {
  const db = await ensurePlatformSchema(config.databaseUrl);
  const { rows } = await db.execute(query);
  return (rows[0] as { result: T }).result;
}

/** Makes this account an admin if there is no active admin. The caller checks that it is listed. */
export function bootstrapAdmin(userId: string, requestId: string, config: PlatformConfig): Promise<boolean> {
  return call(sql`SELECT platform_bootstrap_admin(${userId}::text, ${requestId}::text) AS result`, config);
}

export type AccessChange = { role: PlatformRole } | { status: AccountStatus; reason?: string };
export type AccessChangeResult = 'CHANGED' | 'UNCHANGED' | 'SELF' | 'NOT_ALLOWED' | 'NOT_FOUND';

/** Changes someone else's role or status. Suspending also ends all of their sessions. */
export function changeAccountAccess(
  actorId: string,
  targetId: string,
  to: AccessChange,
  requestId: string,
  config: PlatformConfig,
): Promise<AccessChangeResult> {
  const role = 'role' in to ? to.role : null;
  const status = 'status' in to ? to.status : null;
  const reason = 'status' in to ? (to.reason ?? null) : null;
  return call(
    sql`SELECT platform_change_account_access(${actorId}::text, ${targetId}::text, ${role}::text,
      ${status}::text, ${reason}::text, ${requestId}::text) AS result`,
    config,
  );
}

/** Permanently deletes an account with its keys, drafts and sessions, unless it is the only admin. */
export function eraseAccount(
  userId: string,
  requestId: string,
  config: PlatformConfig,
): Promise<'ERASED' | 'LAST_ADMIN' | 'NOT_FOUND'> {
  return call(sql`SELECT platform_erase_account(${userId}::text, ${requestId}::text) AS result`, config);
}
