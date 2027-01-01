import { StrKey } from '@stellar/stellar-sdk';
import { and, eq, gt, isNull, lt } from 'drizzle-orm';
import { z } from 'zod';
import { requestIdOf } from '../_lib/audit.js';
import {
  onboardOrLoginVarialUser,
  OnboardingError,
  sanitizeUserForClient,
  sanitizeWalletForClient,
} from '../_lib/auth/onboarding.js';
import { createUserSession } from '../_lib/auth/session.js';
import { getPlatformConfig } from '../_lib/config.js';
import { generateId, generateOpaqueToken, verifySep53Signature } from '../_lib/crypto/envelope.js';
import { ensurePlatformSchema } from '../_lib/db/client.js';
import { platformAuthChallenges } from '../_lib/db/schema.js';
import {
  errorResponse,
  jsonResponse,
  logApiError,
  logApiEvent,
  readJsonBody,
  rejectCrossSite,
} from '../_lib/http.js';

const CHALLENGE_TTL_MS = 5 * 60 * 1000; // 5 minutes

const varialRequestSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('challenge'),
    address: z.string().trim().min(56).max(56),
  }).strict(),
  z.object({
    action: z.literal('verify'),
    address: z.string().trim().min(56).max(56),
    challengeId: z.string().trim().min(4).max(64),
    signedMessage: z.string().trim().min(60).max(256),
  }).strict(),
]);

function buildSep53ChallengeMessage(opts: {
  domain: string;
  address: string;
  nonce: string;
  network: string;
  issuedAt: string;
  expiresAt: string;
}): string {
  return [
    `${opts.domain} requests authentication via SEP-53.`,
    '',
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

    const db = await ensurePlatformSchema(config.databaseUrl);

    if (body.action === 'challenge') {
      const challengeId = generateId('chg');
      const nonce = generateOpaqueToken(18);
      const now = new Date();
      const expiresAt = new Date(now.getTime() + CHALLENGE_TTL_MS);
      const domain = new URL(config.appBaseUrl).host;
      const message = buildSep53ChallengeMessage({
        domain,
        address: body.address,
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
        expiresAt,
      });

      return jsonResponse({
        ok: true,
        challengeId,
        message,
        expiresAt: expiresAt.toISOString(),
      });
    }

    // action === 'verify'
    const now = new Date();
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

    const { user, primaryWallet, isNewUser } = await onboardOrLoginVarialUser(
      body.address,
      config,
      undefined,
      requestIdOf(request),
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
      { cookies: [cookieHeader] },
    );
  } catch (err) {
    if (err instanceof OnboardingError) return errorResponse(err.status, err.code, err.message);
    logApiError('varial_auth_failed', err);
    return errorResponse(500, 'VARIAL_AUTH_FAILED', 'Unable to complete Varial authentication.');
  }
}
