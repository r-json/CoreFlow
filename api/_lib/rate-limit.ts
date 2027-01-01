import { lt, sql } from 'drizzle-orm';
import { LIMITS, type LimitName, type PlatformConfig } from './config.js';
import { hashSessionToken } from './crypto/envelope.js';
import { ensurePlatformSchema } from './db/client.js';
import { platformRateLimits } from './db/schema.js';
import { jsonResponse, logApiEvent } from './http.js';

/** Longer than any period a limit may use (see parseRateLimits). */
const KEEP_COUNTS_MS = 2 * 24 * 60 * 60 * 1000;

/**
 * Adds one to this subject's count for the current period. The count lives in the database because
 * each server only sees part of the traffic. Subjects (networks, user IDs) are stored as keyed
 * hashes only.
 */
export async function countHit(
  name: LimitName,
  subject: string,
  config: PlatformConfig,
): Promise<{ hits: number; retryAfter: number }> {
  const { seconds } = config.rateLimits[name] ?? LIMITS[name];
  const bucket = `${name}:${hashSessionToken(`rate:${name}:${subject}`, config.sessionSecret)}`;
  const db = await ensurePlatformSchema(config.databaseUrl);
  const { rows } = await db.execute(sql`
    INSERT INTO platform_rate_limits (bucket, window_start)
    VALUES (${bucket}, to_timestamp(floor(extract(epoch FROM now()) / ${seconds}::int) * ${seconds}::int))
    ON CONFLICT (bucket, window_start) DO UPDATE SET hits = platform_rate_limits.hits + 1
    RETURNING hits, ceil(extract(epoch FROM window_start) + ${seconds}::int - extract(epoch FROM now())) AS retry_after`);
  const row = rows[0] as { hits: number; retry_after: string | number };
  if (Number(row.hits) === 1) {
    await db.delete(platformRateLimits).where(lt(platformRateLimits.windowStart, new Date(Date.now() - KEEP_COUNTS_MS)));
  }
  return { hits: Number(row.hits), retryAfter: Math.max(1, Number(row.retry_after)) };
}

/** Counts this request. Returns the seconds to wait if it is over the limit, otherwise null. */
export async function overLimit(name: LimitName, subject: string, config: PlatformConfig): Promise<number | null> {
  const { hits, retryAfter } = await countHit(name, subject, config);
  const { max } = config.rateLimits[name] ?? LIMITS[name];
  if (hits <= max) return null;
  // Once per period, so a flood of requests does not also flood the logs.
  if (hits === max + 1) logApiEvent('rate_limited', { limit: name, enforced: config.enforceRateLimits });
  return config.enforceRateLimits ? retryAfter : null;
}

export const RATE_LIMITED_MESSAGE = 'Too many attempts. Please wait a little and try again.';

/** The refusal to send if this request is over the limit, otherwise null. */
export async function rejectOverLimit(
  name: LimitName,
  subject: string,
  config: PlatformConfig,
): Promise<Response | null> {
  const retryAfter = await overLimit(name, subject, config);
  return retryAfter === null
    ? null
    : jsonResponse(
        { ok: false, error: { code: 'RATE_LIMITED', message: RATE_LIMITED_MESSAGE } },
        { status: 429, headers: { 'Retry-After': String(retryAfter) } },
      );
}
