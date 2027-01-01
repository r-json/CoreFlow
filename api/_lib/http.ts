import { isIP } from 'node:net';

export interface CookieOptions {
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: 'Lax' | 'Strict' | 'None';
  path?: string;
  maxAge?: number;
}

export const SESSION_COOKIE_NAME = 'cf_session';
export const OAUTH_STATE_COOKIE_NAME = 'cf_oauth_state';
export const GIS_NONCE_COOKIE_NAME = 'cf_gis_nonce';
export const VARIAL_CHALLENGE_COOKIE_NAME = 'cf_varial_challenge';

export function serializeCookie(name: string, value: string, opts: CookieOptions = {}): string {
  const parts = [`${name}=${encodeURIComponent(value)}`];
  parts.push(`Path=${opts.path ?? '/'}`);
  if (opts.maxAge !== undefined) parts.push(`Max-Age=${Math.max(0, Math.floor(opts.maxAge))}`);
  if (opts.httpOnly !== false) parts.push('HttpOnly');
  if (opts.secure) parts.push('Secure');
  parts.push(`SameSite=${opts.sameSite ?? 'Lax'}`);
  return parts.join('; ');
}

export function parseCookies(request: Request): Record<string, string> {
  const header = request.headers.get('cookie') ?? '';
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

export function isSecureOrigin(baseUrl: string, request?: Request): boolean {
  if (baseUrl.startsWith('https://')) return true;
  const proto = request?.headers.get('x-forwarded-proto');
  return proto === 'https';
}

export function jsonResponse(
  body: unknown,
  init: { status?: number; headers?: Record<string, string>; cookies?: string[] } = {},
): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store, max-age=0',
    ...init.headers,
  });
  for (const cookie of init.cookies ?? []) {
    headers.append('Set-Cookie', cookie);
  }
  return new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers,
  });
}

export function errorResponse(status: number, code: string, message: string, details?: unknown): Response {
  return jsonResponse({ ok: false, error: { code, message, ...(details ? { details } : {}) } }, { status });
}

/**
 * Refuses requests that change something unless they come from our own pages.
 *
 * Every current browser sends Sec-Fetch-Site and page scripts cannot change it. Older browsers
 * still send Origin on these methods. A request with neither is refused, because we cannot tell
 * where it came from. The request's own origin is accepted so preview deployments keep working.
 */
export function rejectCrossSite(request: Request, appBaseUrl: string): Response | null {
  const fetchSite = request.headers.get('sec-fetch-site');
  const origin = request.headers.get('origin');
  const sameOrigin = fetchSite
    ? fetchSite === 'same-origin'
    : origin !== null && (origin === originOf(appBaseUrl) || origin === originOf(request.url));
  return sameOrigin
    ? null
    : errorResponse(403, 'CROSS_SITE_REQUEST', 'This request must come from the CoreFlow site. Reload the page and try again.');
}

function originOf(url: string): string | null {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

/** Large enough for every form except claim drafts, which pass their own limit. */
const DEFAULT_MAX_BODY_BYTES = 8 * 1024;

export type JsonBody = { ok: true; value: unknown } | { ok: false; response: Response };

/**
 * Reads a JSON body, stopping as soon as it passes the limit. Missing or malformed JSON comes back
 * as null, so each route's schema answers with its own message.
 */
export async function readJsonBody(request: Request, maxBytes = DEFAULT_MAX_BODY_BYTES): Promise<JsonBody> {
  const mediaType = request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
  if (mediaType !== 'application/json') {
    return { ok: false, response: errorResponse(415, 'JSON_REQUIRED', 'Send this request as application/json.') };
  }
  const tooLarge = (): JsonBody => ({
    ok: false,
    response: errorResponse(413, 'REQUEST_TOO_LARGE', 'This request is too large.'),
  });
  if (Number(request.headers.get('content-length') ?? 0) > maxBytes) return tooLarge();
  if (!request.body) return { ok: true, value: null };

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel().catch(() => undefined);
      return tooLarge();
    }
    chunks.push(value);
  }
  try {
    return { ok: true, value: JSON.parse(Buffer.concat(chunks).toString('utf8')) };
  } catch {
    return { ok: true, value: null };
  }
}

export function redirectResponse(location: string, cookies: string[] = []): Response {
  const headers = new Headers({
    Location: location,
    'Cache-Control': 'no-store, max-age=0',
  });
  for (const cookie of cookies) {
    headers.append('Set-Cookie', cookie);
  }
  return new Response(null, { status: 302, headers });
}

export function extractIpPrefix(request: Request): string {
  const raw = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '';
  if (!raw) return 'unknown';
  if (raw.includes('.')) {
    const octets = raw.split('.');
    return octets.length === 4 ? `${octets[0]}.${octets[1]}.${octets[2]}.0/24` : 'ipv4';
  }
  if (raw.includes(':')) {
    return `${raw.split(':').slice(0, 3).join(':')}::/48`;
  }
  return 'unknown';
}

/**
 * Who to count a request against before anyone is signed in. The host sets x-forwarded-for itself,
 * so visitors cannot fake it. An IPv6 user holds a whole /64, so those count as one.
 */
export function clientNetwork(request: Request): string {
  const ip = (request.headers.get('x-forwarded-for')?.split(',')[0] ?? '').trim().toLowerCase();
  const mapped = ip.startsWith('::ffff:') ? ip.slice('::ffff:'.length) : ip;
  if (isIP(mapped) === 4) return mapped;
  if (isIP(ip) !== 6) return 'unknown';
  const [head = '', tail] = ip.split('::');
  const before = head ? head.split(':') : [];
  const after = tail ? tail.split(':') : [];
  const zeros = Array<string>(Math.max(0, 8 - before.length - after.length)).fill('0');
  const network = [...before, ...zeros, ...after].slice(0, 4).map((part) => Number.parseInt(part, 16).toString(16));
  return `${network.join(':')}::/64`;
}

/** Drizzle appends every bound value (emails, encrypted seeds, salts) to its query errors. */
export function redactDbParams(message: string): string {
  return message.replace(/\nparams:[\s\S]*$/, '\nparams: [redacted]');
}

export function logApiEvent(event: string, meta: Record<string, unknown> = {}): void {
  console.info(JSON.stringify({ ts: new Date().toISOString(), level: 'info', event, ...meta }));
}

export function logApiError(event: string, err: unknown, meta: Record<string, unknown> = {}): void {
  const message = redactDbParams(err instanceof Error ? err.message : String(err));
  console.error(JSON.stringify({ ts: new Date().toISOString(), level: 'error', event, message, ...meta }));
}
