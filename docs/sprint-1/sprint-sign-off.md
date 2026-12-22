# CoreFlow Kit — Sprint 1 Sign-Off Document

- **Sprint:** Sprint 1 / Week 1 (`kit/v0.2.0-alpha` · Milestone M1 part 1)
- **Target Proof Release Tag:** `v0.1.1` (npm + crates.io pipeline proof from pure v0.1 code)
- **Pull Requests & Releases:** [PR #17 (Merged)](https://github.com/r-json/CoreFlow/pull/17) · [PR #18 (CI Green)](https://github.com/r-json/CoreFlow/pull/18) · [crates.io `coreflow-attest` 0.1.1](https://crates.io/crates/coreflow-attest/0.1.1)

---

## 1. Definition of Done (DoD) Acceptance Gate

| Gate # | Definition of Done Criterion | Verification Evidence Required | Status (PASS / FAIL / PENDING) |
| --- | --- | --- | --- |
| **DoD-01** | Committed Sprint 1 User Stories (`US-01` – `US-04`) meet Acceptance Criteria (`US-01`, `US-03`, `US-04` done; `US-02` crates.io OIDC live, npm `0.1.1` awaiting 72h recovery-code cooldown). | [`docs/sprint-1/user-story-report.md`](user-story-report.md) (`17/20 SP` complete) | **PARTIAL — 3/4 PASS (`US-02` npm `[PENDING 72h COOLDOWN]`)** |
| **DoD-02** | `.github/workflows/release.yml` publishes `0.1.1` of `@coreflow/sdk`, `@coreflow/test-vectors`, and `coreflow-attest` with passing `npm audit signatures`, `cargo search`, and 4-job `clean-install` matrix. | Dry run PASS ([`51144526663`](https://github.com/r-json/CoreFlow/actions/runs/51144526663)); `coreflow-attest 0.1.1` OIDC PASS ([`51153361168/job/157982392975`](https://github.com/r-json/CoreFlow/actions/runs/51153361168/job/157982392975), [crates.io](https://crates.io/crates/coreflow-attest/0.1.1)); npm `0.1.1` & `clean-install` rerun queued after `2026-12-25 20:14 UTC` | **PARTIAL — crates.io PASS · npm `[PENDING 72h COOLDOWN]`** |
| **DoD-03** | `packages/cli` (`sign`, `verify`, `inspect`, `diff`, `explain`) passes strict `tsc --noEmit`, unit tests (≥95% Pass Rate, 0 Critical/High defects), and secret-hygiene checks. | [`docs/sprint-1/test-case-report.md`](test-case-report.md) (`100.00%` SE2 Pass Rate: `13/13` executed) + GitHub Actions PR #18 [`51167821546`](https://github.com/r-json/CoreFlow/actions/runs/51167821546) | **PASS** |
| **DoD-04** | All existing v0.1 kit suites (`coreflow-attest`, `@coreflow/sdk`, `@coreflow/test-vectors`, `apps/workbench` incl. Playwright E2E, `marketplace-hold` + 36/36 mutants) pass with 0 failures. | GitHub Actions PR #17 ([`51143527702`](https://github.com/r-json/CoreFlow/actions/runs/51143527702)) & PR #18 ([`51167821546`](https://github.com/r-json/CoreFlow/actions/runs/51167821546)) | **PASS** |
| **DoD-05** | Scope & security discipline confirmed: zero modifications to `src/`, `prisma/`, `contracts/core-flow/`; wire v1 claim format unchanged; `gitleaks` scan clean. | Empty payroll diff + `Secret Scan (gitleaks)` PASS on PR #17 ([`51143527869`](https://github.com/r-json/CoreFlow/actions/runs/51143527869)) & PR #18 ([`51167821610`](https://github.com/r-json/CoreFlow/actions/runs/51167821610)) | **PASS** |
| **DoD-06** | Week 1 Design Plan, Release Notes, Closure Pack, and Retrospective committed and merged via PR #17. | [PR #17](https://github.com/r-json/CoreFlow/pull/17) merged into `main`; updated closure docs in [PR #18](https://github.com/r-json/CoreFlow/pull/18) | **PASS** |

---

## 2. Formal Sign-Off Block

| Stakeholder Role | Name | Organization / Context | Approval Decision | Signature / Handle | Date |
| --- | --- | --- | --- | --- | --- |
| Product Owner & Lead Developer | Arjay Rosel | CoreFlow (`@r-json`) | `[ ] Approved` `[ ] Conditional` | `_______________` | `__________` |
| QA / Code Reviewer | Arjay Rosel (Self-Audit + CI Gate) | CoreFlow Engineering | `[ ] Approved` `[ ] Conditional` | `_______________` | `__________` |
| SE2 Instructor (Academic Sign-Off) | Chris Piamonte *(if submitted for PUP SE2)* | PUP CCIS — Dept. of CS | `[ ] Approved` `[ ] Revisions` | `_______________` | `__________` |
| Ecosystem Checkpoint Reviewer | Nelson Tung Lumbres | Stellar Philippines (Instawards) | `[ ] Reviewed` `[ ] Feedback Given` | `_______________` | `__________` |
