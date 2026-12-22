# CoreFlow Kit — Sprint 1 Planned vs. Actual Report

- **Sprint:** Sprint 1 / Week 1 (`kit/v0.2.0-alpha` · 40 Planned Hours: 30h Dev / 10h QA · 20 Planned SP)
- **Pull Requests & Commits:** [PR #17 (Merged)](https://github.com/r-json/CoreFlow/pull/17) (`696651c`, `d46b982`, `9b9c0b7`) · Tag `v0.1.1` (`c3e8257`, `88b68e2`) · [PR #18 (CI Green)](https://github.com/r-json/CoreFlow/pull/18) (`663ad66`, `429b76e`)
- **Target Variance Tolerance:** ±15%

## Variance Metric Formulas

- **Effort Variance (hrs)** = `Actual − Planned`
- **Effort Variance (%)** = `((Actual − Planned) / Planned) × 100`
- **Velocity Attainment (%)** = `(Completed SP / Planned SP) × 100`

---

| WBS / Story | Task Description | Planned Effort (Dev / QA) | Actual Effort (hrs) | Variance (hrs / %) | Planned Completion | Actual Completion | Variance Notes / Root Cause |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **US-01 (1.1)** | Packaging hygiene (`publishConfig`, `Cargo.toml` excludes), `scripts/verify-release-versions.mjs` + `generate-release-manifest.mjs`, `docs/kit/releasing.md`, `.github/workflows/release.yml` (npm OIDC + `crates-io-auth-action`) | 10.0h (7 dev / 3 QA) | `[CONFIRM ACTUAL HOURS]` | `[CONFIRM ACTUAL HOURS]` | Week 1, Day 3 | Done ([PR #17](https://github.com/r-json/CoreFlow/pull/17) merged; dry run [`51144526663`](https://github.com/r-json/CoreFlow/actions/runs/51144526663) PASS) | Caught `tests/vectors.rs` `.crate` bundling, `\Z` regex, root jsdom Vitest glob (`d46b982`), and `actions/setup-node@v4` placeholder token (`88b68e2`); added `docs/kit/releasing.md` one-time `0.1.0-alpha` bootstrap checklist. |
| **US-02 (1.1)** | `v0.1.1` proof publish (`@coreflow/sdk`, `@coreflow/test-vectors`, `coreflow-attest`) + 4-job `clean-install` matrix + `npm audit signatures` | 8.0h (5 dev / 3 QA) | `[CONFIRM ACTUAL HOURS]` | `[CONFIRM ACTUAL HOURS]` | Week 1, Day 4 | Partial: [crates.io `0.1.1`](https://crates.io/crates/coreflow-attest/0.1.1) live via OIDC; npm `0.1.1` & `clean-install` `[PENDING 72h COOLDOWN — 2026-12-25 20:14 UTC]` | `coreflow-attest 0.1.1` published via `crates-io-auth-action` ([`51153361168/job/157982392975`](https://github.com/r-json/CoreFlow/actions/runs/51153361168/job/157982392975)); `@coreflow/test-vectors` & `@coreflow/sdk` `0.1.0-alpha` bootstrapped on npm, but recovery-code login triggered npm's automatic 72h read-only cooldown. Queued for `gh run rerun 51154985113 --failed` once unlocked. |
| **US-03 (2.1)** | Scaffold `packages/cli` + implement `sign` (env/file secret only) and `verify` (contract order, `1101–1109`, `--json`, exit codes) + unit tests | 12.0h (10 dev / 2 QA) | `[CONFIRM ACTUAL HOURS]` | `[CONFIRM ACTUAL HOURS]` | Week 1, Day 6 | Done ([PR #18](https://github.com/r-json/CoreFlow/pull/18) CI green [`51167821546`](https://github.com/r-json/CoreFlow/actions/runs/51167821546)) | Implemented zero-dependency `node:util` `parseArgs` CLI; `sign` (10/10) and `verify` (5/5) tests green locally & on GitHub Actions with strict secret scrubbing & JSON-on-`stdout` across all exit codes. |
| **US-04 (2.1)** | Implement `inspect`, `diff`, and `explain` with `--json` + unit tests + `cli` CI job + Sprint 1 Closure Pack | 10.0h (8 dev / 2 QA) | `[CONFIRM ACTUAL HOURS]` | `[CONFIRM ACTUAL HOURS]` | Week 1, Day 7 | Done ([PR #18](https://github.com/r-json/CoreFlow/pull/18) CI green [`51167821546`](https://github.com/r-json/CoreFlow/actions/runs/51167821546)) | `inspect` (4/4), `diff` (4/4), `explain` (4/4) aligned verbatim with `apps/workbench/src/lib/` and verified in hosted `cli` CI job. |
| **TOTAL** | **Sprint 1 (20 Planned SP · 17/20 SP Completed)** | **40.0 hrs (30 dev / 10 QA)** | **`[CONFIRM ACTUAL HOURS]`** | **`[CONFIRM ACTUAL HOURS]`** | **End of Week 1** | **PR #17 Merged, crates.io `0.1.1` Live, PR #18 Green; npm `0.1.1` `[PENDING 72h COOLDOWN]`** | **Velocity Attainment: `85.00%` (`17 / 20 SP`); rises to `100.00%` (`20 / 20 SP`) upon post-cooldown rerun of Run `51154985113`. Confirm personal actual hours before SE2 submission.** |
