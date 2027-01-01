# ADR-005: Admin API and Admin page

**Status:** accepted and live since January 2027 (Testnet).

## Context

Running the service needs a way to see problems, help people and check the log. The host's plan allows 12 server functions, and nine were in use.

## Decision

- One function, `api/admin/[resource].ts`, serves every admin address. The total stays at nine.
- Three pages: overview, accounts and security log. They load only when opened.
- Emails are masked. Finding someone by email needs the full address. Revealing one is limited, needs a fresh sign-in and is recorded.
- Role, status and pause changes ask for a confirmation that names the person and the effect.
- Spreadsheet exports turn formulas into plain text.
- Nobody, admins included, can export another person's key. There is no such address.

## Alternatives

- **One function per resource:** goes over the limit.
- **A separate admin site:** more to host and protect.

## Undo

Redeploy the previous version.
