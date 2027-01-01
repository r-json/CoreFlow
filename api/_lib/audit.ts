import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import type { PlatformConfig } from './config.js';
import { ensurePlatformSchema } from './db/client.js';
import type { PlatformUser, SecurityOutcome } from './db/schema.js';

/**
 * Everything the server writes to the security log, and the only details each record may hold.
 * Never add emails, names, keys, addresses, tokens or IP addresses: these records outlive accounts.
 * Role changes, suspensions, erasures and the first admin are recorded by the database functions
 * that perform them (see migrate-sql.ts), and pausing by the statement that does it (sponsorship.ts).
 */
const EVENT_DETAILS = {
  'sign_in.refused': ['reason'],
  'wallet.key_exported': ['network'],
  'account.email_revealed': [],
  'account.setup_retried': [],
  'proof.exported': ['format', 'includeEmail', 'recordCount', 'access'],
} as const;

type SecurityAction = keyof typeof EVENT_DETAILS;
type Actor = Pick<PlatformUser, 'auditRef' | 'role'>;

export interface SecurityEvent<A extends SecurityAction = SecurityAction> {
  action: A;
  outcome: SecurityOutcome;
  /** Missing when a shared secret was used, because it does not say who used it. */
  actor?: Actor;
  target?: Pick<PlatformUser, 'auditRef'>;
  requestId: string;
  metadata: Record<(typeof EVENT_DETAILS)[A][number], string | number | boolean>;
}

/** Throws if the record cannot be written. Call it before the sensitive step, so that step stops. */
export async function recordSecurityEvent<A extends SecurityAction>(
  event: SecurityEvent<A>,
  config: PlatformConfig,
): Promise<void> {
  const allowed: readonly string[] = EVENT_DETAILS[event.action];
  const extra = Object.keys(event.metadata).filter((key) => !allowed.includes(key));
  if (extra.length > 0) throw new Error(`Security event ${event.action} may not store: ${extra.join(', ')}`);

  const db = await ensurePlatformSchema(config.databaseUrl);
  await db.execute(sql`
    INSERT INTO platform_security_events (action, outcome, actor_ref, actor_role, target_ref, request_id, metadata)
    VALUES (${event.action}, ${event.outcome}, ${event.actor?.auditRef ?? null}::uuid, ${event.actor?.role ?? null},
      ${event.target?.auditRef ?? null}::uuid, ${event.requestId}, ${JSON.stringify(event.metadata)}::jsonb)`);
}

export type SecurityLogCheck =
  | { intact: true; count: number; lastHash: string | null }
  | { intact: false; brokenAt: number };

/**
 * Recomputes the whole chain. It finds edited, reordered and removed records, except records
 * removed from the end: for that, compare `count` and `lastHash` with a copy kept elsewhere.
 */
export async function verifySecurityLog(config: PlatformConfig): Promise<SecurityLogCheck> {
  const db = await ensurePlatformSchema(config.databaseUrl);
  const { rows } = await db.execute(sql`
    SELECT COUNT(*) AS count,
      MIN(seq) FILTER (WHERE NOT valid) AS broken_at,
      (ARRAY_AGG(hash ORDER BY seq DESC))[1] AS last_hash
    FROM (
      SELECT e.seq, e.hash,
        e.seq = ROW_NUMBER() OVER (ORDER BY e.seq)
        AND e.prev_hash = COALESCE(LAG(e.hash) OVER (ORDER BY e.seq), repeat('0', 64))
        AND e.hash = platform_security_event_hash(e) AS valid
      FROM platform_security_events e
    ) checked`);
  const row = rows[0] as { count: string | number; broken_at: string | number | null; last_hash: string | null };
  return row.broken_at === null
    ? { intact: true, count: Number(row.count), lastHash: row.last_hash }
    : { intact: false, brokenAt: Number(row.broken_at) };
}

/** The host's own ID for this request, so a record can be matched to server logs, or a random one. */
export function requestIdOf(request: Request): string {
  const id = request.headers.get('x-vercel-id') ?? '';
  return /^[a-z0-9:-]{8,128}$/i.test(id) ? id : randomUUID();
}
