# CoreFlow Kit — Sprint 1 Planned vs. Actual Report

- **Sprint:** Sprint 1 / Week 1 (`kit/v0.2.0-alpha` · 40 Planned Hours: 30h Dev / 10h QA · 20 SP)
- **Target Variance Tolerance:** ±15%

## Variance Metric Formulas

- **Effort Variance (hrs)** = `Actual − Planned`
- **Effort Variance (%)** = `((Actual − Planned) / Planned) × 100`
- **Velocity Attainment (%)** = `(Completed SP / Planned SP) × 100`

---

| WBS / Story | Task Description | Planned Effort (Dev / QA) | Actual Effort (hrs) | Variance (hrs / %) | Planned Completion | Actual Completion | Variance Notes / Root Cause |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **US-01 (1.1)** | Packaging hygiene (`publishConfig`, `Cargo.toml` excludes) + `.github/workflows/release.yml` (npm OIDC + `crates-io-auth-action`) | 10.0h (7 dev / 3 QA) | `[PENDING]` | `[PENDING]` | Week 1, Day 3 | `[PENDING]` | `[Record any npm/crates.io OIDC configuration deltas]` |
| **US-02 (1.1)** | `v0.1.1` proof publish (`@coreflow/sdk`, `@coreflow/test-vectors`, `coreflow-attest`) + 4-job `clean-install` matrix + `npm audit signatures` | 8.0h (5 dev / 3 QA) | `[PENDING]` | `[PENDING]` | Week 1, Day 4 | `[PENDING]` | `[Record registry propagation / macOS runner notes]` |
| **US-03 (2.1)** | Scaffold `packages/cli` + implement `sign` (env/file secret only) and `verify` (contract order, `1101–1109`, `--json`, exit codes) + unit tests | 12.0h (10 dev / 2 QA) | `[PENDING]` | `[PENDING]` | Week 1, Day 6 | `[PENDING]` | `[Record CLI flag / SDK binding notes]` |
| **US-04 (2.1)** | Implement `inspect`, `diff`, and `explain` with `--json` + unit tests + Sprint 1 Closure Pack | 10.0h (8 dev / 2 QA) | `[PENDING]` | `[PENDING]` | Week 1, Day 7 | `[PENDING]` | `[Record Workbench parity alignment notes]` |
| **TOTAL** | **Sprint 1 (20 Planned Story Points)** | **40.0 hrs (30 dev / 10 QA)** | `[PENDING]` | `[PENDING]` | **End of Week 1** | `[PENDING]` | **Target Variance Tolerance: ±15%** |

*(Illustrative Formula Check: If Sprint 1 closes at `18/20 SP` and `42/40` actual hours, Velocity Attainment = `90.00%`, Carried Over = `2 SP`, and Effort Variance = `+2.0 hrs / +5.00%`.)*
