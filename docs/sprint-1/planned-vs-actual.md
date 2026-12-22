# CoreFlow Kit — Sprint 1 Planned vs. Actual Report

- **Sprint:** Sprint 1 / Week 1 (`kit/v0.2.0-alpha` · 40 Planned Hours: 30h Dev / 10h QA · 20 Planned SP)
- **Commits:** `696651c` (Part A: release pipeline & packaging hygiene) · `663ad66` (Part B: `@coreflow/cli` core 5 commands)
- **Target Variance Tolerance:** ±15%

## Variance Metric Formulas

- **Effort Variance (hrs)** = `Actual − Planned`
- **Effort Variance (%)** = `((Actual − Planned) / Planned) × 100`
- **Velocity Attainment (%)** = `(Completed SP / Planned SP) × 100`

---

| WBS / Story | Task Description | Planned Effort (Dev / QA) | Actual Effort (hrs) | Variance (hrs / %) | Planned Completion | Actual Completion | Variance Notes / Root Cause |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **US-01 (1.1)** | Packaging hygiene (`publishConfig`, `Cargo.toml` excludes), `scripts/verify-release-versions.mjs` + `generate-release-manifest.mjs`, `docs/kit/releasing.md`, `.github/workflows/release.yml` (npm OIDC + `crates-io-auth-action`) | 10.0h (7 dev / 3 QA) | `[CONFIRM ACTUAL HOURS]` | `[CONFIRM ACTUAL HOURS]` | Week 1, Day 3 | Done locally (`696651c`) | Caught `tests/vectors.rs` `.crate` bundling & `\Z` regex early; added `docs/kit/releasing.md` one-time `0.1.0-alpha` bootstrap checklist. |
| **US-02 (1.1)** | `v0.1.1` proof publish (`@coreflow/sdk`, `@coreflow/test-vectors`, `coreflow-attest`) + 4-job `clean-install` matrix + `npm audit signatures` | 8.0h (5 dev / 3 QA) | `[CONFIRM ACTUAL HOURS]` | `[CONFIRM ACTUAL HOURS]` | Week 1, Day 4 | `[PENDING REMOTE v0.1.1 TAG]` | Pipeline authored & offline-verified at `696651c` (`hasCli: false`); awaits maintainer pushing PR #1, bootstrapping `0.1.0-alpha`, binding OIDC on npm & crates.io, and tagging `v0.1.1`. |
| **US-03 (2.1)** | Scaffold `packages/cli` + implement `sign` (env/file secret only) and `verify` (contract order, `1101–1109`, `--json`, exit codes) + unit tests | 12.0h (10 dev / 2 QA) | `[CONFIRM ACTUAL HOURS]` | `[CONFIRM ACTUAL HOURS]` | Week 1, Day 6 | Done (`663ad66`) | Implemented zero-dependency `node:util` `parseArgs` CLI; `sign` (10/10) and `verify` (5/5) tests green with strict secret scrubbing & JSON-on-`stdout` across all exit codes. |
| **US-04 (2.1)** | Implement `inspect`, `diff`, and `explain` with `--json` + unit tests + `cli` CI job + Sprint 1 Closure Pack | 10.0h (8 dev / 2 QA) | `[CONFIRM ACTUAL HOURS]` | `[CONFIRM ACTUAL HOURS]` | Week 1, Day 7 | Done (`663ad66` + docs sync) | `inspect` (4/4), `diff` (4/4), `explain` (4/4) aligned verbatim with `apps/workbench/src/lib/` to enable Sprint 2 golden-file parity without rework. |
| **TOTAL** | **Sprint 1 (20 Planned SP · 15/20 SP Done Locally)** | **40.0 hrs (30 dev / 10 QA)** | **`[CONFIRM ACTUAL HOURS]`** | **`[CONFIRM ACTUAL HOURS]`** | **End of Week 1** | **Local Done; `US-02` `[PENDING REMOTE v0.1.1 TAG]`** | **Velocity Attainment (local): `75.00%` (`15 / 20 SP`); rises to `100.00%` (`20 / 20 SP`) upon live `v0.1.1` tag green run.** |
