import { exchangeGoogleCodeForIdentity, parseAndVerifyOAuthState } from '../../_lib/auth/google.js';
import { onboardOrLoginGoogleUser } from '../../_lib/auth/onboarding.js';
import { createUserSession } from '../../_lib/auth/session.js';
import { getPlatformConfig } from '../../_lib/config.js';
import {
  isSecureOrigin,
  logApiError,
  logApiEvent,
  OAUTH_STATE_COOKIE_NAME,
  parseCookies,
  redirectResponse,
  serializeCookie,
} from '../../_lib/http.js';

export async function GET(request: Request): Promise<Response> {
  const config = getPlatformConfig();
  const clearStateCookie = serializeCookie(OAUTH_STATE_COOKIE_NAME, '', {
    httpOnly: true,
    secure: isSecureOrigin(config.appBaseUrl, request),
    sameSite: 'Lax',
    path: '/',
    maxAge: 0,
  });

  const url = new URL(request.url);
  const oauthError = url.searchParams.get('error');
  if (oauthError) {
    return redirectResponse(`${config.appBaseUrl}/#/?authError=${encodeURIComponent(oauthError)}`, [clearStateCookie]);
  }

  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const cookies = parseCookies(request);
  const verifiedState = parseAndVerifyOAuthState(cookies[OAUTH_STATE_COOKIE_NAME], state, config);

  if (!code || !verifiedState) {
    logApiError('google_oauth_invalid_state', new Error('Missing code or invalid/expired PKCE state cookie'));
    return redirectResponse(`${config.appBaseUrl}/#/?authError=invalid_oauth_state`, [clearStateCookie]);
  }

  try {
    const identity = await exchangeGoogleCodeForIdentity(code, verifiedState.codeVerifier, config);
    const { user, primaryWallet, isNewUser } = await onboardOrLoginGoogleUser(identity, config);
    const { cookieHeader } = await createUserSession(user.id, request, config);

    logApiEvent('google_oauth_completed', {
      userId: user.id,
      isNewUser,
      provisioningStatus: primaryWallet.provisioningStatus,
      txHash: primaryWallet.signupTxHash,
    });

    const destination = isNewUser ? '/#/workspace?welcome=1' : verifiedState.returnTo || '/#/workspace';
    return redirectResponse(`${config.appBaseUrl}${destination}`, [clearStateCookie, cookieHeader]);
  } catch (err) {
    logApiError('google_oauth_callback_failed', err);
    return redirectResponse(`${config.appBaseUrl}/#/?authError=signin_failed`, [clearStateCookie]);
  }
}
