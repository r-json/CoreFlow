# Threat model

What could go wrong on the CoreFlow platform, what stops it, and what is still open. It covers `api/`, `apps/workbench/` and the site settings. The contract and claim format have their own [security model](../kit/security-model.md).

The letters are STRIDE: **S**poofing, **T**ampering, **R**epudiation, **I**nformation disclosure, **D**enial of service, **E**levation of privilege. "ASVS" is the matching chapter of the OWASP checklist, version 5.0. The mapping is our own. **CoreFlow has had no independent audit and runs on Stellar Testnet only.**

## What we protect

| What | Where it is | Who can reach it |
|---|---|---|
| Wallet keys of Google users | Database, encrypted | CoreFlow's server. This is custody |
| Keys of Varial users | The person's own wallet | Only that person |
| Sponsor treasury key | Vercel setting, or encrypted in the database | CoreFlow's server |
| Names and emails | Database | The person. Admins see one email at a time, and it is recorded |
| Security log | Database | Auditors and admins can read it. Nobody can edit it through CoreFlow |

## Threats and controls

Test files are in `api/__tests__/` unless another folder is given.

| ID | Threat | Kind | ASVS | What stops it | Proven by |
|---|---|---|---|---|---|
| T1 | A wallet key is used to enter a Google account | S, E | V6 | Each account keeps its sign-in method | `security-boundaries` |
| T2 | A forged or changed Google token | S | V9, V10 | Signature, audience, issuer, expiry and one-time code are checked | `envelope`, `onboarding-resilience` |
| T3 | A Google one-time code is used twice | S | V10 | The server accepts each once | `step-up` |
| T4 | A wallet sign-in message is used twice, or in another browser | S | V6 | Single use, short life, tied to the browser | `step-up` |
| T5 | A session is stolen or planted | S | V7 | Hashed token, HttpOnly cookie, new token after a fresh sign-in, idle and maximum times | `step-up` |
| T6 | A suspended person keeps working | E | V7, V8 | Sessions end at once, and status is read on every request | `rbac-matrix` |
| T7 | Developer sign-in on a public site | S, E | V13 | Works only on a developer's own computer | `security-boundaries` |
| T8 | One person reads another person's data | I | V8 | Every query is limited to the signed-in account | `isolation` |
| T9 | Someone without permission uses an admin action | E | V8 | One gate for every action, denied by default | `rbac-matrix`, `admin-api` |
| T10 | An admin changes themselves, or the last admin disappears | E, D | V8 | Checked with the change, under one lock | `rbac-matrix` |
| T11 | A shared secret or built-in email opens admin | E | V13 | Neither exists | `security-boundaries` |
| T12 | Answers reveal who has an account | I | V8 | Permission is checked before anything is looked up | `admin-api` |
| T13 | A copied database exposes wallet keys | I | V11, V14 | AES-256-GCM with a key kept outside the database | `envelope` |
| T14 | Changing a key locks people out | D | V11 | Earlier keys stay usable until every record has moved | `key-rotation` |
| T15 | An open session is used to copy a key | I | V7, V14 | Fresh sign-in for each export, a limit and a log entry | `step-up` |
| T16 | Erased data survives in backups | I | V14 | **Accepted.** The site says so, and backups expire | `wording` |
| T17 | Personal data reaches the ledger | I | V14 | Only a salted hash is written | `treasury` |
| T18 | Secrets or personal data reach the logs | I | V16 | Fixed list of fields, and database values are removed | `audit-log`, `security-boundaries` |
| T19 | An admin denies an action or edits history | R, T | V16 | Append-only, linked records. No record, no action | `audit-log` |
| T20 | Another site sends a request as the person | S, T | V3 | Changes must come from CoreFlow's own pages | `security-boundaries` |
| T21 | CoreFlow is shown inside a hostile page | T | V3 | Framing is refused | `apps/workbench/e2e/headers.spec.ts` |
| T22 | A script is injected into the site | T, I | V3 | React escapes text, and a content policy limits what can load | `apps/workbench/e2e/headers.spec.ts` |
| T23 | A spreadsheet export runs a formula | T | V1 | Formula cells become plain text | `security-boundaries` |
| T24 | Oversized or malformed requests | D | V2 | Size limits and strict fields | `security-boundaries` |
| T25 | Flooding of sign-in, exports or drafts | D | V2 | Rate limits in the database | `rate-limit` |
| T26 | The daily sign-up limit is passed or used up by one person | D | V2 | Counting and reserving in one step, half for wallets, a limit per network | `treasury`, `rate-limit` |
| T27 | Deleting accounts resets the limit | D | V2 | The count keeps no link to people and is not reduced | `onboarding-resilience` |
| T28 | Two treasury transactions collide, or one is sent twice | D | V2 | One at a time, saved first, same one sent again | `treasury` |
| T29 | The treasury runs out unnoticed | D | V16 | Warning, automatic pause and a health address to watch | `treasury`, `admin-api` |
| T30 | Mainnet is used by accident | T | V13 | A separate switch and separate keys are required | `treasury` |
| T31 | A Testnet reset removes accounts | D | V16 | **Partly.** The treasury recovers by itself when its key is stored by CoreFlow. Accounts need the runbook | `treasury` |
| T32 | A harmful package or a leaked build secret | T, E | V15 | Lockfiles, secret scan of the full history, releases without stored tokens | `.github/workflows/` |

## What stays risky

- **Custody.** CoreFlow's server can technically open the keys of Google users. Only a different wallet design removes this.
- **The admin's Google account.** Whoever takes it over becomes an admin. Protect it with a passkey or a hardware key.
- **Full control of the database.** Such a person could rebuild the log. Weekly copies of its count and fingerprint make that visible.
- **One admin can act alone.** Two-person approval is planned before Mainnet.
- **Google may not ask for a password again** during a fresh sign-in.
- **Fixed limit periods.** Up to twice a limit can pass around the moment one period ends.
- **No independent audit.** The reviews so far were done during development.

Found a problem? Follow [SECURITY.md](../../SECURITY.md).
