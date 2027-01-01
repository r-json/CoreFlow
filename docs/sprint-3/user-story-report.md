# CoreFlow — Sprint 3 User Story Report

- **Sprint period:** 4 to 9 January 2027. The work was finished early
- **Sprint goal:** let developers inspect a Testnet contract and dry-run a claim without signing anything, and prove that the Rust and TypeScript encoders always agree.
- **Added to the sprint:** make the live site safe to open to the public.
- **Planned scope:** US-09 to US-12, 20 story points.

## Planned stories

| Story ID | Story Title | Priority | Planned SP | Acceptance Criteria Summary | PR / Commit Ref | Execution Status | Completed SP |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **US-09** | Read-only Testnet helpers in `@coreflow/sdk/rpc` | Must | 6 | Four helpers; exact ledger keys; storage rent decoded; Mainnet refused | [PR #30](https://github.com/r-json/CoreFlow/pull/30) (`9de63cc`) | **Done** | 6 / 6 |
| **US-10** | `coreflow state` and `coreflow simulate` | Must | 5 | Value, durability and rent for each key; success, contract error, host trap and restore cases; `--json` | [PR #30](https://github.com/r-json/CoreFlow/pull/30) (`9de63cc`) | **Done** | 5 / 5 |
| **US-11** | Recorded RPC cases in CI | Must | 4 | At least 12 cases, offline | [PR #30](https://github.com/r-json/CoreFlow/pull/30) (`9de63cc`), 16 cases | **Done** | 4 / 4 |
| **US-12** | Property tests in both languages | Must | 5 | At least 10,000 claims per language per run; equal bytes on a shared corpus | [PR #30](https://github.com/r-json/CoreFlow/pull/30) (`9de63cc`) | **Done** | 5 / 5 |
| **TOTAL** | **Sprint 3 planned scope** | **4 Must** | **20 SP** | **Milestone M3** | [PR #30](https://github.com/r-json/CoreFlow/pull/30) | **4 / 4 Done** | **20 / 20 SP** |

**Finished early:** US-13 (malformed input and seeded encoder faults, 4 points, planned for Sprint 4) is also done in [PR #30](https://github.com/r-json/CoreFlow/pull/30). Its points stay in Sprint 4.

## Added stories

These were not in the plan and were not estimated, so they have no points.

| Story ID | As a | I want | Proven by | Ref | Status |
| --- | --- | --- | --- | --- | --- |
| **PL-01** | person with an account | only my own sign-in method to open it, and only CoreFlow's own pages to act for me | `security-boundaries`, `isolation` | [PR #32](https://github.com/r-json/CoreFlow/pull/32), [PR #40](https://github.com/r-json/CoreFlow/pull/40) | **Done** |
| **PL-02** | person with an account | a fresh sign-in before my key is shown or my account is deleted | `step-up` | [PR #34](https://github.com/r-json/CoreFlow/pull/34) | **Done** |
| **PL-03** | admin | roles, suspension and a log that nobody can quietly change | `rbac-matrix`, `audit-log` | [PR #33](https://github.com/r-json/CoreFlow/pull/33) | **Done** |
| **PL-04** | admin | to see accounts, the treasury and the log, and to pause new accounts | `admin-api`, `admin` | [PR #36](https://github.com/r-json/CoreFlow/pull/36), [PR #37](https://github.com/r-json/CoreFlow/pull/37) | **Done** |
| **PL-05** | operator | a daily limit that holds, no lost or repeated transactions, and keys I can replace | `treasury`, `key-rotation` | [PR #35](https://github.com/r-json/CoreFlow/pull/35) | **Done** |
| **PL-06** | visitor | plain words, working links to Stellar Expert, and a first screen that shows the toolkit | `user-screens`, `pages`, `workbench.spec` | [PR #29](https://github.com/r-json/CoreFlow/pull/29), [PR #31](https://github.com/r-json/CoreFlow/pull/31), [PR #38](https://github.com/r-json/CoreFlow/pull/38), [PR #42](https://github.com/r-json/CoreFlow/pull/42) | **Done** |
| **PL-07** | visitor | a browser that blocks anything that is not CoreFlow's | `headers.spec` | [PR #39](https://github.com/r-json/CoreFlow/pull/39), [PR #41](https://github.com/r-json/CoreFlow/pull/41) | **Done** |
| **PL-08** | operator | written decisions, threats, incident steps and a launch checklist | Documents reviewed against the code | [PR #40](https://github.com/r-json/CoreFlow/pull/40) | **Done** |
