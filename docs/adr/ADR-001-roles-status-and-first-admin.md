# ADR-001: Roles, account status and the first admin

**Status:** accepted and live since January 2027 (Testnet).

## Context

CoreFlow needed a way to let reviewers look without acting, to stop an account at once, and to keep a history of who was given access. A list of emails in a setting can do none of these.

## Decision

- Three roles, stored on the user: **User** (default), **Auditor** (view only, masked details) and **Admin**. Status is separate: **Active** or **Suspended**.
- The server reads role and status from the database on every request. `requirePermission` guards every admin action, and an action without a declared permission is refused.
- While there is no active admin, the first verified Google sign-in from `ADMIN_PROOF_EMAILS` becomes one. After that, only the database decides.
- Admins cannot change their own role or status. The only active admin cannot delete their account. These checks and the change run as one database function under a lock.
- Suspending ends every session and refuses new sign-ins.
- Not signed in gets `401`. Signed in without permission gets `403`, decided before anything is looked up.
- The site hides what a role cannot do. That is a convenience, never the protection.

## Alternatives

- **Keep the email list:** no history and no suspension.
- **Put the role in the session token:** a former admin would keep access until the token expired.
- **Add a Super Admin:** useful only when several admins need someone above them.

## Consequences

- Suspended people cannot export their key. That is acceptable on Testnet and **must change before Mainnet**, because it would freeze someone's money.
- Two-person approval is not built yet.

## Undo

The columns are additions with defaults. Older code ignores them.
