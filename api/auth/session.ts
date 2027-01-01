import { count, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { sanitizeUserForClient, sanitizeWalletForClient } from '../_lib/auth/onboarding.js';
import { permissionsFor } from '../_lib/auth/permissions.js';
import {
  buildClearSessionCookie,
  getAuthenticatedContext,
  listActiveSessions,
  revokeSession,
} from '../_lib/auth/session.js';
import { getPlatformConfig } from '../_lib/config.js';
import { ensurePlatformSchema } from '../_lib/db/client.js';
import { platformClaimDrafts, platformWallets } from '../_lib/db/schema.js';
import {
  errorResponse,
  jsonResponse,
  logApiError,
  logApiEvent,
  readJsonBody,
  rejectCrossSite,
} from '../_lib/http.js';

export async function GET(request: Request): Promise<Response> {
  const config = getPlatformConfig();
  try {
    const authCapabilities = {
      network: config.stellarNetwork,
      googleAuthConfigured: config.googleAuthMode !== 'disabled',
      googleAuthMode: config.googleAuthMode,
      googleClientId: config.googleClientId || null,
      devAuthMode: config.devAuthMode,
      sponsorConfigured: Boolean(config.stellarSponsorSecret || config.autoTestnetSponsorEnabled),
    };

    const ctx = await getAuthenticatedContext(request, config);
    if (!ctx) {
      return jsonResponse({ ok: true, authenticated: false, capabilities: authCapabilities });
    }

    const db = await ensurePlatformSchema(config.databaseUrl);
    const wallets = await db
      .select()
      .from(platformWallets)
      .where(eq(platformWallets.userId, ctx.user.id))
      .orderBy(desc(platformWallets.isPrimary), desc(platformWallets.createdAt));

    const [draftCountRow] = await db
      .select({ total: count() })
      .from(platformClaimDrafts)
      .where(eq(platformClaimDrafts.userId, ctx.user.id));

    const sessions = await listActiveSessions(ctx.user.id, ctx.session.id, config);

    return jsonResponse({
      ok: true,
      authenticated: true,
      capabilities: authCapabilities,
      user: sanitizeUserForClient(ctx.user),
      // For showing or hiding screens. Every admin action checks again on the server.
      role: ctx.user.role,
      permissions: permissionsFor(ctx.user.role),
      wallets: wallets.map(sanitizeWalletForClient),
      draftCount: draftCountRow?.total ?? 0,
      sessions,
    });
  } catch (err) {
    logApiError('session_get_failed', err);
    return errorResponse(500, 'SESSION_LOOKUP_FAILED', 'Unable to verify session.');
  }
}

const sessionActionSchema = z.object({
  action: z.enum(['logout']),
}).strict();

export async function POST(request: Request): Promise<Response> {
  const config = getPlatformConfig();
  const refused = rejectCrossSite(request, config.appBaseUrl);
  if (refused) return refused;
  try {
    const body = await readJsonBody(request);
    if (!body.ok) return body.response;
    const parsed = sessionActionSchema.safeParse(body.value);
    if (!parsed.success) {
      return errorResponse(400, 'INVALID_ACTION', 'Expected { action: "logout" }.');
    }

    const ctx = await getAuthenticatedContext(request, config);
    if (ctx) {
      await revokeSession(ctx.session.id, config);
      logApiEvent('user_logged_out', { userId: ctx.user.id, sessionId: ctx.session.id });
    }

    return jsonResponse(
      { ok: true, authenticated: false },
      { cookies: [buildClearSessionCookie(config, request)] },
    );
  } catch (err) {
    logApiError('session_logout_failed', err);
    return errorResponse(500, 'LOGOUT_FAILED', 'Unable to complete logout.');
  }
}
