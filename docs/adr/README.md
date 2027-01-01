# Architecture decision records

Each record says what was decided, why, what else was considered and how to undo it. They cover the CoreFlow platform: `api/`, `apps/workbench/` and the site settings.

| Record | Decision |
|---|---|
| [ADR-001](ADR-001-roles-status-and-first-admin.md) | Roles, account status and the first admin |
| [ADR-002](ADR-002-security-log.md) | A security log that outlives accounts |
| [ADR-003](ADR-003-sign-in-and-fresh-sign-in.md) | Sign-in boundaries and fresh sign-in |
| [ADR-004](ADR-004-request-checks-and-rate-limits.md) | Request checks and rate limits |
| [ADR-005](ADR-005-admin-api-and-console.md) | Admin API and Admin page |
| [ADR-006](ADR-006-browser-security-headers.md) | Browser security headers |
| [ADR-007](ADR-007-wallet-keys-and-erasure.md) | Wallet keys and erasure |
| [ADR-008](ADR-008-sponsor-treasury.md) | Protecting the sponsor treasury |
| [ADR-009](ADR-009-numbered-database-changes.md) | Numbered database changes |

## Stellar sources checked

Checked in Stellar's developer documentation and protocol repository, December 2026 to January 2027.

| Topic | What it says | Used in |
|---|---|---|
| [CAP-33, sponsored reserves](https://github.com/stellar/stellar-protocol/blob/master/core/cap-0033.md) | The sponsor carries two base reserves for a new account. An account that sponsors others cannot be merged | ADR-007, ADR-008 |
| Minimum balance | (2 + subentries + sponsoring - sponsored) x 0.5 XLM | ADR-008 |
| [SEP-53, signed messages](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0053.md) | Defines how to sign a message. Single use, expiry and the site name are the application's job | ADR-003 |
| [Error handling](https://developers.stellar.org/docs/data/apis/horizon/api-reference/errors/error-handling) | A `504` is not a failure. Check the ledger, then resend the same transaction | ADR-008 |
| Channel accounts guide | One transaction per source account per ledger | ADR-008 |
| Networks | Testnet is reset 2 to 4 times a year, with two weeks' notice | ADR-008 |
| [CAP-87](https://github.com/stellar/stellar-protocol/blob/master/core/cap-0087.md) and [quantum readiness](https://developers.stellar.org/docs/build/quantum-readiness) | Contracts can verify ML-DSA since Protocol 30. Support for `G...` accounts is planned and can change | Post-quantum lab |
