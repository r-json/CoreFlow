import { and, desc, eq, inArray, lt } from 'drizzle-orm';
import { z } from 'zod';
import { verifySecurityLog } from '../audit.js';
import { requirePermission } from '../auth/permissions.js';
import type { PlatformConfig } from '../config.js';
import { ensurePlatformSchema } from '../db/client.js';
import { platformSecurityEvents, platformUsers } from '../db/schema.js';
import { errorResponse, jsonResponse } from '../http.js';
import { maskEmail } from './accounts.js';

const querySchema = z.object({
  action: z.string().regex(/^[a-z_]{1,40}\.[a-z_]{1,40}$/).optional(),
  cursor: z.string().regex(/^\d{1,15}$/).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

/** The security log, newest first. The first page also says whether the log is intact. */
export async function listSecurityEvents(request: Request, config: PlatformConfig): Promise<Response> {
  const check = await requirePermission(request, 'audit:read', config);
  if (!check.ok) return check.response;
  const given = [...new URL(request.url).searchParams].filter(([, value]) => value !== '');
  const parsed = querySchema.safeParse(Object.fromEntries(given));
  if (!parsed.success) {
    return errorResponse(400, 'INVALID_FILTER', 'The log cannot be filtered that way. Clear the filter and try again.');
  }
  const { action, cursor, limit } = parsed.data;

  const db = await ensurePlatformSchema(config.databaseUrl);
  const [rows, log] = await Promise.all([
    db
      .select()
      .from(platformSecurityEvents)
      .where(
        and(
          action ? eq(platformSecurityEvents.action, action) : undefined,
          cursor ? lt(platformSecurityEvents.seq, Number(cursor)) : undefined,
        ),
      )
      .orderBy(desc(platformSecurityEvents.seq))
      .limit(limit + 1),
    cursor ? null : verifySecurityLog(config),
  ]);
  const page = rows.slice(0, limit);

  // The log itself holds no names. An account that still exists can be looked up by its reference.
  const refs = [...new Set(page.flatMap((e) => [e.actorRef, e.targetRef]).filter((ref) => ref !== null))];
  const people = refs.length
    ? await db.select().from(platformUsers).where(inArray(platformUsers.auditRef, refs))
    : [];
  const labels = new Map(
    people.map((u) => [u.auditRef, maskEmail(u.email) ?? `${u.primaryStellarAddress?.slice(0, 4)}…${u.primaryStellarAddress?.slice(-4)}`]),
  );
  const person = (ref: string | null) => (ref ? { ref, label: labels.get(ref) ?? null } : null);

  return jsonResponse({
    ok: true,
    events: page.map((e) => ({
      seq: e.seq,
      occurredAt: e.occurredAt.toISOString(),
      action: e.action,
      outcome: e.outcome,
      actor: e.actorRef ? { ...person(e.actorRef), role: e.actorRole } : null,
      target: person(e.targetRef),
      requestId: e.requestId,
      metadata: e.metadata,
    })),
    nextCursor: rows.length > limit ? String(page.at(-1)!.seq) : null,
    ...(log ? { log } : {}),
  });
}
