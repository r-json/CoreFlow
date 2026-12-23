import { createGoogleOAuthStart } from '../../_lib/auth/google.js';
import { onboardOrLoginGoogleUser } from '../../_lib/auth/onboarding.js';
import { createUserSession } from '../../_lib/auth/session.js';
import { getPlatformConfig } from '../../_lib/config.js';
import {
  errorResponse,
  isSecureOrigin,
  logApiError,
  logApiEvent,
  OAUTH_STATE_COOKIE_NAME,
  redirectResponse,
  serializeCookie,
} from '../../_lib/http.js';

export async function GET(request: Request): Promise<Response> {
  const config = getPlatformConfig();
  const url = new URL(request.url);
  const returnTo = url.searchParams.get('returnTo') ?? '/#/workspace';

  try {
    // Non-production local dev / E2E helper when Google Cloud creds aren't wired locally.
    // Strictly refused when VERCEL_ENV === 'production' or NODE_ENV === 'production'.
    if (config.devAuthMode && url.searchParams.get('mode') === 'dev') {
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
      const target = isNewUser ? '/#/workspace?welcome=1' : returnTo.startsWith('/#/') ? returnTo : '/#/workspace';
      return redirectResponse(`${config.appBaseUrl}${target}`, [cookieHeader]);
    }

    if (!config.googleClientId || !config.googleClientSecret || !config.sessionSecret) {
      return errorResponse(
        503,
        'GOOGLE_OAUTH_NOT_CONFIGURED',
        'Google Sign-In is not configured on this server yet. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and SESSION_SECRET.',
      );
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
    logApiError('google_oauth_start_failed', err);
    return errorResponse(500, 'OAUTH_START_FAILED', 'Unable to start Google Sign-In.');
  }
}
