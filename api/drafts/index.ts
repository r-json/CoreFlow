import { and, count, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { recordAuditEvent } from '../_lib/auth/onboarding.js';
import { getAuthenticatedContext } from '../_lib/auth/session.js';
import { getPlatformConfig } from '../_lib/config.js';
import { generateId } from '../_lib/crypto/envelope.js';
import { ensurePlatformSchema } from '../_lib/db/client.js';
import {
  DEFAULT_CHECKLIST,
  platformClaimDrafts,
  platformUsers,
  type PlatformClaimDraft,
} from '../_lib/db/schema.js';
import { errorResponse, jsonResponse, logApiError, readJsonBody, rejectCrossSite } from '../_lib/http.js';
import { rejectOverLimit } from '../_lib/rate-limit.js';

const MAX_DRAFTS = 100;
/** A 4,000-character payload can take six bytes per character once escaped as JSON. */
const MAX_DRAFT_BODY_BYTES = 64 * 1024;

function serializeDraft(d: PlatformClaimDraft) {
  return {
    id: d.id,
    title: d.title,
    scenarioPreset: d.scenarioPreset ?? null,
    claimTypeName: d.claimTypeName,
    subject: d.subject,
    payload: d.payload,
    payloadEncoding: d.payloadEncoding,
    replayMode: d.replayMode,
    contractId: d.contractId,
    network: d.network,
    lifetimeSeconds: d.lifetimeSeconds,
    notes: d.notes ?? null,
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
  };
}

export async function GET(request: Request): Promise<Response> {
  const config = getPlatformConfig();
  try {
    const ctx = await getAuthenticatedContext(request, config);
    if (!ctx) return errorResponse(401, 'UNAUTHENTICATED', 'Sign in with Google to access saved drafts.');

    const db = await ensurePlatformSchema(config.databaseUrl);
    const drafts = await db
      .select()
      .from(platformClaimDrafts)
      .where(eq(platformClaimDrafts.userId, ctx.user.id))
      .orderBy(desc(platformClaimDrafts.updatedAt));

    return jsonResponse({ ok: true, drafts: drafts.map(serializeDraft) });
  } catch (err) {
    logApiError('drafts_list_failed', err);
    return errorResponse(500, 'DRAFTS_LIST_FAILED', 'Unable to load saved drafts.');
  }
}

const createDraftSchema = z.object({
  title: z.string().trim().min(1).max(120),
  scenarioPreset: z.enum(['kyc', 'settlement', 'quote']).nullable().optional(),
  claimTypeName: z.string().trim().min(1).max(160),
  subject: z.string().trim().min(1).max(200),
  payload: z.string().max(4000),
  payloadEncoding: z.enum(['raw', 'xdr']).default('raw'),
  replayMode: z.enum(['unique-id', 'sequence']).default('unique-id'),
  contractId: z.string().trim().min(56).max(56),
  network: z.enum(['testnet', 'mainnet', 'futurenet', 'custom']).default('testnet'),
  lifetimeSeconds: z.number().int().min(1).max(31_536_000).default(900),
  notes: z.string().trim().max(500).nullable().optional(),
}).strict();

export async function POST(request: Request): Promise<Response> {
  const config = getPlatformConfig();
  const refused = rejectCrossSite(request, config.appBaseUrl);
  if (refused) return refused;
  try {
    const ctx = await getAuthenticatedContext(request, config);
    if (!ctx) return errorResponse(401, 'UNAUTHENTICATED', 'Sign in with Google to save claim drafts.');

    const body = await readJsonBody(request, MAX_DRAFT_BODY_BYTES);
    if (!body.ok) return body.response;
    const parsed = createDraftSchema.safeParse(body.value);
    if (!parsed.success) {
      return errorResponse(400, 'INVALID_DRAFT', 'Invalid draft payload.', parsed.error.flatten());
    }

    const limited = await rejectOverLimit('save_draft', ctx.user.id, config);
    if (limited) return limited;

    const db = await ensurePlatformSchema(config.databaseUrl);
    const [stored] = await db
      .select({ total: count() })
      .from(platformClaimDrafts)
      .where(eq(platformClaimDrafts.userId, ctx.user.id));
    if ((stored?.total ?? 0) >= MAX_DRAFTS) {
      return errorResponse(
        409,
        'DRAFT_LIMIT_REACHED',
        `You have ${MAX_DRAFTS} saved drafts, which is the most an account can keep. Delete one to save another.`,
      );
    }

    const [created] = await db
      .insert(platformClaimDrafts)
      .values({
        id: generateId('drf'),
        userId: ctx.user.id,
        title: parsed.data.title,
        scenarioPreset: parsed.data.scenarioPreset ?? null,
        claimTypeName: parsed.data.claimTypeName,
        subject: parsed.data.subject,
        payload: parsed.data.payload,
        payloadEncoding: parsed.data.payloadEncoding,
        replayMode: parsed.data.replayMode,
        contractId: parsed.data.contractId,
        network: parsed.data.network,
        lifetimeSeconds: parsed.data.lifetimeSeconds,
        notes: parsed.data.notes ?? null,
      })
      .returning();

    if (!created) return errorResponse(500, 'DRAFT_CREATE_FAILED', 'Failed to save draft.');

    await db
      .update(platformUsers)
      .set({
        checklistJson: { ...DEFAULT_CHECKLIST, ...(ctx.user.checklistJson ?? {}), savedDraft: true },
        updatedAt: new Date(),
      })
      .where(eq(platformUsers.id, ctx.user.id));

    await recordAuditEvent(ctx.user.id, 'DRAFT_SAVED', { draftId: created.id, title: created.title }, config);

    return jsonResponse({ ok: true, draft: serializeDraft(created) }, { status: 201 });
  } catch (err) {
    logApiError('drafts_create_failed', err);
    return errorResponse(500, 'DRAFT_CREATE_FAILED', 'Unable to save draft.');
  }
}

const patchDraftSchema = z.object({
  id: z.string().trim().min(4).max(64),
  title: z.string().trim().min(1).max(120).optional(),
  claimTypeName: z.string().trim().min(1).max(160).optional(),
  subject: z.string().trim().min(1).max(200).optional(),
  payload: z.string().max(4000).optional(),
  payloadEncoding: z.enum(['raw', 'xdr']).optional(),
  replayMode: z.enum(['unique-id', 'sequence']).optional(),
  contractId: z.string().trim().min(56).max(56).optional(),
  lifetimeSeconds: z.number().int().min(1).max(31_536_000).optional(),
  notes: z.string().trim().max(500).nullable().optional(),
}).strict();

export async function PATCH(request: Request): Promise<Response> {
  const config = getPlatformConfig();
  const refused = rejectCrossSite(request, config.appBaseUrl);
  if (refused) return refused;
  try {
    const ctx = await getAuthenticatedContext(request, config);
    if (!ctx) return errorResponse(401, 'UNAUTHENTICATED', 'Sign in with Google to edit saved drafts.');

    const body = await readJsonBody(request, MAX_DRAFT_BODY_BYTES);
    if (!body.ok) return body.response;
    const parsed = patchDraftSchema.safeParse(body.value);
    if (!parsed.success) {
      return errorResponse(400, 'INVALID_DRAFT_PATCH', 'Invalid draft update payload.', parsed.error.flatten());
    }

    const db = await ensurePlatformSchema(config.databaseUrl);
    const { id, ...fields } = parsed.data;
    const [updated] = await db
      .update(platformClaimDrafts)
      .set({ ...fields, updatedAt: new Date() })
      .where(and(eq(platformClaimDrafts.id, id), eq(platformClaimDrafts.userId, ctx.user.id)))
      .returning();

    if (!updated) return errorResponse(404, 'DRAFT_NOT_FOUND', 'Draft not found.');
    return jsonResponse({ ok: true, draft: serializeDraft(updated) });
  } catch (err) {
    logApiError('drafts_patch_failed', err);
    return errorResponse(500, 'DRAFT_UPDATE_FAILED', 'Unable to update draft.');
  }
}

const deleteDraftSchema = z.object({ id: z.string().trim().min(1).max(64) }).strict();

export async function DELETE(request: Request): Promise<Response> {
  const config = getPlatformConfig();
  const refused = rejectCrossSite(request, config.appBaseUrl);
  if (refused) return refused;
  try {
    const ctx = await getAuthenticatedContext(request, config);
    if (!ctx) return errorResponse(401, 'UNAUTHENTICATED', 'Sign in with Google to delete saved drafts.');

    const url = new URL(request.url);
    const queryId = url.searchParams.get('id');
    let draftId = queryId?.trim() ?? '';
    if (!draftId) {
      const body = await readJsonBody(request);
      if (!body.ok) return body.response;
      const parsed = deleteDraftSchema.safeParse(body.value);
      if (parsed.success) draftId = parsed.data.id;
    }

    if (!draftId) {
      return errorResponse(400, 'MISSING_DRAFT_ID', 'Provide draft id as ?id=... or in JSON body.');
    }

    const db = await ensurePlatformSchema(config.databaseUrl);
    const deleted = await db
      .delete(platformClaimDrafts)
      .where(and(eq(platformClaimDrafts.id, draftId), eq(platformClaimDrafts.userId, ctx.user.id)))
      .returning();

    if (!deleted[0]) return errorResponse(404, 'DRAFT_NOT_FOUND', 'Draft not found.');
    return jsonResponse({ ok: true, deletedId: draftId });
  } catch (err) {
    logApiError('drafts_delete_failed', err);
    return errorResponse(500, 'DRAFT_DELETE_FAILED', 'Unable to delete draft.');
  }
}
