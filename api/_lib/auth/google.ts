import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { PlatformConfig } from '../config.js';
import {
  generateOpaqueToken,
  pkceCodeChallenge,
  signPayload,
  verifySignedPayload,
} from '../crypto/envelope.js';
import type { VerifiedGoogleIdentity } from './onboarding.js';

const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const GOOGLE_JWKS_URL = new URL('https://www.googleapis.com/oauth2/v3/certs');

const googleJwks = createRemoteJWKSet(GOOGLE_JWKS_URL);

export interface OAuthStateCookie {
  state: string;
  codeVerifier: string;
  returnTo: string;
  issuedAt: number;
}

export function buildGoogleRedirectUri(config: PlatformConfig): string {
  return `${config.appBaseUrl}/api/auth/google/callback`;
}

export function createGoogleOAuthStart(config: PlatformConfig, returnTo = '/#/workspace'): {
  authUrl: string;
  signedStateCookie: string;
} {
  if (!config.googleClientId || !config.sessionSecret) {
    throw new Error('GOOGLE_CLIENT_ID and SESSION_SECRET are required for Google OAuth.');
  }

  const state = generateOpaqueToken(24);
  const codeVerifier = generateOpaqueToken(32);
  const codeChallenge = pkceCodeChallenge(codeVerifier);

  const safeReturnTo = returnTo.startsWith('/#/') ? returnTo : '/#/workspace';
  const payload: OAuthStateCookie = {
    state,
    codeVerifier,
    returnTo: safeReturnTo,
    issuedAt: Date.now(),
  };

  const signedStateCookie = signPayload(JSON.stringify(payload), config.sessionSecret);

  const url = new URL(GOOGLE_AUTH_ENDPOINT);
  url.searchParams.set('client_id', config.googleClientId);
  url.searchParams.set('redirect_uri', buildGoogleRedirectUri(config));
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', 'openid email profile');
  url.searchParams.set('state', state);
  url.searchParams.set('code_challenge', codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('prompt', 'select_account');

  return { authUrl: url.toString(), signedStateCookie };
}

export function parseAndVerifyOAuthState(
  signedCookie: string | undefined,
  returnedState: string | null,
  config: PlatformConfig,
): OAuthStateCookie | null {
  if (!signedCookie || !returnedState || !config.sessionSecret) return null;
  const parsed = verifySignedPayload<OAuthStateCookie>(signedCookie, config.sessionSecret);
  if (!parsed) return null;
  if (parsed.state !== returnedState) return null;
  // Expire OAuth state after 10 minutes
  if (Date.now() - parsed.issuedAt > 10 * 60 * 1000) return null;
  return parsed;
}

export async function exchangeGoogleCodeForIdentity(
  code: string,
  codeVerifier: string,
  config: PlatformConfig,
): Promise<VerifiedGoogleIdentity> {
  if (!config.googleClientId || !config.googleClientSecret) {
    throw new Error('Google OAuth client credentials are not configured.');
  }

  const body = new URLSearchParams({
    code,
    client_id: config.googleClientId,
    client_secret: config.googleClientSecret,
    redirect_uri: buildGoogleRedirectUri(config),
    grant_type: 'authorization_code',
    code_verifier: codeVerifier,
  });

  const tokenRes = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!tokenRes.ok) {
    const errText = await tokenRes.text().catch(() => '');
    throw new Error(`Google token exchange failed (${tokenRes.status}): ${errText.slice(0, 200)}`);
  }

  const tokens = (await tokenRes.json()) as { id_token?: string };
  if (!tokens.id_token) {
    throw new Error('Google OAuth response did not include an id_token.');
  }

  const { payload } = await jwtVerify(tokens.id_token, googleJwks, {
    issuer: ['https://accounts.google.com', 'accounts.google.com'],
    audience: config.googleClientId,
  });

  const googleSub = typeof payload.sub === 'string' ? payload.sub : '';
  const email = typeof payload.email === 'string' ? payload.email : '';
  const emailVerified = payload.email_verified === true;
  const displayName =
    typeof payload.name === 'string' && payload.name.trim()
      ? payload.name.trim()
      : email.split('@')[0] || 'CoreFlow Builder';
  const avatarUrl = typeof payload.picture === 'string' ? payload.picture : null;

  if (!googleSub || !email) {
    throw new Error('Verified Google ID token is missing required sub or email claim.');
  }
  if (!emailVerified) {
    throw new Error('Google email address must be verified before creating a CoreFlow account.');
  }

  return {
    googleSub,
    email,
    emailVerified,
    displayName,
    avatarUrl,
  };
}
