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
