import { createGisNonceChallenge, createGoogleOAuthStart } from '../../_lib/auth/google.js';
import { onboardOrLoginGoogleUser, OnboardingError } from '../../_lib/auth/onboarding.js';
import { createUserSession } from '../../_lib/auth/session.js';
import { getPlatformConfig } from '../../_lib/config.js';
import { overLimit, rejectOverLimit } from '../../_lib/rate-limit.js';
import {
  clientNetwork,
  errorResponse,
  GIS_NONCE_COOKIE_NAME,
  isSecureOrigin,
  jsonResponse,
  logApiError,
  logApiEvent,
  OAUTH_STATE_COOKIE_NAME,
  redirectResponse,
  serializeCookie,
} from '../../_lib/http.js';

export async function GET(request: Request): Promise<Response> {
  const config = getPlatformConfig();
  const url = new URL(request.url);
  const returnTo = url.searchParams.get('returnTo') ?? '/#/payments';
  const mode = url.searchParams.get('mode');

  try {
    // Non-production local dev / E2E helper when Google Cloud creds aren't wired locally.
    // Strictly refused when VERCEL_ENV === 'production' or NODE_ENV === 'production'.
    if (config.devAuthMode && mode === 'dev') {
      const devEmail = (url.searchParams.get('email') ?? 'builder@coreflow.dev').trim().toLowerCase();
      const devName = (url.searchParams.get('name') ?? 'CoreFlow Test Builder').trim();
      const { user, isNewUser } = await onboardOrLoginGoogleUser(
        {
          googleSub: `dev-google-${devEmail}`,
          email: devEmail,
          emailVerified: true,
          displayName: devName,
          avatarUrl: null,
        },
        config,
      );
      const { cookieHeader } = await createUserSession(user.id, request, config);
      logApiEvent('dev_auth_login', { userId: user.id, isNewUser });
      const target = isNewUser ? '/#/payments?welcome=1' : returnTo.startsWith('/#/') ? returnTo : '/#/payments';
      return redirectResponse(`${config.appBaseUrl}${target}`, [cookieHeader]);
    }

    // Google Identity Services (GIS) RS256 ID Token nonce endpoint (no client_secret required)
    if (mode === 'nonce') {
      if (config.googleAuthMode === 'disabled') {
        return errorResponse(503, 'GOOGLE_OAUTH_NOT_CONFIGURED', 'Google Sign-In is not configured on this server.');
      }
      const limited = await rejectOverLimit('challenge', clientNetwork(request), config);
      if (limited) return limited;
      const { clientId, nonce, signedNonceCookie } = createGisNonceChallenge(config);
      const nonceCookie = serializeCookie(GIS_NONCE_COOKIE_NAME, signedNonceCookie, {
        httpOnly: true,
        secure: isSecureOrigin(config.appBaseUrl, request),
        sameSite: 'Lax',
        path: '/',
        maxAge: 900,
      });
      return jsonResponse(
        {
          ok: true,
          mode: config.googleAuthMode,
          clientId,
          nonce,
        },
        { cookies: [nonceCookie] },
      );
    }

    if (config.googleAuthMode === 'gis') {
      return redirectResponse(`${config.appBaseUrl}/#/?signin=google`);
    }

    if (config.googleAuthMode !== 'pkce') {
      return errorResponse(
        503,
        'GOOGLE_OAUTH_NOT_CONFIGURED',
        'Google Sign-In is not configured on this server yet.',
      );
    }

    if ((await overLimit('challenge', clientNetwork(request), config)) !== null) {
      return redirectResponse(`${config.appBaseUrl}/#/?authError=rate_limited`);
    }

    const { authUrl, signedStateCookie } = createGoogleOAuthStart(config, returnTo);
    const stateCookie = serializeCookie(OAUTH_STATE_COOKIE_NAME, signedStateCookie, {
      httpOnly: true,
      secure: isSecureOrigin(config.appBaseUrl, request),
      sameSite: 'Lax',
      path: '/',
      maxAge: 600,
    });

    logApiEvent('google_oauth_started', { returnTo });
    return redirectResponse(authUrl, [stateCookie]);
  } catch (err) {
    if (err instanceof OnboardingError) return errorResponse(err.status, err.code, err.message);
    logApiError('google_oauth_start_failed', err);
    return errorResponse(500, 'OAUTH_START_FAILED', 'Unable to start Google Sign-In.');
  }
}
