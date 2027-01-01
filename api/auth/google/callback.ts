import { z } from 'zod';
import { requestIdOf } from '../../_lib/audit.js';
import {
  exchangeGoogleCodeForIdentity,
  parseAndVerifyGisNonce,
  parseAndVerifyOAuthState,
  verifyGoogleIdToken,
} from '../../_lib/auth/google.js';
import { onboardOrLoginGoogleUser, OnboardingError, type VerifiedGoogleIdentity } from '../../_lib/auth/onboarding.js';
import { createUserSession } from '../../_lib/auth/session.js';
import { getPlatformConfig } from '../../_lib/config.js';
import {
  errorResponse,
  GIS_NONCE_COOKIE_NAME,
  isSecureOrigin,
  jsonResponse,
  logApiError,
  logApiEvent,
  OAUTH_STATE_COOKIE_NAME,
  parseCookies,
  readJsonBody,
  redirectResponse,
  rejectCrossSite,
  serializeCookie,
} from '../../_lib/http.js';

const gisCallbackSchema = z.object({
  credential: z.string().min(20),
  returnTo: z.string().optional(),
}).strict();

/**
 * Verifies a Google Identity Services (GIS) RS256 OIDC ID Token directly against Google's
 * official JWKS certs + single-use HttpOnly nonce cookie, then provisions the user's CAP-33
 * sponsored Stellar Testnet account and issues an HttpOnly session cookie.
 */
export async function POST(request: Request): Promise<Response> {
  const config = getPlatformConfig();
  const refused = rejectCrossSite(request, config.appBaseUrl);
  if (refused) return refused;
  const clearNonceCookie = serializeCookie(GIS_NONCE_COOKIE_NAME, '', {
    httpOnly: true,
    secure: isSecureOrigin(config.appBaseUrl, request),
    sameSite: 'Lax',
    path: '/',
    maxAge: 0,
  });

  if (config.googleAuthMode === 'disabled') {
    return errorResponse(503, 'GOOGLE_OAUTH_NOT_CONFIGURED', 'Google Sign-In is not configured on this server.');
  }

  const fail = (status: number, code: string, message: string) =>
    jsonResponse({ ok: false, error: { code, message } }, { status, cookies: [clearNonceCookie] });

  try {
    const body = await readJsonBody(request);
    if (!body.ok) return body.response;
    const parsed = gisCallbackSchema.safeParse(body.value);
    if (!parsed.success) {
      return errorResponse(400, 'INVALID_CREDENTIAL', 'Missing Google ID token credential.');
    }

    const cookies = parseCookies(request);
    const verifiedNonce = parseAndVerifyGisNonce(cookies[GIS_NONCE_COOKIE_NAME], config);
    if (!verifiedNonce) {
      return fail(401, 'INVALID_GIS_NONCE', 'Sign-in nonce expired or missing. Please try signing in again.');
    }

    let identity: VerifiedGoogleIdentity;
    try {
      identity = await verifyGoogleIdToken(parsed.data.credential, config, {
        expectedNonce: verifiedNonce.nonce,
      });
    } catch (err) {
      logApiError('google_gis_token_rejected', err);
      return fail(401, 'GOOGLE_SIGNIN_FAILED', 'Google Sign-In could not be verified. Please try again.');
    }
    const { user, primaryWallet, isNewUser } = await onboardOrLoginGoogleUser(
      identity,
      config,
      undefined,
      requestIdOf(request),
    );
    const { cookieHeader } = await createUserSession(user.id, request, config);

    logApiEvent('google_gis_completed', {
      userId: user.id,
      isNewUser,
      provisioningStatus: primaryWallet.provisioningStatus,
      txHash: primaryWallet.signupTxHash,
    });

    const requestedReturn = parsed.data.returnTo;
    const safeReturn = requestedReturn && requestedReturn.startsWith('/#/') ? requestedReturn : '/#/payments';
    const redirectTo = isNewUser ? '/#/payments?welcome=1' : safeReturn;

    return jsonResponse(
      {
        ok: true,
        isNewUser,
        redirectTo,
        userId: user.id,
        stellarAddress: primaryWallet.publicKey,
        provisioningStatus: primaryWallet.provisioningStatus,
        signupTxHash: primaryWallet.signupTxHash ?? null,
      },
      { cookies: [clearNonceCookie, cookieHeader] },
    );
  } catch (err) {
    logApiError('google_gis_callback_failed', err);
    if (err instanceof OnboardingError) return fail(err.status, err.code, err.message);
    return fail(500, 'SIGNIN_UNAVAILABLE', 'Something went wrong on our side. Please try signing in again shortly.');
  }
}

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
    const { user, primaryWallet, isNewUser } = await onboardOrLoginGoogleUser(
      identity,
      config,
      undefined,
      requestIdOf(request),
    );
    const { cookieHeader } = await createUserSession(user.id, request, config);

    logApiEvent('google_oauth_completed', {
      userId: user.id,
      isNewUser,
      provisioningStatus: primaryWallet.provisioningStatus,
      txHash: primaryWallet.signupTxHash,
    });

    const destination = isNewUser ? '/#/payments?welcome=1' : verifiedState.returnTo || '/#/payments';
    return redirectResponse(`${config.appBaseUrl}${destination}`, [clearStateCookie, cookieHeader]);
  } catch (err) {
    logApiError('google_oauth_callback_failed', err);
    const reason = err instanceof OnboardingError ? err.code.toLowerCase() : 'signin_failed';
    return redirectResponse(`${config.appBaseUrl}/#/?authError=${reason}`, [clearStateCookie]);
  }
}
