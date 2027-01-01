import { StrKey } from '@stellar/stellar-sdk';
import { and, eq, gt, isNull, lt } from 'drizzle-orm';
import { z } from 'zod';
import { requestIdOf } from '../_lib/audit.js';
import {
  onboardOrLoginVarialUser,
  OnboardingError,
  recordAuditEvent,
  sanitizeUserForClient,
  sanitizeWalletForClient,
} from '../_lib/auth/onboarding.js';
import { createUserSession, getAuthenticatedContext, refreshSession } from '../_lib/auth/session.js';
import { getPlatformConfig } from '../_lib/config.js';
import {
  generateId,
  generateOpaqueToken,
  sha256Hex,
  signPayload,
  verifySep53Signature,
  verifySignedPayload,
} from '../_lib/crypto/envelope.js';
import { ensurePlatformSchema } from '../_lib/db/client.js';
import { platformAuthChallenges, platformWallets, type ChallengePurpose } from '../_lib/db/schema.js';
import {
  clientNetwork,
  errorResponse,
  isSecureOrigin,
  jsonResponse,
  logApiError,
  logApiEvent,
  parseCookies,
  readJsonBody,
  rejectCrossSite,
  serializeCookie,
  VARIAL_CHALLENGE_COOKIE_NAME,
} from '../_lib/http.js';
import { rejectOverLimit } from '../_lib/rate-limit.js';

const CHALLENGE_TTL_MS = 5 * 60 * 1000; // 5 minutes

const varialRequestSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('challenge'),
    address: z.string().trim().min(56).max(56),
    purpose: z.enum(['login', 'step_up', 'link_address']).default('login'),
  }).strict(),
  z.object({
    action: z.literal('verify'),
    address: z.string().trim().min(56).max(56),
    challengeId: z.string().trim().min(4).max(64),
    signedMessage: z.string().trim().min(60).max(256),
  }).strict(),
]);

/** Shown in the wallet, so people can see what they are signing for. */
const PURPOSE_TEXT: Record<Exclude<ChallengePurpose, 'google_nonce'>, string> = {
  login: 'Sign in',
  step_up: 'Confirm a sensitive action on your account',
  link_address: 'Link this address to the signed-in account',
};

function buildSep53ChallengeMessage(opts: {
  domain: string;
  address: string;
  purpose: string;
  nonce: string;
  network: string;
  issuedAt: string;
  expiresAt: string;
}): string {
  return [
    `${opts.domain} requests authentication via SEP-53.`,
    '',
    `Purpose: ${opts.purpose}`,
    `Account: ${opts.address}`,
    `Network: ${opts.network}`,
    `Nonce: ${opts.nonce}`,
    `Issued At: ${opts.issuedAt}`,
    `Expires At: ${opts.expiresAt}`,
    '',
    'Signing this message proves key ownership only. It does not authorize transfers or spend XLM.',
  ].join('\n');
}

export async function POST(request: Request): Promise<Response> {
  const config = getPlatformConfig();
  const refused = rejectCrossSite(request, config.appBaseUrl);
  if (refused) return refused;
  try {
    const json = await readJsonBody(request);
    if (!json.ok) return json.response;
    const parsed = varialRequestSchema.safeParse(json.value);
    if (!parsed.success) {
      return errorResponse(400, 'INVALID_VARIAL_AUTH_REQUEST', 'Invalid Varial authentication request.', parsed.error.flatten());
    }

    const body = parsed.data;
    if (!StrKey.isValidEd25519PublicKey(body.address)) {
      return errorResponse(400, 'INVALID_STELLAR_ADDRESS', 'Provide a valid Stellar G... public key from Varial.');
    }

    const limited = await rejectOverLimit(
      body.action === 'challenge' ? 'challenge' : 'sign_in',
      clientNetwork(request),
      config,
    );
    if (limited) return limited;

    const db = await ensurePlatformSchema(config.databaseUrl);
    const challengeCookie = (value: string, maxAgeMs: number) =>
      serializeCookie(VARIAL_CHALLENGE_COOKIE_NAME, value, {
        httpOnly: true,
        secure: isSecureOrigin(config.appBaseUrl, request),
        sameSite: 'Lax',
        path: '/',
        maxAge: maxAgeMs / 1000,
      });

    if (body.action === 'challenge') {
      const challengeId = generateId('chg');
      const nonce = generateOpaqueToken(18);
      const now = new Date();
      const expiresAt = new Date(now.getTime() + CHALLENGE_TTL_MS);
      const domain = new URL(config.appBaseUrl).host;
      const message = buildSep53ChallengeMessage({
        domain,
        address: body.address,
        purpose: PURPOSE_TEXT[body.purpose],
        nonce,
        network: config.stellarNetwork,
        issuedAt: now.toISOString(),
        expiresAt: expiresAt.toISOString(),
      });

      // Challenges are requested before sign-in, so nothing else bounds this table's growth.
      await db.delete(platformAuthChallenges).where(lt(platformAuthChallenges.expiresAt, now));
      await db.insert(platformAuthChallenges).values({
        id: challengeId,
        stellarAddress: body.address,
        nonce,
        message,
        purpose: body.purpose,
        expiresAt,
      });

      return jsonResponse(
        { ok: true, challengeId, message, expiresAt: expiresAt.toISOString() },
        { cookies: [challengeCookie(signPayload(JSON.stringify({ challengeId }), config.sessionSecret), CHALLENGE_TTL_MS)] },
      );
    }

    // action === 'verify'
    const now = new Date();
    // The challenge works only in the browser that asked for it, so nobody can be talked into
    // signing one that signs someone else in.
    const held = verifySignedPayload<{ challengeId: string }>(
      parseCookies(request)[VARIAL_CHALLENGE_COOKIE_NAME] ?? '',
      config.sessionSecret,
    );
    if (held?.challengeId !== body.challengeId) {
      return errorResponse(
        401,
        'CHALLENGE_INVALID_OR_EXPIRED',
        'Authentication challenge expired or already used. Request a fresh sign-in prompt.',
      );
    }
    const rows = await db
      .select()
      .from(platformAuthChallenges)
      .where(
        and(
          eq(platformAuthChallenges.id, body.challengeId),
          eq(platformAuthChallenges.stellarAddress, body.address),
          isNull(platformAuthChallenges.consumedAt),
          gt(platformAuthChallenges.expiresAt, now),
        ),
      )
      .limit(1);

    const challenge = rows[0];
    if (!challenge) {
      return errorResponse(
        401,
        'CHALLENGE_INVALID_OR_EXPIRED',
        'Authentication challenge expired or already used. Request a fresh sign-in prompt.',
      );
    }

    // Atomically mark consumed before verification result to block concurrent replay races
    const consumed = await db
      .update(platformAuthChallenges)
      .set({ consumedAt: now })
      .where(and(eq(platformAuthChallenges.id, challenge.id), isNull(platformAuthChallenges.consumedAt)))
      .returning();

    if (!consumed[0]) {
      return errorResponse(401, 'CHALLENGE_ALREADY_USED', 'Authentication challenge was already consumed.');
    }

    const verified = verifySep53Signature(challenge.message, body.signedMessage, body.address);
    if (!verified) {
      return errorResponse(401, 'INVALID_SEP53_SIGNATURE', 'SEP-53 signature verification failed for this Stellar address.');
    }
    const clearChallenge = challengeCookie('', 0);

    if (challenge.purpose !== 'login') {
      const ctx = await getAuthenticatedContext(request, config);
      if (!ctx) return errorResponse(401, 'UNAUTHENTICATED', 'Your session ended. Please sign in again.');

      if (challenge.purpose === 'step_up') {
        if (ctx.user.authProvider !== 'varial' || ctx.user.primaryStellarAddress !== body.address) {
          return errorResponse(
            403,
            'DIFFERENT_ACCOUNT',
            'That is a different wallet address. Use the one you signed in with.',
          );
        }
        const refreshed = await refreshSession(ctx.session, request, config);
        if (!refreshed) return errorResponse(401, 'UNAUTHENTICATED', 'Your session ended. Please sign in again.');
        return jsonResponse({ ok: true }, { cookies: [clearChallenge, refreshed] });
      }

      const [existing] = await db
        .select()
        .from(platformWallets)
        .where(and(eq(platformWallets.userId, ctx.user.id), eq(platformWallets.publicKey, body.address)))
        .limit(1);
      const [linked] = existing
        ? []
        : await db
            .insert(platformWallets)
            .values({
              // Derived from both, so two requests at once still add it once.
              id: `wal_${sha256Hex(`linked:${ctx.user.id}:${body.address}`).slice(0, 24)}`,
              userId: ctx.user.id,
              accountType: 'CLASSIC_G',
              keyScheme: 'ED25519',
              custodyMode: 'EXTERNAL_LINKED',
              publicKey: body.address,
              publicKeyHash: sha256Hex(body.address),
              pqLifecycleState: 'CLASSIC_ONLY',
              network: config.stellarNetwork,
              provisioningStatus: 'EXTERNAL',
              isPrimary: false,
            })
            .onConflictDoNothing()
            .returning();
      if (linked) {
        await recordAuditEvent(
          ctx.user.id,
          'EXTERNAL_WALLET_LINKED',
          { publicKey: body.address, accountType: 'CLASSIC_G' },
          config,
        );
      }
      return jsonResponse({ ok: true, alreadyLinked: !linked }, { cookies: [clearChallenge] });
    }

    const { user, primaryWallet, isNewUser } = await onboardOrLoginVarialUser(
      body.address,
      config,
      undefined,
      requestIdOf(request),
      clientNetwork(request),
    );
    const { cookieHeader } = await createUserSession(user.id, request, config);

    logApiEvent('varial_sep53_auth_completed', {
      userId: user.id,
      publicKey: body.address,
      isNewUser,
      provisioningStatus: primaryWallet.provisioningStatus,
      txHash: primaryWallet.signupTxHash,
    });

    return jsonResponse(
      {
        ok: true,
        authenticated: true,
        isNewUser,
        user: sanitizeUserForClient(user),
        wallet: sanitizeWalletForClient(primaryWallet),
      },
      { cookies: [clearChallenge, cookieHeader] },
    );
  } catch (err) {
    if (err instanceof OnboardingError) {
      return jsonResponse(
        { ok: false, error: { code: err.code, message: err.message } },
        {
          status: err.status,
          ...(err.retryAfter ? { headers: { 'Retry-After': String(err.retryAfter) } } : {}),
        },
      );
    }
    logApiError('varial_auth_failed', err);
    return errorResponse(500, 'VARIAL_AUTH_FAILED', 'Unable to complete Varial authentication.');
  }
}
