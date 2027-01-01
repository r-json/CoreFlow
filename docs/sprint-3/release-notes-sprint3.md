# CoreFlow — Sprint 3 Release Notes (Testnet Inspection, Property Tests & Launch Readiness)

- **Sprint period:** Week 3, 4 to 9 January 2027
- **Finished early:** the work was merged between 31 December 2026 and 1 January 2027 (UTC), before the period began
- **Pull requests:** #28 to #42, listed below
- **Live on:** [coreflow.asia](https://coreflow.asia), Stellar Testnet only
- **License and status:** Apache-2.0 · unaudited · Testnet only
- **CI on `main`:** [all jobs green](https://github.com/r-json/CoreFlow/actions/runs/53163013522) at `51878c9`, including `rpc-fixtures` and `property-encoding`

The sprint had two parts. Part A is the planned Week 3 work. Part B was added to the sprint to make the site safe to open to the public. It was not in the plan, so it is reported separately and adds no story points.

---

## Part A: planned work

- **Testnet inspection.** `@coreflow/sdk/rpc`, `coreflow state` and `coreflow simulate` read a contract's issuers, next nonce, used claims and storage rent, and dry-run a claim. They sign and submit nothing, and refuse Mainnet ([PR #30](https://github.com/r-json/CoreFlow/pull/30)).
- **Recorded answers.** 16 real Testnet answers are replayed offline in the `rpc-fixtures` job. The plan asked for 12.
- **Property tests.** Every CI run generates 10,000 claims in Rust and 10,000 in TypeScript, and both must produce the same bytes. Faults placed in the encoder on purpose must make both suites fail. That check was planned for Week 4.

How each part is proven is in the [engineering report](sprint-3-report.md).

## Part B: launch readiness

| Pull request | What it delivers |
| --- | --- |
| [PR #28](https://github.com/r-json/CoreFlow/pull/28) (`042efb7`) | Clears what Sprints 1 and 2 left open. Its 7 defects are logged in the Sprint 2 test report |
| [PR #29](https://github.com/r-json/CoreFlow/pull/29) (`30c4a84`), [PR #31](https://github.com/r-json/CoreFlow/pull/31) (`b70a2d0`) | Site rebuilt around the toolkit, new logo, research page |
| [PR #32](https://github.com/r-json/CoreFlow/pull/32) (`d8769ad`) | Stricter sign-in, request and admin checks |
| [PR #33](https://github.com/r-json/CoreFlow/pull/33) (`7437bf7`) | User, Auditor and Admin roles, suspension, and a security log |
| [PR #34](https://github.com/r-json/CoreFlow/pull/34) (`ca142a9`) | Fresh sign-in before sensitive actions, and rate limits |
| [PR #35](https://github.com/r-json/CoreFlow/pull/35) (`a237335`) | Exact daily limit, safe resending to Stellar, replaceable wallet keys |
| [PR #36](https://github.com/r-json/CoreFlow/pull/36) (`dacd367`), [PR #37](https://github.com/r-json/CoreFlow/pull/37) (`e56b718`) | Admin API and Admin Console |
| [PR #38](https://github.com/r-json/CoreFlow/pull/38) (`f89751c`) | User screens in plain words, with links to Stellar Expert |
| [PR #39](https://github.com/r-json/CoreFlow/pull/39) (`706b91f`), [PR #41](https://github.com/r-json/CoreFlow/pull/41) (`51878c9`) | Browser security headers, first reported, then enforced |
| [PR #40](https://github.com/r-json/CoreFlow/pull/40) (`b932b13`) | Nine decision records, threat model, admin runbook, launch checklist |
| [PR #42](https://github.com/r-json/CoreFlow/pull/42) (`0781677`) | Landing page opens with the toolkit, and every page has a place in the sidebar |

## Known limits

- No independent audit has been done. The reviews in these pull requests are the author's own.
- A complete Google sign-in and a complete Varial sign-in have not been confirmed on the live site since [PR #32](https://github.com/r-json/CoreFlow/pull/32).
- `coreflow-attest` 0.1.1 on crates.io still has `DEF-S3-001` until the next release.
- npm still has `0.1.0-alpha`, and `@coreflow/cli` is not on npm yet.
- Stellar accepts one treasury transaction per ledger, so about 4 sign-ups finish every 20 seconds.
- A Testnet reset removes accounts and breaks links to old transactions. The [runbook](../onboarding/ADMIN_RUNBOOK.md) has the steps.

## Run the checks

```bash
(cd packages/attest && cargo test --all-features && bash scripts/mutation-check.sh && bash scripts/encoder-fault-check.sh)
(cd packages/sdk && npm ci && npm test && npm run build && npm run mutation && npm run fault)
(cd packages/cli && npm run setup && npm test)
(cd api && npm ci && npm run typecheck && npm test)
(cd apps/workbench && npm run setup && npm test && npm run build && npm run e2e)
```
