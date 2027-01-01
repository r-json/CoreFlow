import { and, desc, eq, inArray, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { recordSecurityEvent, requestIdOf } from '../audit.js';
import { changeAccountAccess, type AccessChange } from '../auth/access.js';
import { provisionSponsoredAccountForWallet } from '../auth/onboarding.js';
import { requirePermission, type Permission } from '../auth/permissions.js';
import type { PlatformConfig } from '../config.js';
import { ensurePlatformSchema } from '../db/client.js';
import { platformUsers, platformWallets, type PlatformUser, type PlatformWallet } from '../db/schema.js';
import { errorResponse, jsonResponse, readJsonBody } from '../http.js';
import { rejectOverLimit } from '../rate-limit.js';

const PAGE_SIZE = 25;
const NEEDS_ATTENTION = ['PENDING', 'SUBMITTED', 'FAILED_RETRYABLE'] as const;

/** `person@example.com` becomes `p•••@example.com`. */
export function maskEmail(email: string | null): string | null {
  if (!email) return null;
  const at = email.lastIndexOf('@');
  return `${[...email][0]}•••${at > 0 ? email.slice(at) : ''}`;
}

const walletView = (w: PlatformWallet) => ({
  publicKey: w.publicKey,
  network: w.network,
  custodyMode: w.custodyMode,
  provisioningStatus: w.provisioningStatus,
  provisioningError: w.provisioningError,
  signupTxHash: w.signupTxHash,
  explorerUrl: w.explorerUrl,
  canRetry: needsAttention(w),
});
const needsAttention = (w: PlatformWallet) => (NEEDS_ATTENTION as readonly string[]).includes(w.provisioningStatus);

/** Only full values are searched, so a search cannot be used to guess someone's email bit by bit. */
function searchFor(q: string): SQL | undefined {
  if (/^[^\s@]+@[^\s@]+$/.test(q)) return sql`lower(${platformUsers.email}) = ${q.toLowerCase()}`;
  if (/^G[A-Z2-7]{55}$/.test(q)) return or(eq(platformWallets.publicKey, q), eq(platformUsers.primaryStellarAddress, q));
  if (/^usr_\w+$/.test(q)) return eq(platformUsers.id, q);
  return undefined;
}

// The database's own text for a date keeps microseconds, which a JavaScript date would lose.
const cursorSchema = z.tuple([z.string().regex(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d(\.\d{1,6})?\+00$/), z.string().min(1).max(80)]);

function readCursor(raw: string): z.infer<typeof cursorSchema> | null {
  try {
    return cursorSchema.parse(JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')));
  } catch {
    return null;
  }
}

const filterSchema = z.object({
  role: z.enum(['USER', 'AUDITOR', 'ADMIN']).optional(),
  status: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
  setup: z.literal('needs_attention').optional(),
  cursor: z.string().max(400).optional(),
});

export async function listAccounts(request: Request, config: PlatformConfig): Promise<Response> {
  const check = await requirePermission(request, 'users:read', config);
  if (!check.ok) return check.response;

  const given = [...new URL(request.url).searchParams].filter(([, value]) => value !== '');
  const parsed = filterSchema.safeParse(Object.fromEntries(given));
  const cursor = parsed.data?.cursor ? readCursor(parsed.data.cursor) : undefined;
  if (!parsed.success || cursor === null) {
    return errorResponse(400, 'INVALID_FILTER', 'This list cannot be filtered that way. Clear the filters and try again.');
  }
  const { role, status, setup } = parsed.data;
  return accountsPage(
    check.user,
    and(
      role && eq(platformUsers.role, role),
      status && eq(platformUsers.status, status),
      setup && inArray(platformWallets.provisioningStatus, [...NEEDS_ATTENTION]),
      cursor && sql`(${platformUsers.createdAt}, ${platformUsers.id}) < (${cursor[0]}::timestamptz, ${cursor[1]}::text)`,
    ),
    config,
  );
}

/** Accounts that match, newest first, as this viewer may see them. */
async function accountsPage(viewer: PlatformUser, where: SQL | undefined, config: PlatformConfig): Promise<Response> {
  const createdAt = sql<string>`(${platformUsers.createdAt} AT TIME ZONE 'UTC')::text || '+00'`;
  const db = await ensurePlatformSchema(config.databaseUrl);
  const rows = await db
    .select({ user: platformUsers, wallet: platformWallets, createdAt })
    .from(platformUsers)
    .leftJoin(platformWallets, and(eq(platformWallets.userId, platformUsers.id), eq(platformWallets.isPrimary, true)))
    .where(where)
    .orderBy(desc(platformUsers.createdAt), desc(platformUsers.id))
    .limit(PAGE_SIZE + 1);

  const page = rows.slice(0, PAGE_SIZE);
  const last = rows.length > PAGE_SIZE ? page.at(-1) : undefined;
  return jsonResponse({
    ok: true,
    accounts: page.map(({ user, wallet }) => ({
      id: user.id,
      email: maskEmail(user.email),
      authProvider: user.authProvider,
      role: user.role,
      status: user.status,
      statusChangedAt: user.statusChangedAt?.toISOString() ?? null,
      // It may name someone, so only the people who write it can read it.
      ...(viewer.role === 'ADMIN' ? { statusReason: user.statusReason } : {}),
      createdAt: user.createdAt.toISOString(),
      isYou: user.id === viewer.id,
      wallet: wallet && walletView(wallet),
    })),
    nextCursor: last ? Buffer.from(JSON.stringify([last.createdAt, last.user.id])).toString('base64url') : null,
  });
}

const userId = z.string().min(1).max(80);
const actionSchema = z.union([
  // A search is sent in the body, because addresses of web requests end up in logs and may hold an email.
  z.object({ action: z.literal('search'), q: z.string().trim().min(1).max(320) }).strict(),
  z.object({ action: z.literal('reveal'), userId }).strict(),
  z.object({ action: z.literal('retry'), userId }).strict(),
  z.object({ action: z.literal('set_role'), userId, role: z.enum(['USER', 'AUDITOR', 'ADMIN']) }).strict(),
  z.object({ action: z.literal('set_status'), userId, status: z.literal('ACTIVE') }).strict(),
  z
    .object({
      action: z.literal('set_status'),
      userId,
      status: z.literal('SUSPENDED'),
      reason: z.string().trim().min(1).max(200),
    })
    .strict(),
]);

const PERMISSION_FOR = {
  search: 'users:read',
  reveal: 'users:reveal_pii',
  retry: 'users:retry_provisioning',
  set_role: 'users:set_role',
  set_status: 'users:set_status',
} as const satisfies Record<z.infer<typeof actionSchema>['action'], Permission>;

const notFound = () => errorResponse(404, 'ACCOUNT_NOT_FOUND', 'This account no longer exists.');

export async function actOnAccount(request: Request, config: PlatformConfig): Promise<Response> {
  const reader = await requirePermission(request, 'users:read', config);
  if (!reader.ok) return reader.response;
  const json = await readJsonBody(request);
  if (!json.ok) return json.response;
  const parsed = actionSchema.safeParse(json.value);
  if (!parsed.success) {
    return errorResponse(400, 'INVALID_ADMIN_ACTION', 'This action is not valid.', parsed.error.flatten());
  }
  const body = parsed.data;

  const check = await requirePermission(request, PERMISSION_FOR[body.action], config);
  if (!check.ok) return check.response;
  if (body.action === 'search') {
    const match = searchFor(body.q);
    return match
      ? accountsPage(check.user, match, config)
      : errorResponse(400, 'INVALID_SEARCH', 'Search by a full email, Stellar address or account ID.');
  }
  const limited = await rejectOverLimit(
    body.action === 'reveal' ? 'reveal_email' : 'admin_change',
    check.user.id,
    config,
  );
  if (limited) return limited;
  const requestId = requestIdOf(request);

  if (body.action === 'set_role' || body.action === 'set_status') {
    const to: AccessChange =
      body.action === 'set_role'
        ? { role: body.role }
        : { status: body.status, ...('reason' in body ? { reason: body.reason } : {}) };
    const result = await changeAccountAccess(check.user.id, body.userId, to, requestId, config);
    switch (result) {
      case 'CHANGED':
      case 'UNCHANGED':
        return jsonResponse({ ok: true, changed: result === 'CHANGED' });
      case 'SELF':
        return errorResponse(409, 'CANNOT_CHANGE_SELF', 'You cannot change your own role or status. Ask another admin.');
      case 'NOT_ALLOWED':
        return errorResponse(403, 'FORBIDDEN', 'Your account does not have access to this.');
      case 'NOT_FOUND':
        return notFound();
    }
  }

  const db = await ensurePlatformSchema(config.databaseUrl);
  const [found] = await db
    .select({ user: platformUsers, wallet: platformWallets })
    .from(platformUsers)
    .leftJoin(platformWallets, and(eq(platformWallets.userId, platformUsers.id), eq(platformWallets.isPrimary, true)))
    .where(eq(platformUsers.id, body.userId));
  if (!found) return notFound();
  const record = (action: 'account.email_revealed' | 'account.setup_retried') =>
    recordSecurityEvent(
      { action, outcome: 'ALLOWED', actor: check.user, target: found.user, requestId, metadata: {} },
      config,
    );

  if (body.action === 'reveal') {
    await record('account.email_revealed');
    return jsonResponse({ ok: true, email: found.user.email });
  }
  return retrySetup(found.user, found.wallet, () => record('account.setup_retried'), config);
}

async function retrySetup(
  user: PlatformUser,
  wallet: PlatformWallet | null,
  record: () => Promise<void>,
  config: PlatformConfig,
): Promise<Response> {
  if (user.status !== 'ACTIVE') {
    return errorResponse(409, 'ACCOUNT_SUSPENDED', 'This account is suspended. Reactivate it first.');
  }
  if (!wallet || !needsAttention(wallet)) {
    return errorResponse(409, 'NOTHING_TO_RETRY', 'This account has no unfinished Stellar set-up.');
  }
  await record();
  const updated = await provisionSponsoredAccountForWallet(wallet, config);
  return jsonResponse({ ok: true, wallet: walletView(updated) });
}
