import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { recordSecurityEvent, requestIdOf } from '../_lib/audit.js';
import {
  provisionSponsoredAccountForWallet,
  recordAuditEvent,
  sanitizeWalletForClient,
} from '../_lib/auth/onboarding.js';
import {
  consumeFreshSignIn,
  freshSignInRequired,
  getAuthenticatedContext,
  isFreshSignIn,
  revokeOtherSessions,
} from '../_lib/auth/session.js';
import { getPlatformConfig } from '../_lib/config.js';
import { generateId } from '../_lib/crypto/envelope.js';
import { openWalletSeed } from '../_lib/crypto/wallet-key.js';
import { ensurePlatformSchema } from '../_lib/db/client.js';
import { DEFAULT_CHECKLIST, platformUsers, platformWallets } from '../_lib/db/schema.js';
import {
  errorResponse,
  jsonResponse,
  logApiError,
  logApiEvent,
  readJsonBody,
  rejectCrossSite,
} from '../_lib/http.js';
import { rejectOverLimit } from '../_lib/rate-limit.js';
import { keypairFromRawSeed } from '../_lib/stellar/sponsor.js';

const walletActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('export_secret'),
    acknowledgeCustodyRisk: z.literal(true),
  }).strict(),
  z.object({
    action: z.literal('retry_sponsor'),
  }).strict(),
  z.object({
    action: z.literal('register_pq_preview'),
    keyScheme: z.enum(['ML_DSA_65', 'ML_DSA_87']),
    publicKeyHash: z.string().regex(/^[0-9a-fA-F]{64}$/, 'publicKeyHash must be a 64-char SHA-256 hex digest.'),
    mlDsaContext: z.string().max(255).default('coreflow-pq/v1'),
    testedSignatureInBrowser: z.boolean().default(false),
  }).strict(),
  z.object({
    action: z.literal('revoke_other_sessions'),
  }).strict(),
]);

export async function POST(request: Request): Promise<Response> {
  const config = getPlatformConfig();
  const refused = rejectCrossSite(request, config.appBaseUrl);
  if (refused) return refused;
  try {
    const ctx = await getAuthenticatedContext(request, config);
    if (!ctx) return errorResponse(401, 'UNAUTHENTICATED', 'Sign in with Google to manage wallet security.');

    const json = await readJsonBody(request);
    if (!json.ok) return json.response;
    const parsed = walletActionSchema.safeParse(json.value);
    if (!parsed.success) {
      return errorResponse(400, 'INVALID_WALLET_ACTION', 'Invalid wallet action payload.', parsed.error.flatten());
    }

    const db = await ensurePlatformSchema(config.databaseUrl);
    const body = parsed.data;

    if (body.action === 'revoke_other_sessions') {
      const revokedCount = await revokeOtherSessions(ctx.user.id, ctx.session.id, config);
      await recordAuditEvent(ctx.user.id, 'SESSIONS_REVOKED', { revokedCount }, config);
      return jsonResponse({ ok: true, revokedCount });
    }

    if (body.action === 'export_secret') {
      const [primary] = await db
        .select()
        .from(platformWallets)
        .where(and(eq(platformWallets.userId, ctx.user.id), eq(platformWallets.isPrimary, true)))
        .limit(1);

      if (!primary || !primary.encryptedSeedBlob) {
        return errorResponse(404, 'WALLET_SECRET_UNAVAILABLE', 'No embedded encrypted Stellar key is stored for this account.');
      }

      // Checked first so being asked to sign in again does not count as an export, then used up in
      // one step so two requests at once cannot both pass.
      if (!isFreshSignIn(ctx.session)) return freshSignInRequired();
      const limited = await rejectOverLimit('export_key', ctx.user.id, config);
      if (limited) return limited;
      if (!(await consumeFreshSignIn(ctx.session, config))) return freshSignInRequired();

      const aad = `${primary.userId}:${primary.publicKey}`;
      const rawSeed = openWalletSeed(primary.encryptedSeedBlob, aad, config);
      const kp = keypairFromRawSeed(rawSeed);
      const secretSeed = kp.secret();
      rawSeed.fill(0);

      await recordSecurityEvent(
        {
          action: 'wallet.key_exported',
          outcome: 'ALLOWED',
          actor: ctx.user,
          target: ctx.user,
          requestId: requestIdOf(request),
          metadata: { network: primary.network },
        },
        config,
      );
      await recordAuditEvent(
        ctx.user.id,
        'SECRET_KEY_EXPORTED',
        { publicKey: primary.publicKey, network: primary.network },
        config,
      );
      logApiEvent('wallet_secret_exported', { userId: ctx.user.id, publicKey: primary.publicKey });

      return jsonResponse({
        ok: true,
        publicKey: primary.publicKey,
        secretKey: secretSeed,
        network: primary.network,
        warning:
          'Anyone holding this S... secret key has full control of your Stellar account. Store it in a password manager or import it into Freighter/Varial and never share it.',
      });
    }

    if (body.action === 'retry_sponsor') {
      const limited = await rejectOverLimit('retry_sponsorship', ctx.user.id, config);
      if (limited) return limited;
      const [primary] = await db
        .select()
        .from(platformWallets)
        .where(and(eq(platformWallets.userId, ctx.user.id), eq(platformWallets.isPrimary, true)))
        .limit(1);

      if (!primary) {
        return errorResponse(404, 'PRIMARY_WALLET_NOT_FOUND', 'Primary wallet not found.');
      }
      const updated = await provisionSponsoredAccountForWallet(primary, config);
      return jsonResponse({ ok: true, wallet: sanitizeWalletForClient(updated) });
    }

    // action === 'register_pq_preview'
    // Enforces stellar-post-quantum Pitfall #5 ("add -> test -> tighten", never locking out classic account)
    // and OpenZeppelin / CAP-87 32-byte key_data SHA-256 hash storage pattern.
    const lifecycleState = body.testedSignatureInBrowser ? 'PQ_TESTED' : 'PQ_SIGNER_ADDED';
    const existingPq = await db
      .select()
      .from(platformWallets)
      .where(
        and(
          eq(platformWallets.userId, ctx.user.id),
          eq(platformWallets.custodyMode, 'CLIENT_SANDBOX_PQ'),
        ),
      )
      .limit(1);

    let savedPq;
    if (existingPq[0]) {
      const [updated] = await db
        .update(platformWallets)
        .set({
          keyScheme: body.keyScheme,
          publicKey: `pq:${body.keyScheme.toLowerCase()}:${body.publicKeyHash.slice(0, 24)}`,
          publicKeyHash: body.publicKeyHash.toLowerCase(),
          mlDsaContext: body.mlDsaContext,
          pqLifecycleState: lifecycleState,
          updatedAt: new Date(),
        })
        .where(eq(platformWallets.id, existingPq[0].id))
        .returning();
      savedPq = updated;
    } else {
      const [inserted] = await db
        .insert(platformWallets)
        .values({
          id: generateId('wal'),
          userId: ctx.user.id,
          accountType: 'SOROBAN_SMART_C',
          keyScheme: body.keyScheme,
          custodyMode: 'CLIENT_SANDBOX_PQ',
          publicKey: `pq:${body.keyScheme.toLowerCase()}:${body.publicKeyHash.slice(0, 24)}`,
          publicKeyHash: body.publicKeyHash.toLowerCase(),
          mlDsaContext: body.mlDsaContext,
          pqLifecycleState: lifecycleState,
          network: config.stellarNetwork,
          provisioningStatus: 'EXTERNAL',
          isPrimary: false,
        })
        .returning();
      savedPq = inserted;
    }

    await db
      .update(platformUsers)
      .set({
        checklistJson: { ...DEFAULT_CHECKLIST, ...(ctx.user.checklistJson ?? {}), exploredPq: true },
        updatedAt: new Date(),
      })
      .where(eq(platformUsers.id, ctx.user.id));

    await recordAuditEvent(
      ctx.user.id,
      'PQ_KEY_REGISTERED',
      {
        keyScheme: body.keyScheme,
        publicKeyHash: body.publicKeyHash.toLowerCase(),
        mlDsaContext: body.mlDsaContext,
        pqLifecycleState: lifecycleState,
      },
      config,
    );

    const wallets = await db
      .select()
      .from(platformWallets)
      .where(eq(platformWallets.userId, ctx.user.id))
      .orderBy(desc(platformWallets.isPrimary), desc(platformWallets.createdAt));

    return jsonResponse({
      ok: true,
      pqWallet: savedPq ? sanitizeWalletForClient(savedPq) : null,
      wallets: wallets.map(sanitizeWalletForClient),
    });
  } catch (err) {
    logApiError('wallet_action_failed', err);
    return errorResponse(500, 'WALLET_ACTION_FAILED', 'Unable to process wallet security action.');
  }
}
