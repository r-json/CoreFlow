import type { PlatformConfig } from '../config.js';
import type { PlatformRole } from '../db/schema.js';
import { errorResponse } from '../http.js';
import { getAuthenticatedContext, type AuthenticatedContext } from './session.js';

/** Who may do what beyond their own account. Anything not listed here is refused. */
export const PERMISSIONS = {
  'overview:read': ['AUDITOR', 'ADMIN'],
  'users:read': ['AUDITOR', 'ADMIN'],
  'proof:export': ['AUDITOR', 'ADMIN'],
  'audit:read': ['AUDITOR', 'ADMIN'],
  'users:reveal_pii': ['ADMIN'],
  'users:retry_provisioning': ['ADMIN'],
  'users:set_status': ['ADMIN'],
  'users:set_role': ['ADMIN'],
  'sponsorship:pause': ['ADMIN'],
} as const satisfies Record<string, readonly PlatformRole[]>;

export type Permission = keyof typeof PERMISSIONS;

export function permissionsFor(role: PlatformRole): Permission[] {
  return (Object.keys(PERMISSIONS) as Permission[]).filter((permission) =>
    (PERMISSIONS[permission] as readonly PlatformRole[]).includes(role),
  );
}

export type PermissionCheck = ({ ok: true } & AuthenticatedContext) | { ok: false; response: Response };

/**
 * The gate for every admin action. Call it before looking anything up, so a refusal says nothing
 * about what exists. The role is read from the database on each request, never from the browser.
 */
export async function requirePermission(
  request: Request,
  permission: Permission,
  config: PlatformConfig,
): Promise<PermissionCheck> {
  const ctx = await getAuthenticatedContext(request, config);
  if (!ctx) {
    return { ok: false, response: errorResponse(401, 'UNAUTHENTICATED', 'Sign in to continue.') };
  }
  if (!permissionsFor(ctx.user.role).includes(permission)) {
    return { ok: false, response: errorResponse(403, 'FORBIDDEN', 'Your account does not have access to this.') };
  }
  return { ok: true, ...ctx };
}
