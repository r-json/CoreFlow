import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import {
  recordAuditEvent,
  sanitizeUserForClient,
  sanitizeWalletForClient,
} from '../_lib/auth/onboarding.js';
import { buildClearSessionCookie, getAuthenticatedContext } from '../_lib/auth/session.js';
import { getPlatformConfig } from '../_lib/config.js';
import { generateId, sha256Hex } from '../_lib/crypto/envelope.js';
import { ensurePlatformSchema } from '../_lib/db/client.js';
import {
  DEFAULT_CHECKLIST,
  platformAuditEvents,
  platformClaimDrafts,
  platformUsers,
  platformWallets,
} from '../_lib/db/schema.js';
import {
  errorResponse,
  jsonResponse,
  logApiError,
  logApiEvent,
  readJsonBody,
  rejectCrossSite,
} from '../_lib/http.js';
import { validateStellarAddress } from '../_lib/stellar/sponsor.js';

export async function GET(request: Request): Promise<Response> {
  const config = getPlatformConfig();
  try {
    const ctx = await getAuthenticatedContext(request, config);
    if (!ctx) return errorResponse(401, 'UNAUTHENTICATED', 'Sign in with Google to access your account.');

    const db = await ensurePlatformSchema(config.databaseUrl);
    const url = new URL(request.url);
    const isExport = url.searchParams.get('export') === '1';

    const [wallets, drafts, auditEvents] = await Promise.all([
      db
        .select()
        .from(platformWallets)
        .where(eq(platformWallets.userId, ctx.user.id))
        .orderBy(desc(platformWallets.isPrimary), desc(platformWallets.createdAt)),
      db
        .select()
        .from(platformClaimDrafts)
        .where(eq(platformClaimDrafts.userId, ctx.user.id))
        .orderBy(desc(platformClaimDrafts.updatedAt)),
      db
        .select()
        .from(platformAuditEvents)
        .where(eq(platformAuditEvents.userId, ctx.user.id))
        .orderBy(desc(platformAuditEvents.createdAt))
        .limit(50),
    ]);

    if (isExport) {
      await recordAuditEvent(ctx.user.id, 'DATA_EXPORTED', { draftCount: drafts.length }, config);
      const exportBundle = {
        exportedAt: new Date().toISOString(),
        schemaVersion: 'coreflow-data-export-v1',
        privacyNotice:
          'This archive contains all personal profile data, saved claim drafts, audit trail, and public Stellar identity proof records held by CoreFlow. Encrypted private seeds are excluded from standard JSON exports; use the confirmed Secret Key Export flow to transfer key custody.',
        profile: sanitizeUserForClient(ctx.user),
        wallets: wallets.map(sanitizeWalletForClient),
        claimDrafts: drafts.map((d) => ({
          id: d.id,
          title: d.title,
          scenarioPreset: d.scenarioPreset,
          claimTypeName: d.claimTypeName,
          subject: d.subject,
          payload: d.payload,
          payloadEncoding: d.payloadEncoding,
          replayMode: d.replayMode,
          contractId: d.contractId,
          network: d.network,
          lifetimeSeconds: d.lifetimeSeconds,
          notes: d.notes,
          createdAt: d.createdAt.toISOString(),
          updatedAt: d.updatedAt.toISOString(),
        })),
        auditEvents: auditEvents.map((e) => ({
          id: e.id,
          action: e.action,
          metadata: e.metadataJson,
          createdAt: e.createdAt.toISOString(),
        })),
      };
      return jsonResponse(exportBundle, {
        headers: {
          'Content-Disposition': `attachment; filename="coreflow-account-export-${ctx.user.id}.json"`,
        },
      });
    }

    return jsonResponse({
      ok: true,
      user: sanitizeUserForClient(ctx.user),
      wallets: wallets.map(sanitizeWalletForClient),
      auditEvents: auditEvents.map((e) => ({
        id: e.id,
        action: e.action,
        metadata: e.metadataJson,
        createdAt: e.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    logApiError('account_get_failed', err);
    return errorResponse(500, 'ACCOUNT_READ_FAILED', 'Unable to load account details.');
  }
}

const patchAccountSchema = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  handle: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9._-]{2,32}$/, 'Handle must be 2–32 characters (letters, numbers, ., _, -).')
    .nullable()
    .optional(),
  bio: z.string().trim().max(280).nullable().optional(),
  experienceMode: z.enum(['guided', 'pro']).optional(),
  preferredPreset: z.enum(['kyc', 'settlement', 'quote']).optional(),
  tutorialStep: z.number().int().min(0).max(5).optional(),
  tutorialCompleted: z.boolean().optional(),
  checklistPatch: z
    .object({
      viewedReceipt: z.boolean().optional(),
      triedGuidedCompose: z.boolean().optional(),
      ranAttackSim: z.boolean().optional(),
      savedDraft: z.boolean().optional(),
      exploredPq: z.boolean().optional(),
    })
    .strict()
    .optional(),
  linkExternalAddress: z.string().trim().min(56).max(56).optional(),
  unlinkExternalWalletId: z.string().trim().min(4).max(64).optional(),
}).strict();

export async function PATCH(request: Request): Promise<Response> {
  const config = getPlatformConfig();
  const refused = rejectCrossSite(request, config.appBaseUrl);
  if (refused) return refused;
  try {
    const ctx = await getAuthenticatedContext(request, config);
    if (!ctx) return errorResponse(401, 'UNAUTHENTICATED', 'Sign in with Google to update your account.');

    const body = await readJsonBody(request);
    if (!body.ok) return body.response;
    const parsed = patchAccountSchema.safeParse(body.value);
    if (!parsed.success) {
      return errorResponse(400, 'INVALID_ACCOUNT_PATCH', 'Invalid account update fields.', parsed.error.flatten());
    }

    const db = await ensurePlatformSchema(config.databaseUrl);
    const data = parsed.data;
    const updates: Partial<typeof platformUsers.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (data.displayName !== undefined) updates.displayName = data.displayName;
    if (data.handle !== undefined) updates.handle = data.handle;
    if (data.bio !== undefined) updates.bio = data.bio;
    if (data.experienceMode !== undefined) updates.experienceMode = data.experienceMode;
    if (data.preferredPreset !== undefined) updates.preferredPreset = data.preferredPreset;
    if (data.tutorialStep !== undefined) updates.tutorialStep = data.tutorialStep;
    if (data.tutorialCompleted !== undefined) {
      updates.tutorialCompletedAt = data.tutorialCompleted ? new Date() : null;
    }
    if (data.checklistPatch) {
      updates.checklistJson = {
        ...DEFAULT_CHECKLIST,
        ...(ctx.user.checklistJson ?? {}),
        ...data.checklistPatch,
      };
    }

    // Optional external Freighter/Varial/Soroban wallet link
    if (data.linkExternalAddress) {
      const check = validateStellarAddress(data.linkExternalAddress);
      if (!check.valid || !check.accountType) {
        return errorResponse(
          400,
          'INVALID_STELLAR_ADDRESS',
          'Address must be a valid Stellar G... public key or C... Soroban contract address.',
        );
      }
      const existingLinked = await db
        .select()
        .from(platformWallets)
        .where(and(eq(platformWallets.userId, ctx.user.id), eq(platformWallets.publicKey, data.linkExternalAddress)))
        .limit(1);

      if (!existingLinked[0]) {
        await db.insert(platformWallets).values({
          id: generateId('wal'),
          userId: ctx.user.id,
          accountType: check.accountType,
          // Only the address format was checked, so claim nothing about a contract's signers.
          keyScheme: 'ED25519',
          custodyMode: 'EXTERNAL_LINKED',
          publicKey: data.linkExternalAddress,
          publicKeyHash: sha256Hex(data.linkExternalAddress),
          pqLifecycleState: 'CLASSIC_ONLY',
          network: config.stellarNetwork,
          provisioningStatus: 'EXTERNAL',
          isPrimary: false,
        });
        await recordAuditEvent(
          ctx.user.id,
          'EXTERNAL_WALLET_LINKED',
          { publicKey: data.linkExternalAddress, accountType: check.accountType },
          config,
        );
      }
    }

    if (data.unlinkExternalWalletId) {
      await db
        .delete(platformWallets)
        .where(
          and(
            eq(platformWallets.id, data.unlinkExternalWalletId),
            eq(platformWallets.userId, ctx.user.id),
            eq(platformWallets.isPrimary, false),
          ),
        );
    }

    const [updatedUser] = await db
      .update(platformUsers)
      .set(updates)
      .where(eq(platformUsers.id, ctx.user.id))
      .returning();

    if (!updatedUser) {
      return errorResponse(404, 'USER_NOT_FOUND', 'Account not found.');
    }

    await recordAuditEvent(ctx.user.id, 'PROFILE_UPDATED', { fields: Object.keys(data) }, config);

    const wallets = await db
      .select()
      .from(platformWallets)
      .where(eq(platformWallets.userId, ctx.user.id))
      .orderBy(desc(platformWallets.isPrimary), desc(platformWallets.createdAt));

    return jsonResponse({
      ok: true,
      user: sanitizeUserForClient(updatedUser),
      wallets: wallets.map(sanitizeWalletForClient),
    });
  } catch (err) {
    logApiError('account_patch_failed', err);
    return errorResponse(500, 'ACCOUNT_UPDATE_FAILED', 'Unable to update account settings.');
  }
}

const deleteAccountSchema = z.object({
  confirmation: z.literal('DELETE'),
}).strict();

export async function DELETE(request: Request): Promise<Response> {
  const config = getPlatformConfig();
  const refused = rejectCrossSite(request, config.appBaseUrl);
  if (refused) return refused;
  try {
    const ctx = await getAuthenticatedContext(request, config);
    if (!ctx) return errorResponse(401, 'UNAUTHENTICATED', 'Sign in with Google to delete your account.');

    const body = await readJsonBody(request);
    if (!body.ok) return body.response;
    const parsed = deleteAccountSchema.safeParse(body.value);
    if (!parsed.success) {
      return errorResponse(
        400,
        'CONFIRMATION_REQUIRED',
        'To permanently delete your account and shred your embedded keys, send { "confirmation": "DELETE" }.',
      );
    }

    const db = await ensurePlatformSchema(config.databaseUrl);

    // Explicitly nullify encrypted seed blobs before cascading hard delete
    // so both DEK and ciphertext are overwritten/removed cleanly.
    await db
      .update(platformWallets)
      .set({ encryptedSeedBlob: null, keyVersion: null, updatedAt: new Date() })
      .where(eq(platformWallets.userId, ctx.user.id));

    await db.delete(platformUsers).where(eq(platformUsers.id, ctx.user.id));

    // Logs outlive the account, so this line must not say whose it was.
    logApiEvent('account_deleted_and_keys_shredded');

    return jsonResponse(
      {
        ok: true,
        deleted: true,
        notice:
          'Your profile, email, saved drafts, sessions, commitment salt, and encrypted Stellar keys have been permanently erased from CoreFlow. Because Stellar is an immutable public ledger, the anonymous signup transaction remains on-chain with no link back to your personal identity.',
      },
      { cookies: [buildClearSessionCookie(config, request)] },
    );
  } catch (err) {
    logApiError('account_delete_failed', err);
    return errorResponse(500, 'ACCOUNT_DELETE_FAILED', 'Unable to delete account.');
  }
}
