import { z } from 'zod';
import { requestIdOf } from '../audit.js';
import { requirePermission } from '../auth/permissions.js';
import type { PlatformConfig } from '../config.js';
import { errorResponse, jsonResponse, readJsonBody } from '../http.js';
import { rejectOverLimit } from '../rate-limit.js';
import { setSponsorshipPaused } from '../stellar/sponsorship.js';

const bodySchema = z.object({ action: z.enum(['pause', 'resume']) }).strict();

export async function actOnSponsorship(request: Request, config: PlatformConfig): Promise<Response> {
  const check = await requirePermission(request, 'sponsorship:pause', config);
  if (!check.ok) return check.response;
  const json = await readJsonBody(request);
  if (!json.ok) return json.response;
  const parsed = bodySchema.safeParse(json.value);
  if (!parsed.success) return errorResponse(400, 'INVALID_ADMIN_ACTION', 'This action is not valid.');
  const limited = await rejectOverLimit('admin_change', check.user.id, config);
  if (limited) return limited;
  const changed = await setSponsorshipPaused(parsed.data.action === 'pause', check.user, requestIdOf(request), config);
  return jsonResponse({ ok: true, changed });
}
