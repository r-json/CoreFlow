import { actOnAccount, listAccounts } from '../_lib/admin/accounts.js';
import { listSecurityEvents } from '../_lib/admin/log.js';
import { overview } from '../_lib/admin/overview.js';
import { exportOnboardingProof } from '../_lib/admin/proof.js';
import { actOnSponsorship } from '../_lib/admin/sponsorship.js';
import { getPlatformConfig, type PlatformConfig } from '../_lib/config.js';
import { errorResponse, logApiError, rejectCrossSite } from '../_lib/http.js';

type Handler = (request: Request, config: PlatformConfig) => Promise<Response>;

/** Every admin address. One file, because each file in api/ is a separate function on Vercel. */
const RESOURCES = new Map<string, { GET?: Handler; POST?: Handler }>([
  ['overview', { GET: overview }],
  ['users', { GET: listAccounts, POST: actOnAccount }],
  ['audit', { GET: listSecurityEvents }],
  ['onboarding-proof', { GET: exportOnboardingProof }],
  ['sponsorship', { POST: actOnSponsorship }],
]);

/** Each handler checks the caller's permission itself, before it looks anything up. */
async function handle(request: Request, method: 'GET' | 'POST'): Promise<Response> {
  const config = getPlatformConfig();
  const name = new URL(request.url).pathname.replace(/\/+$/, '').split('/').at(-1) ?? '';
  const resource = RESOURCES.get(name);
  if (!resource) return errorResponse(404, 'NOT_FOUND', 'There is nothing at this address.');
  const handler = resource[method];
  if (!handler) return errorResponse(405, 'METHOD_NOT_ALLOWED', 'This address does not accept that kind of request.');
  try {
    return await handler(request, config);
  } catch (err) {
    logApiError('admin_request_failed', err, { resource: name, method });
    return errorResponse(500, 'ADMIN_REQUEST_FAILED', 'Something went wrong on our side. Please try again.');
  }
}

export const GET = (request: Request): Promise<Response> => handle(request, 'GET');

export async function POST(request: Request): Promise<Response> {
  return rejectCrossSite(request, getPlatformConfig().appBaseUrl) ?? handle(request, 'POST');
}
