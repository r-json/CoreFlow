# CoreFlow Kit — Sprint 1 Sign-Off Document

- **Sprint:** Sprint 1 / Week 1 (`kit/v0.2.0-alpha` · Milestone M1 part 1)
- **Target Proof Release Tag:** `v0.1.1` (npm + crates.io pipeline proof from v0.1 code)

---

## 1. Definition of Done (DoD) Acceptance Gate

| Gate # | Definition of Done Criterion | Verification Evidence Required | Status (PASS / FAIL / PENDING) |
| --- | --- | --- | --- |
| **DoD-01** | Committed Sprint 1 User Stories (`US-01` – `US-04`) meet all Acceptance Criteria or are formally deferred to Sprint 2. | `docs/sprint-1/user-story-report.md` | `[PENDING]` |
| **DoD-02** | `.github/workflows/release.yml` publishes `0.1.1` of `@coreflow/sdk`, `@coreflow/test-vectors`, and `coreflow-attest` with passing `npm audit signatures`, `cargo search`, and 4-job `clean-install` matrix. | GitHub Actions `release.yml` Run URL + npm/crates.io links | `[PENDING]` |
| **DoD-03** | `packages/cli` (`sign`, `verify`, `inspect`, `diff`, `explain`) passes strict `tsc --noEmit`, unit tests (≥95% Pass Rate, 0 Critical/High defects), and secret-hygiene checks. | `docs/sprint-1/test-case-report.md` + CI Run URL | `[PENDING]` |
| **DoD-04** | All existing v0.1 kit suites (`coreflow-attest` 46+3 & 16/16 mutants, `@coreflow/sdk` 221 & 8/8 mutants, `@coreflow/test-vectors` 16 vectors, `apps/workbench` 52+11, `marketplace-hold` 23 & 12/12 mutants) pass with 0 failures. | `.github/workflows/kit.yml` Run URL | `[PENDING]` |
| **DoD-05** | Scope & security discipline confirmed: zero modifications to `src/`, `prisma/`, `contracts/core-flow/`; wire v1 claim format unchanged; `gitleaks` scan clean. | `git diff --stat main` + `gitleaks` CI Run | `[PENDING]` |
| **DoD-06** | Week 1 Design Plan, Release Notes, Closure Pack, and Retrospective committed on `kit/v0.2.0-alpha` and merged via PR #1. | Pull Request #1 URL + Tag `v0.1.1` | `[PENDING]` |

---

## 2. Formal Sign-Off Block

| Stakeholder Role | Name | Organization / Context | Approval Decision | Signature / Handle | Date |
| --- | --- | --- | --- | --- | --- |
| Product Owner & Lead Developer | Arjay Rosel | CoreFlow (`@r-json`) | `[ ] Approved` `[ ] Conditional` | `_______________` | `__________` |
| QA / Code Reviewer | Arjay Rosel (Self-Audit + CI Gate) | CoreFlow Engineering | `[ ] Approved` `[ ] Conditional` | `_______________` | `__________` |
| SE2 Instructor (Academic Sign-Off) | Chris Piamonte *(if submitted for PUP SE2)* | PUP CCIS — Dept. of CS | `[ ] Approved` `[ ] Revisions` | `_______________` | `__________` |
| Ecosystem Checkpoint Reviewer | Stellar Philippines Chapter Lead | Stellar Philippines (Instawards) | `[ ] Reviewed` `[ ] Feedback Given` | `_______________` | `__________` |
