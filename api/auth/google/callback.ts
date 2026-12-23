import { z } from 'zod';
import {
  exchangeGoogleCodeForIdentity,
  parseAndVerifyGisNonce,
  parseAndVerifyOAuthState,
  verifyGoogleIdToken,
} from '../../_lib/auth/google.js';
import { onboardOrLoginGoogleUser } from '../../_lib/auth/onboarding.js';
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
  redirectResponse,
  serializeCookie,
} from '../../_lib/http.js';

const gisCallbackSchema = z.object({
  credential: z.string().min(20),
  returnTo: z.string().optional(),
});

/**
 * Verifies a Google Identity Services (GIS) RS256 OIDC ID Token directly against Google's
 * official JWKS certs + single-use HttpOnly nonce cookie, then provisions the user's CAP-33
 * sponsored Stellar Testnet account and issues an HttpOnly session cookie.
 */
export async function POST(request: Request): Promise<Response> {
  const config = getPlatformConfig();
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

  try {
    const raw = await request.json().catch(() => null);
    const parsed = gisCallbackSchema.safeParse(raw);
    if (!parsed.success) {
      return errorResponse(400, 'INVALID_CREDENTIAL', 'Missing Google ID token credential.');
    }

    const cookies = parseCookies(request);
    const verifiedNonce = parseAndVerifyGisNonce(cookies[GIS_NONCE_COOKIE_NAME], config);
    if (!verifiedNonce) {
      return jsonResponse(
        {
          ok: false,
          error: {
            code: 'INVALID_GIS_NONCE',
            message: 'Sign-in nonce expired or missing. Please try signing in again.',
          },
        },
        { status: 401, cookies: [clearNonceCookie] },
      );
    }

    const identity = await verifyGoogleIdToken(parsed.data.credential, config, {
      expectedNonce: verifiedNonce.nonce,
    });
    const { user, primaryWallet, isNewUser } = await onboardOrLoginGoogleUser(identity, config);
    const { cookieHeader } = await createUserSession(user.id, request, config);

    logApiEvent('google_gis_completed', {
      userId: user.id,
      isNewUser,
      provisioningStatus: primaryWallet.provisioningStatus,
      txHash: primaryWallet.signupTxHash,
    });

    const requestedReturn = parsed.data.returnTo;
    const safeReturn = requestedReturn && requestedReturn.startsWith('/#/') ? requestedReturn : '/#/workspace';
    const redirectTo = isNewUser ? '/#/workspace?welcome=1' : safeReturn;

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
    return jsonResponse(
      {
        ok: false,
        error: {
          code: 'GOOGLE_SIGNIN_FAILED',
          message: err instanceof Error ? err.message : 'Unable to verify Google Sign-In token.',
        },
      },
      { status: 401, cookies: [clearNonceCookie] },
    );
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
