# ADR-004: Request checks and rate limits

**Status:** accepted and live since January 2027 (Testnet).

## Context

Every route that changes something needs the same basic protection, and server instances do not share memory.

## Decision

- Changes must come from CoreFlow's own pages: `Sec-Fetch-Site: same-origin`, or a matching `Origin` in older browsers.
- Bodies must be JSON, at most 8 KB (64 KB for drafts), with no unknown fields.
- Developer sign-in works only on a developer's own computer.
- Rate limits are counted in the database under a keyed hash, never an IP address or user ID. `RATE_LIMITS` changes them without new code.

## Alternatives

- **Redis:** another paid service.
- **Only the host's firewall:** the current plan allows one rule, and it cannot tell people apart.

## Consequences

- Periods are fixed, so up to twice a limit can pass around the moment one period ends.
- People on one Wi-Fi share the limit of 10 new accounts an hour. Raise it before a workshop.

## Undo

`RATE_LIMIT_MODE=record` counts without refusing anyone.
