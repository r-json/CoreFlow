import crypto from 'node:crypto';
import { lt } from 'drizzle-orm';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { PlatformConfig } from '../config.js';
import {
  generateOpaqueToken,
  pkceCodeChallenge,
  sha256Hex,
  signPayload,
  verifySignedPayload,
} from '../crypto/envelope.js';
import { ensurePlatformSchema } from '../db/client.js';
import { platformAuthChallenges } from '../db/schema.js';
import type { VerifiedGoogleIdentity } from './onboarding.js';

const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const GOOGLE_JWKS_URL = new URL('https://www.googleapis.com/oauth2/v3/certs');

const googleJwks = createRemoteJWKSet(GOOGLE_JWKS_URL);

export interface OAuthStateCookie {
  state: string;
  codeVerifier: string;
  nonce: string;
  returnTo: string;
  issuedAt: number;
}

const GIS_NONCE_TTL_MS = 15 * 60 * 1000;
/** Longer than a code can be accepted, allowing for slow requests and servers whose clocks differ. */
const KEEP_USED_NONCE_MS = GIS_NONCE_TTL_MS + 60 * 60 * 1000;

export interface GisNonceCookie {
  nonce: string;
  issuedAt: number;
}

export function buildGoogleRedirectUri(config: PlatformConfig): string {
  return `${config.appBaseUrl}/api/auth/google/callback`;
}

export function createGisNonceChallenge(config: PlatformConfig): {
  clientId: string;
  nonce: string;
  signedNonceCookie: string;
} {
  if (!config.googleClientId || !config.sessionSecret) {
    throw new Error('GOOGLE_CLIENT_ID and SESSION_SECRET are required for Google Identity Services.');
  }
  const nonce = generateOpaqueToken(24);
  const payload: GisNonceCookie = { nonce, issuedAt: Date.now() };
  const signedNonceCookie = signPayload(JSON.stringify(payload), config.sessionSecret);
  return { clientId: config.googleClientId, nonce, signedNonceCookie };
}

export function parseAndVerifyGisNonce(
  signedCookie: string | undefined,
  config: PlatformConfig,
): GisNonceCookie | null {
  if (!signedCookie || !config.sessionSecret) return null;
  const parsed = verifySignedPayload<GisNonceCookie>(signedCookie, config.sessionSecret);
  if (!parsed || typeof parsed.nonce !== 'string' || !parsed.nonce) return null;
  if (Date.now() - parsed.issuedAt > GIS_NONCE_TTL_MS) return null;
  return parsed;
}

/**
 * Accepts each one-time code once. Clearing the cookie is not enough, because whoever copied it can
 * send it again.
 */
export async function consumeGisNonce(cookie: GisNonceCookie, config: PlatformConfig): Promise<boolean> {
  const db = await ensurePlatformSchema(config.databaseUrl);
  const now = new Date();
  const hash = sha256Hex(cookie.nonce);
  await db.delete(platformAuthChallenges).where(lt(platformAuthChallenges.expiresAt, now));
  const inserted = await db
    .insert(platformAuthChallenges)
    .values({
      id: `gis_${hash}`,
      stellarAddress: '',
      nonce: hash,
      message: '',
      purpose: 'google_nonce',
      expiresAt: new Date(cookie.issuedAt + KEEP_USED_NONCE_MS),
      consumedAt: now,
    })
    .onConflictDoNothing()
    .returning();
  return inserted.length > 0;
}

export async function verifyGoogleIdToken(
  idToken: string,
  config: PlatformConfig,
  opts: {
    expectedNonce?: string;
    keySet?: Parameters<typeof jwtVerify>[1];
  } = {},
): Promise<VerifiedGoogleIdentity> {
  if (!config.googleClientId) {
    throw new Error('GOOGLE_CLIENT_ID is not configured.');
  }

  const { payload } = await jwtVerify(idToken, opts.keySet ?? googleJwks, {
    issuer: ['https://accounts.google.com', 'accounts.google.com'],
    audience: config.googleClientId,
  });

  if (opts.expectedNonce !== undefined) {
    const tokenNonce = typeof payload.nonce === 'string' ? payload.nonce : '';
    const a = Buffer.from(tokenNonce, 'utf8');
    const b = Buffer.from(opts.expectedNonce, 'utf8');
    if (!tokenNonce || a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      throw new Error('Google ID token nonce mismatch.');
    }
  }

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

/** The page to open after signing in. Only pages of this site are accepted, and new accounts start at Programs. */
export function pageAfterSignIn(requested: string | null | undefined, isNewUser: boolean): string {
  if (isNewUser) return '/#/programs?welcome=1';
  return requested?.startsWith('/#/') ? requested : '/#/programs';
}

export function createGoogleOAuthStart(config: PlatformConfig, returnTo: string | null = null): {
  authUrl: string;
  signedStateCookie: string;
} {
  if (!config.googleClientId || !config.sessionSecret) {
    throw new Error('GOOGLE_CLIENT_ID and SESSION_SECRET are required for Google OAuth.');
  }

  const state = generateOpaqueToken(24);
  const codeVerifier = generateOpaqueToken(32);
  const nonce = generateOpaqueToken(24);
  const codeChallenge = pkceCodeChallenge(codeVerifier);

  const payload: OAuthStateCookie = {
    state,
    codeVerifier,
    nonce,
    returnTo: pageAfterSignIn(returnTo, false),
    issuedAt: Date.now(),
  };

  const signedStateCookie = signPayload(JSON.stringify(payload), config.sessionSecret);

  const url = new URL(GOOGLE_AUTH_ENDPOINT);
  url.searchParams.set('client_id', config.googleClientId);
  url.searchParams.set('redirect_uri', buildGoogleRedirectUri(config));
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', 'openid email profile');
  url.searchParams.set('state', state);
  url.searchParams.set('nonce', nonce);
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
  if (parsed.state !== returnedState || !parsed.nonce) return null;
  // Expire OAuth state after 10 minutes
  if (Date.now() - parsed.issuedAt > 10 * 60 * 1000) return null;
  return parsed;
}

export async function exchangeGoogleCodeForIdentity(
  code: string,
  { codeVerifier, nonce }: Pick<OAuthStateCookie, 'codeVerifier' | 'nonce'>,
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

  return verifyGoogleIdToken(tokens.id_token, config, { expectedNonce: nonce });
}
