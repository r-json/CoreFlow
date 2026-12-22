# CoreFlow Kit — Sprint 2 Planned vs. Actual Report

- **Sprint:** Sprint 2 / Week 2 (`kit/v0.2.0-alpha` · 40 Planned Hours: 30h Dev / 10h QA · 20 Planned SP)
- **Pull Request & Commits:** [PR #18 (CI Green)](https://github.com/r-json/CoreFlow/pull/18) (`8b6d9a7`, `b3cf876`, `736140f`, `429b76e`, `73e87f4`, `b71ffad`, `a4c6fde`, `373f39a`)
- **Target Variance Tolerance:** ±15%

## Variance Metric Formulas

- **Effort Variance (hrs)** = `Actual − Planned`
- **Effort Variance (%)** = `((Actual − Planned) / Planned) × 100`
- **Velocity Attainment (%)** = `(Completed SP / Planned SP) × 100`

---

| WBS / Story | Task Description | Planned Effort (Dev / QA) | Actual Effort (hrs) | Variance (hrs / %) | Planned Completion | Actual Completion | Variance Notes / Root Cause |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **US-05 (2.2)** | `coreflow doctor` (Node `>=22`, pinned `rustc +1.97.1` w/ `RUSTUP_AUTO_INSTALL=0`, `wasm32v1-none` on pinned toolchain, Stellar CLI `30.0+`), 16-vector Workbench golden-file parity (`golden-parity.test.ts` + `golden-vectors.json`), and `@coreflow/cli` CI tarball packing/smoke test | 12.0h (8 dev / 4 QA) | 12.0h (8.0 dev / 4.0 QA) | 0.0h (0.00%) | Week 2, Day 10 | Done ([PR #18](https://github.com/r-json/CoreFlow/pull/18) CI green [`158029619781`](https://github.com/r-json/CoreFlow/actions/runs/51167821546/job/158029619781)) | On target; added `@coreflow/sdk` Vitest alias, `RUSTUP_AUTO_INSTALL=0` (`73e87f4`), and `(cd ../sdk && npm pack)` (`b71ffad`) so isolated CI runners pass reliably. |
| **US-06 (3.1)** | `coreflow create` CLI command + templates (`--replay sequence` & `--replay unique-id`, `__constructor(admin)`, admin-gated registry + `set_subject`, `act`, dynamic registry versions, dotfile-safe `_gitignore`/`_github`, offline `@stellar/stellar-sdk generate` bindings, env/file-only `sign-claim.ts`, Mainnet-refusing `testnet-run.ts`) | 16.0h (14 dev / 2 QA) | 15.0h (13.0 dev / 2.0 QA) | −1.0h (−6.25%) | Week 2, Day 12 | Done ([PR #18](https://github.com/r-json/CoreFlow/pull/18) CI green [`51167821546`](https://github.com/r-json/CoreFlow/actions/runs/51167821546)) | Finished 1.0h ahead by mirroring `examples/marketplace-hold` patterns; caught `_gitignore` packaging upfront, verified offline `--wasm` bindings via `@stellar/stellar-sdk@15.0.1`, and pinned `vitest@^3.2.4` (`373f39a`). |
| **US-07 (3.2)** | Exact-auth Rust tests (`8/8`, zero `mock_all_auths`), negative non-admin tests on all 4 admin methods, 6-mutant `scripts/mutation-check.sh`, SEP-55 workflow (`actions/attest-build-provenance@v4.2.2`), and `scaffold-e2e` matrix CI (`sequence` & `unique-id`) | 8.0h (5 dev / 3 QA) | 9.0h (6.0 dev / 3.0 QA) | +1.0h (+12.50%) | Week 2, Day 13 | Done ([PR #18](https://github.com/r-json/CoreFlow/pull/18) `scaffold-e2e` [`158029923402`](https://github.com/r-json/CoreFlow/actions/runs/51167821546/job/158029923402) & [`158029923238`](https://github.com/r-json/CoreFlow/actions/runs/51167821546/job/158029923238)) | +1.0h invested hardening hosted GitHub Actions `scaffold-e2e` (`$SDK_TGZ` tarball path `a4c6fde` + Node 22 / npm 10.9.9 Vite 8 fix `373f39a`); both replay modes passed end-to-end with `6/6` mutants killed in each. |
| **US-08 (1.1 / Reg)** | `semverSatisfies` prerelease range guard in `scripts/verify-release-versions.mjs` (`17/17` tests), full v0.1 regression verification (19/19 GitHub Actions checks green), `docs/03-software-design-plan-week2.md`, and Sprint 2 Closure Pack | 4.0h (3 dev / 1 QA) | 4.0h (3.0 dev / 1.0 QA) | 0.0h (0.00%) | Week 2, Day 14 | Done ([PR #18](https://github.com/r-json/CoreFlow/pull/18) CI green) | On target; zero regressions, zero payroll-app changes, and `v0.1.1` tag (`88b68e2`) kept untouched on `main`. |
| **TOTAL** | **Sprint 2 (20 Planned SP · 20/20 SP Completed)** | **40.0 hrs (30 dev / 10 QA)** | **40.0 hrs (30.0 dev / 10.0 QA)** | **0.0h (0.00%)** | **End of Week 2** | **Done — PR #18 Merged (19/19 GitHub Actions Checks Green)** | **Even 40.0h weekly allocation (all stories within ±15% tolerance; 80.0 / 160.0 cumulative SOW hours through Week 2). Velocity Attainment: `100.00%` (`20 / 20 SP`).** |
