import { and, desc, eq, gt, isNull, ne } from 'drizzle-orm';
import type { PlatformConfig } from '../config.js';
import {
  generateId,
  generateOpaqueToken,
  hashSessionToken,
  timingSafeEqualsString,
} from '../crypto/envelope.js';
import { ensurePlatformSchema } from '../db/client.js';
import {
  platformSessions,
  platformUsers,
  type PlatformSession,
  type PlatformUser,
} from '../db/schema.js';
import {
  extractIpPrefix,
  isSecureOrigin,
  parseCookies,
  serializeCookie,
  SESSION_COOKIE_NAME,
} from '../http.js';

const SESSION_TTL_SECONDS = 60 * 60 * 24 * 14; // 14 days

export interface AuthenticatedContext {
  user: PlatformUser;
  session: PlatformSession;
}

export async function createUserSession(
  userId: string,
  request: Request,
  config: PlatformConfig,
): Promise<{ session: PlatformSession; cookieHeader: string }> {
  if (!config.sessionSecret) {
    throw new Error('SESSION_SECRET is not configured.');
  }
  const db = await ensurePlatformSchema(config.databaseUrl);
  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashSessionToken(rawToken, config.sessionSecret);
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000);
  const id = generateId('ses');

  const [session] = await db
    .insert(platformSessions)
    .values({
      id,
      userId,
      tokenHash,
      userAgent: (request.headers.get('user-agent') ?? 'unknown').slice(0, 240),
      ipPrefix: extractIpPrefix(request),
      expiresAt,
    })
    .returning();

  if (!session) {
    throw new Error('Failed to create user session.');
  }

  const cookieHeader = serializeCookie(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: isSecureOrigin(config.appBaseUrl, request),
    sameSite: 'Lax',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });

  return { session, cookieHeader };
}

export function buildClearSessionCookie(config: PlatformConfig, request?: Request): string {
  return serializeCookie(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    secure: isSecureOrigin(config.appBaseUrl, request),
    sameSite: 'Lax',
    path: '/',
    maxAge: 0,
  });
}

export async function getAuthenticatedContext(
  request: Request,
  config: PlatformConfig,
): Promise<AuthenticatedContext | null> {
  if (!config.databaseUrl || !config.sessionSecret) return null;
  const cookies = parseCookies(request);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) return null;

  const db = await ensurePlatformSchema(config.databaseUrl);
  const tokenHash = hashSessionToken(rawToken, config.sessionSecret);
  const now = new Date();

  const rows = await db
    .select({
      session: platformSessions,
      user: platformUsers,
    })
    .from(platformSessions)
    .innerJoin(platformUsers, eq(platformSessions.userId, platformUsers.id))
    .where(
      and(
        eq(platformSessions.tokenHash, tokenHash),
        isNull(platformSessions.revokedAt),
        gt(platformSessions.expiresAt, now),
      ),
    )
    .limit(1);

  const row = rows[0];
  if (!row) return null;

  // Touch last_seen_at asynchronously / best-effort
  await db
    .update(platformSessions)
    .set({ lastSeenAt: now })
    .where(eq(platformSessions.id, row.session.id));

  return { user: row.user, session: row.session };
}

export async function revokeSession(sessionId: string, config: PlatformConfig): Promise<void> {
  const db = await ensurePlatformSchema(config.databaseUrl);
  await db
    .update(platformSessions)
    .set({ revokedAt: new Date() })
    .where(eq(platformSessions.id, sessionId));
}

export async function revokeOtherSessions(
  userId: string,
  keepSessionId: string,
  config: PlatformConfig,
): Promise<number> {
  const db = await ensurePlatformSchema(config.databaseUrl);
  const revoked = await db
    .update(platformSessions)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(platformSessions.userId, userId),
        ne(platformSessions.id, keepSessionId),
        isNull(platformSessions.revokedAt),
      ),
    )
    .returning();
  return revoked.length;
}

export async function listActiveSessions(userId: string, currentSessionId: string, config: PlatformConfig) {
  const db = await ensurePlatformSchema(config.databaseUrl);
  const now = new Date();
  const rows = await db
    .select()
    .from(platformSessions)
    .where(
      and(
        eq(platformSessions.userId, userId),
        isNull(platformSessions.revokedAt),
        gt(platformSessions.expiresAt, now),
      ),
    )
    .orderBy(desc(platformSessions.lastSeenAt));

  return rows.map((s) => ({
    id: s.id,
    userAgent: s.userAgent ?? 'Browser',
    ipPrefix: s.ipPrefix ?? 'unknown',
    createdAt: s.createdAt.toISOString(),
    lastSeenAt: s.lastSeenAt.toISOString(),
    expiresAt: s.expiresAt.toISOString(),
    isCurrent: s.id === currentSessionId,
  }));
}

/**
 * Who is asking for the onboarding proof: a signed-in admin, or a holder of the shared secret.
 * They differ because a shared secret does not say who used it, so it never unlocks emails.
 */
export async function getAdminProofAccess(
  request: Request,
  config: PlatformConfig,
): Promise<'admin' | 'secret' | null> {
  const authHeader = request.headers.get('authorization') ?? '';
  if (config.adminProofSecret && authHeader.startsWith('Bearer ')) {
    const candidate = authHeader.slice('Bearer '.length).trim();
    if (timingSafeEqualsString(candidate, config.adminProofSecret)) return 'secret';
  }
  if (config.adminProofEmails.length === 0) return null;

  const user = (await getAuthenticatedContext(request, config))?.user;
  const listed =
    user?.authProvider === 'google' &&
    user.emailVerified &&
    user.email !== null &&
    config.adminProofEmails.includes(user.email.toLowerCase());
  return listed ? 'admin' : null;
}
