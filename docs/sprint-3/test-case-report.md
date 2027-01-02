# CoreFlow — Sprint 3 Test Case Report

Covers [PR #28](https://github.com/r-json/CoreFlow/pull/28) to [PR #42](https://github.com/r-json/CoreFlow/pull/42). **Sprint period:** 4 to 9 January 2027.

Results are from local runs on 1 and 2 January 2027, from CI, and from checks on the live site.

---

## 1. Summary

$$\text{Pass Rate} = \frac{\text{Passed Test Cases}}{\text{Executed Test Cases}} \times 100$$

| Metric | Result | Notes |
| --- | --- | --- |
| Designed test cases | 25 | |
| Executed | 24 | |
| Passed | 24 | |
| Failed | 0 | |
| Not run | 1 | A complete Varial sign-in on the live site. It needs the owner's wallet |
| **Test Pass Rate (passed / executed)** | **100.00% (`24 / 24 × 100`)** | The case that was not run is not counted as passed |

### Automated tests behind these cases

| Suite | Result |
| --- | --- |
| `coreflow-attest` | 47 unit, 6 property and 3 vector tests; 16 of 16 mutants killed |
| `@coreflow/sdk` | 279 passed, 1 skipped; 13 of 13 mutants killed |
| `@coreflow/cli` | 67 passed |
| `@coreflow/test-vectors` | 3 passed; 6 valid and 10 invalid vectors |
| `examples/marketplace-hold` | 24 passed; 12 of 12 mutants killed |
| `api` | 192 passed |
| `apps/workbench` | 136 unit and page tests; 47 browser tests passed, 3 desktop-only skipped on phone |

---

## 2. Test cases

| ID | Level | What is checked | Steps | Expected | Actual | Status |
| --- | --- | --- | --- | --- | --- | --- |
| **TC-S3-001** | Unit | Ledger keys match a third encoder (US-09) | Compare Rust and TypeScript keys with `vectors/storage-v1.json` | Same bytes | Same in both languages | **PASS** |
| **TC-S3-002** | Recorded | RPC answers are read correctly (US-09, US-11) | Replay `rpc-recorded.json` offline | At least 12 cases pass | 16 recorded cases pass | **PASS** |
| **TC-S3-003** | Unit | Mainnet is refused (US-09, US-10) | Ask for Mainnet by address and by passphrase | Refused before any request | Refused | **PASS** |
| **TC-S3-004** | CLI | `state` and `simulate` with `--json` (US-10) | Run `packages/cli` tests | Each outcome has its own result and exit code | 67 of 67 CLI tests pass | **PASS** |
| **TC-S3-005** | Property | 10,000 claims in Rust (US-12) | `cargo test --test property` | 256 bytes, every field in place | 6 of 6 properties hold | **PASS** |
| **TC-S3-006** | Property | 10,000 claims in TypeScript (US-12) | `npm test` in `packages/sdk` | Same bytes as Rust on the shared corpus | 279 passed, 1 skipped | **PASS** |
| **TC-S3-007** | Fault | The suites notice a broken encoder (US-13) | Place 3 faults in each encoder | Every fault fails the suite | 3 of 3 caught in each language | **PASS** |
| **TC-S3-008** | Mutation | Removing a check is noticed | Run the three mutation scripts | Every mutant is killed | 16 of 16, 13 of 13 and 12 of 12 | **PASS** |
| **TC-S3-009** | API | One person cannot reach another's data (PL-01) | Ask for another account's drafts and wallet | Not found, nothing changed | As expected; fails when the check is removed | **PASS** |
| **TC-S3-010** | API | Another site cannot act for a person (PL-01) | Send changes with a foreign origin | Refused | Refused | **PASS** |
| **TC-S3-011** | API | A key needs a fresh sign-in each time (PL-02) | Ask twice after one sign-in | Second request refused | Refused | **PASS** |
| **TC-S3-012** | API | Every role against every permission (PL-03) | Try each allowed and each denied action | Matches the role table | All cells match | **PASS** |
| **TC-S3-013** | PostgreSQL | One active admin always remains (PL-03) | Two admins act at the same moment, 300 rounds | Exactly one is left | 300 of 300 | **PASS** |
| **TC-S3-014** | API | The log shows tampering (PL-03) | Edit and remove entries | Reported as not intact | Reported | **PASS** |
| **TC-S3-015** | PostgreSQL | The daily limit holds under load (PL-05) | 24 sign-ups at once, limit 10 | Exactly 10 accounts | 10 accounts, 10 transactions | **PASS** |
| **TC-S3-016** | Testnet | A lost reply does not send twice (PL-05) | Drop the first reply on purpose, 3 sign-ups | 3 accounts, 3 transactions | 3 and 3 | **PASS** |
| **TC-S3-017** | PostgreSQL | Wallets survive a key change (PL-05) | Move 24 wallets while a second run works | All open with the new key | 24 of 24 | **PASS** |
| **TC-S3-018** | API | Erasure removes personal data (PL-05) | Delete an account, read the ledger text and the log | Only salted hashes remain | As expected | **PASS** |
| **TC-S3-019** | Page | Admin pages for each role (PL-04) | Open as visitor, user, auditor and admin | Auditors cannot act; others are refused | As expected | **PASS** |
| **TC-S3-020** | Browser | Every page, desktop and phone (PL-06) | `npm run e2e` in `apps/workbench` | No errors, no sideways scrolling | 47 passed, 3 desktop-only skipped | **PASS** |
| **TC-S3-021** | Browser | Visitors can try to fool the contract (PL-06) | Reuse, change, redirect and delay a claim | Each is refused with its own error | As expected, also by keyboard | **PASS** |
| **TC-S3-022** | Live site | Content policy does not break the site (PL-07) | Open 19 addresses and Google's sign-in window | No policy message, no error | 0 messages, 0 errors, window opens | **PASS** |
| **TC-S3-023** | Live site | Admin addresses are closed to visitors (PL-04) | Call them without signing in | 401 | 401 | **PASS** |
| **TC-S3-024** | Live site | Complete Google sign-in, as admin | The owner signs in on coreflow.asia | Admin page opens | Opens, confirmed by the owner on 2 January 2027 | **PASS** |
| **TC-S3-025** | Live site | Complete Varial sign-in | Needs the owner's wallet | Workspace opens | Not run | **PENDING** |

---

## 3. Defects

Severity is the author's own rating. Every defect below was found by the author. Whether anyone used one before its fix is not known, because the site did not keep the records needed to tell.

| ID | Severity | What was wrong | Fixed in | Status |
| --- | --- | --- | --- | --- |
| **DEF-S3-001** | Medium | New contract entries on Testnet were archived after 7 days, not kept for 90 | [PR #30](https://github.com/r-json/CoreFlow/pull/30) | **Fixed** |
| **DEF-S3-002** | Critical | An exported wallet key could open the Google account it came from | [PR #32](https://github.com/r-json/CoreFlow/pull/32) | **Fixed** |
| **DEF-S3-003** | Critical | Replacing the wallet key, or a secret it was derived from, could lock people out of stored wallets | [PR #35](https://github.com/r-json/CoreFlow/pull/35) | **Fixed** |
| **DEF-S3-004** | High | Admin access depended on an email list and shared secrets, with a built-in default | [PR #32](https://github.com/r-json/CoreFlow/pull/32) | **Fixed** |
| **DEF-S3-005** | High | Another website could sign a visitor in to an account that was not theirs | [PR #32](https://github.com/r-json/CoreFlow/pull/32) | **Fixed** |
| **DEF-S3-006** | High | Developer sign-in could be switched on for a hosted preview. It was off on the live site | [PR #32](https://github.com/r-json/CoreFlow/pull/32) | **Fixed** |
| **DEF-S3-007** | High | Nobody could be suspended, and there were no roles | [PR #33](https://github.com/r-json/CoreFlow/pull/33) | **Fixed** |
| **DEF-S3-008** | High | Deleting an account also deleted its security history | [PR #33](https://github.com/r-json/CoreFlow/pull/33) | **Fixed** |
| **DEF-S3-009** | High | An open session was enough to show a secret key | [PR #34](https://github.com/r-json/CoreFlow/pull/34) | **Fixed** |
| **DEF-S3-010** | High | Nothing limited repeated requests | [PR #34](https://github.com/r-json/CoreFlow/pull/34) | **Fixed** |
| **DEF-S3-011** | High | Sign-ups at the same moment could pass the daily limit, and throwaway wallets could use it up | [PR #35](https://github.com/r-json/CoreFlow/pull/35) | **Fixed** |
| **DEF-S3-012** | Medium | Two treasury transactions could collide, and a lost reply led to a new transaction | [PR #35](https://github.com/r-json/CoreFlow/pull/35) | **Fixed** |
| **DEF-S3-013** | Medium | A spreadsheet export could contain a formula | [PR #32](https://github.com/r-json/CoreFlow/pull/32) | **Fixed** |
| **DEF-S3-014** | Medium | The deletion log still identified the person | [PR #32](https://github.com/r-json/CoreFlow/pull/32) | **Fixed** |
| **DEF-S3-015** | Medium | A wallet address could be linked without proof of ownership | [PR #34](https://github.com/r-json/CoreFlow/pull/34) | **Fixed** |
| **DEF-S3-016** | Medium | The site promised more about erasure than backups allow | [PR #38](https://github.com/r-json/CoreFlow/pull/38) | **Fixed** |
| **DEF-S3-017** | Medium | Several browser protections were missing | [PR #39](https://github.com/r-json/CoreFlow/pull/39) | **Fixed** |
| **DEF-S3-018** | Low | With reduced motion, dark-theme text was unreadable for a moment | [PR #42](https://github.com/r-json/CoreFlow/pull/42) | **Fixed** |

The 7 defects fixed in [PR #28](https://github.com/r-json/CoreFlow/pull/28) are logged as `DEF-S2-027` to `DEF-S2-033` in the [Sprint 2 report](../sprint-2/test-case-report.md) and are not counted again here.

`DEF-S3-001` is fixed in the source. The version on crates.io keeps it until the next release.
