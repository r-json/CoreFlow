# CoreFlow: Week 3 readiness review

**Date:** 31 December 2026 · **Scope:** open items from Sprints 1 and 2, and the Week 3
deliverables checked against the approved statement of work (*CoreFlow Instawards SOW - Nov 2026*).

**Result:** every open item that could be fixed in the repository is fixed in
[PR #28](https://github.com/r-json/CoreFlow/pull/28), merged and deployed on 31 December 2026. Milestone M1 is still
open because npm `0.1.1` is not published. That and the other items in section 2 need the project
owner. Nothing found here blocked Week 3.

**Update, 1 January 2027:** the Week 3 deliverables are built. See the
[Sprint 3 report](sprint-3/sprint-3-report.md). Section 3 below is kept as it stood before the work began.

## 1. Fixed in PR #28

| Item | Where it came from |
|---|---|
| "Copy inspect" copied a command that could not run | Sprint 2 release notes |
| The site listed `state` and `simulate`, which do not exist yet | Sprint 2 release notes |
| `create`, `explain` and `diff` samples differed from real output | Sprint 2 release notes |
| `verify --json` samples were invented, and one showed an error `verify` cannot detect | Suggested task from the CLI check |
| The landing page claimed 10,000+ generated claims per CI run, which is Week 3 work | This review |
| Deleting accounts lowered the daily sponsor count | Sprint 2 known limitation |
| Setting `WALLET_ENCRYPTION_KEY` after launch would have locked existing wallets | Found while checking a Sprint 2 known limitation |
| Sprint 1 documents said npm was waiting for a cooldown that ended on 25 December | This review |
| Documents disagreed on whether the Google consent screen is published | This review |

Defects are logged as `DEF-S2-027` to `DEF-S2-033` in the
[Sprint 2 test case report](sprint-2/test-case-report.md).

## 2. Open: needs the project owner

| # | Action | Closes |
|---|---|---|
| 1 | Done: PR #28 is merged and live. | `DEF-S2-027` to `DEF-S2-033` |
| 2 | On npmjs.com, add the Trusted Publisher (`r-json/CoreFlow`, `release.yml`) to `@coreflow/sdk` and `@coreflow/test-vectors`. Within 2 days, run `gh run rerun 51154985113 --failed`. | `US-02`, Sprint 1 DoD-01 and DoD-02, `TC-REL-003`, `TC-REL-005`, `ACT-04`, `ACT-S3-01`, Milestone M1 |
| 3 | Complete one live Google sign-in and one live Varial sign-in on coreflow.asia. | Sprint 2 sign-off condition |
| 4 | Confirm in Google Cloud Console that the consent screen is "In production". | `ACT-S3-00` (part) |
| 5 | Check in Vercel whether `WALLET_ENCRYPTION_KEY` is set. It is safe to add now that PR #28 is live. | Sprint 2 known limitation |
| 6 | Sign the Sprint 1 and Sprint 2 sign-off documents, and have the chapter lead review them. | Both sign-off documents |

Onboarding outside builders (the rest of `ACT-S3-00`) is not an SOW deliverable. The SOW puts
usability sessions with outside developers in a follow-on sprint, so this should not take Week 3 hours.

## 3. Week 3 deliverables in the SOW

The SOW plans 40 hours for Week 3 and expects two green CI jobs: `rpc-fixtures` with at least 12
cases, and `property-encoding` with 10,000 cases per language.

| SOW requirement | Story | State today |
|---|---|---|
| Ledger keys for `CfaIssuer`, `CfaSeq` and `CfaUsed` | US-09 | Not started. The key types are in `packages/attest/src/storage.rs`. |
| `@coreflow/sdk/rpc`: `readIssuerStatus`, `readNextNonce`, `isClaimUsed`, `simulateAct` | US-09 | Not started |
| `coreflow state`: value, durability and `liveUntilLedgerSeq` | US-10 | Not started |
| `coreflow simulate`: success, CoreFlow error, host trap or archived state | US-10 | Not started |
| At least 12 recorded RPC cases, including automatic restore, `restorePreamble` and Mainnet refusal | US-11 | Not started |
| `proptest` and `fast-check`, at least 10,000 claims per language, byte equality on a shared seeded corpus | US-12 | Not started |

### Two points to settle

1. **When the seeded encoder fault is due.** Milestone M3 (Week 3) requires it. The SOW's weekly
   table and our plan (`US-13`) put it in Week 4. Recommendation: build it in Week 3 with the property
   suites, so M3 can be accepted on time.
2. **TTL threshold.** The SOW says entries are extended below a *configurable* threshold, up to the
   network maximum. `coreflow-attest` fixed it at 1 day (30 days since 1 January 2027), extending to 90 days. Decide before the
   Week 4 release whether to add the setting or correct the wording. `state` reads the actual TTL either
   way. **Settled on 2 January 2027:** the setting was added (`coreflow_attest::rent`, 8 to 90 days, default 30).

The coreflow.asia sign-in and account features added in Sprint 2 are extra work outside the SOW
deliverables. The Sprint 2 pack counts them separately, as a 14-point expansion.

### Suggested order

1. Close Milestone M1 (item 2 in section 2). It was due in Week 1.
2. Check the RPC response formats in the Stellar documentation (`ACT-S3-02`).
3. Build the ledger keys and `@coreflow/sdk/rpc` together with the recorded cases, then `state` and
   `simulate`.
4. Build the property suites with the shared corpus, malformed input and the seeded fault.
5. Update the website's command list. `apps/workbench/test/cli-parity.test.ts` fails until it matches.
