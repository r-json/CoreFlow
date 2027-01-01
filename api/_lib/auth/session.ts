import { and, desc, eq, gt, isNull, ne, type SQL } from 'drizzle-orm';
import type { PlatformConfig } from '../config.js';
import {
  generateId,
  generateOpaqueToken,
  hashSessionToken,
} from '../crypto/envelope.js';
import { ensurePlatformSchema } from '../db/client.js';
import {
  platformSessions,
  platformUsers,
  type PlatformSession,
  type PlatformUser,
} from '../db/schema.js';
import {
  errorResponse,
  extractIpPrefix,
  isSecureOrigin,
  parseCookies,
  serializeCookie,
  SESSION_COOKIE_NAME,
} from '../http.js';

const HOUR_MS = 60 * 60 * 1000;
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 14; // 14 days
const SESSION_IDLE_MS = 7 * 24 * HOUR_MS;
const ADMIN_SESSION_MS = 12 * HOUR_MS;
const FRESH_SIGN_IN_MS = 10 * 60 * 1000;

const ago = (ms: number) => new Date(Date.now() - ms);

/** Not signed out, not past its end date, and used in the last 7 days. */
const isLive = (): SQL | undefined =>
  and(
    isNull(platformSessions.revokedAt),
    gt(platformSessions.expiresAt, new Date()),
    gt(platformSessions.lastSeenAt, ago(SESSION_IDLE_MS)),
  );

const adminSessionEnded = (role: PlatformUser['role'], session: PlatformSession) =>
  role === 'ADMIN' && session.createdAt <= ago(ADMIN_SESSION_MS);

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
      stepUpAt: new Date(),
    })
    .returning();

  if (!session) {
    throw new Error('Failed to create user session.');
  }

  return { session, cookieHeader: buildSessionCookie(rawToken, session, request, config) };
}

function buildSessionCookie(
  rawToken: string,
  session: PlatformSession,
  request: Request,
  config: PlatformConfig,
): string {
  return serializeCookie(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: isSecureOrigin(config.appBaseUrl, request),
    sameSite: 'Lax',
    path: '/',
    maxAge: (session.expiresAt.getTime() - Date.now()) / 1000,
  });
}

/**
 * Marks this session as freshly signed in, under a new token so a copy of the old one stops
 * working. It does not extend the session. Call it only after checking that the same person signed
 * in again. Returns null if the session ended or changed in the meantime.
 */
export async function refreshSession(
  current: PlatformSession,
  request: Request,
  config: PlatformConfig,
): Promise<string | null> {
  const db = await ensurePlatformSchema(config.databaseUrl);
  const rawToken = generateOpaqueToken(32);
  const [session] = await db
    .update(platformSessions)
    .set({ tokenHash: hashSessionToken(rawToken, config.sessionSecret), stepUpAt: new Date() })
    .where(
      and(eq(platformSessions.id, current.id), eq(platformSessions.tokenHash, current.tokenHash), isLive()),
    )
    .returning();
  return session ? buildSessionCookie(rawToken, session, request, config) : null;
}

export function isFreshSignIn(session: PlatformSession): boolean {
  return session.stepUpAt !== null && session.stepUpAt > ago(FRESH_SIGN_IN_MS);
}

/** Uses up the fresh sign-in, so it allows one action. False if there is none left to use. */
export async function consumeFreshSignIn(session: PlatformSession, config: PlatformConfig): Promise<boolean> {
  const db = await ensurePlatformSchema(config.databaseUrl);
  const used = await db
    .update(platformSessions)
    .set({ stepUpAt: null })
    .where(and(eq(platformSessions.id, session.id), gt(platformSessions.stepUpAt, ago(FRESH_SIGN_IN_MS)), isLive()))
    .returning();
  return used.length > 0;
}

export const freshSignInRequired = (): Response =>
  errorResponse(403, 'FRESH_SIGN_IN_REQUIRED', 'Please confirm it is you by signing in again.');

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
        isLive(),
        eq(platformUsers.status, 'ACTIVE'),
      ),
    )
    .limit(1);

  const row = rows[0];
  if (!row || adminSessionEnded(row.user.role, row.session)) return null;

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

export async function listActiveSessions(user: PlatformUser, currentSessionId: string, config: PlatformConfig) {
  const db = await ensurePlatformSchema(config.databaseUrl);
  const rows = await db
    .select()
    .from(platformSessions)
    .where(
      and(eq(platformSessions.userId, user.id), isLive()),
    )
    .orderBy(desc(platformSessions.lastSeenAt));

  return rows.filter((s) => !adminSessionEnded(user.role, s)).map((s) => ({
    id: s.id,
    userAgent: s.userAgent ?? 'Browser',
    ipPrefix: s.ipPrefix ?? 'unknown',
    createdAt: s.createdAt.toISOString(),
    lastSeenAt: s.lastSeenAt.toISOString(),
    expiresAt: s.expiresAt.toISOString(),
    isCurrent: s.id === currentSessionId,
  }));
}
