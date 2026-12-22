# CoreFlow Kit — Sprint 2 Planned vs. Actual Report

- **Sprint:** Sprint 2 / Week 2 (`kit/v0.2.0-alpha` · 40 Planned Hours: 30h Dev / 10h QA · 20 Planned SP)
- **Commit:** `8b6d9a7` (`feat(cli): add doctor, Workbench 16-vector parity, create scaffold, SEP-55 workflow, and scaffold-e2e CI`)
- **Target Variance Tolerance:** ±15%

## Variance Metric Formulas

- **Effort Variance (hrs)** = `Actual − Planned`
- **Effort Variance (%)** = `((Actual − Planned) / Planned) × 100`
- **Velocity Attainment (%)** = `(Completed SP / Planned SP) × 100`

---

| WBS / Story | Task Description | Planned Effort (Dev / QA) | Actual Effort (hrs) | Variance (hrs / %) | Planned Completion | Actual Completion | Variance Notes / Root Cause |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **US-05 (2.2)** | `coreflow doctor` (Node `>=22`, pinned `rustc +1.97.1`, `wasm32v1-none` on pinned toolchain, Stellar CLI `30.0+`), 16-vector Workbench golden-file parity (`golden-parity.test.ts` + `golden-vectors.json`), and `@coreflow/cli` CI tarball packing/smoke test | 12.0h (8 dev / 4 QA) | `[CONFIRM ACTUAL HOURS]` | `[CONFIRM ACTUAL HOURS]` | Week 2, Day 10 | Done locally (`8b6d9a7`) | Added `@coreflow/sdk` Vitest alias so Workbench golden parity runs cleanly even when `apps/workbench/node_modules` is absent on fresh CI runners. |
| **US-06 (3.1)** | `coreflow create` CLI command + templates (`--replay sequence` & `--replay unique-id`, `__constructor(admin)`, admin-gated registry + `set_subject`, `act`, dynamic registry versions, dotfile-safe `_gitignore`/`_github`, offline `@stellar/stellar-sdk generate` bindings, env/file-only `sign-claim.ts`, Mainnet-refusing `testnet-run.ts`) | 16.0h (14 dev / 2 QA) | `[CONFIRM ACTUAL HOURS]` | `[CONFIRM ACTUAL HOURS]` | Week 2, Day 12 | Done locally (`8b6d9a7`) | Caught `npm pack` `.gitignore` stripping upfront (`_gitignore` mapping) and verified offline `--wasm` bindings generation via `@stellar/stellar-sdk@15.0.1`. |
| **US-07 (3.2)** | Exact-auth Rust tests (`8/8`, zero `mock_all_auths`), negative non-admin tests on all 4 admin methods, 6-mutant `scripts/mutation-check.sh`, SEP-55 workflow (`actions/attest-build-provenance@v4.2.2`), and `scaffold-e2e` matrix CI (`sequence` & `unique-id`) | 8.0h (5 dev / 3 QA) | `[CONFIRM ACTUAL HOURS]` | `[CONFIRM ACTUAL HOURS]` | Week 2, Day 13 | Done locally (`8b6d9a7`); CI `[PENDING GITHUB PR #2 RUN]` | Verified full packed-tarball E2E locally for both replay modes (`6/6` mutants killed in each); resolved `rustfmt` crate-import alphabetization for arbitrary user crate names. |
| **US-08 (1.1 / Reg)** | `semverSatisfies` prerelease range guard in `scripts/verify-release-versions.mjs` (`17/17` tests), full v0.1 regression verification (`325/325` tests), `docs/03-software-design-plan-week2.md`, and Sprint 2 Closure Pack | 4.0h (3 dev / 1 QA) | `[CONFIRM ACTUAL HOURS]` | `[CONFIRM ACTUAL HOURS]` | Week 2, Day 14 | Done locally (`8b6d9a7` + docs commit) | Zero regressions; zero payroll-app changes; `696651c` kept untouched for PR #1 / `v0.1.1`. |
| **TOTAL** | **Sprint 2 (20 Planned SP · 20/20 SP Done Locally)** | **40.0 hrs (30 dev / 10 QA)** | **`[CONFIRM ACTUAL HOURS]`** | **`[CONFIRM ACTUAL HOURS]`** | **End of Week 2** | **Done Locally; Remote CI `[PENDING GITHUB PR #2 RUN]`** | **Velocity Attainment (local): `100.00%` (`20 / 20 SP`); confirm personal actual hours before SE2 submission.** |
