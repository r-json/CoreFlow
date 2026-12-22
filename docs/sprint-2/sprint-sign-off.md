# CoreFlow Kit — Sprint 2 Sign-Off Document

- **Sprint:** Sprint 2 / Week 2 (`kit/v0.2.0-alpha` · Milestones M1 Finish & M2)
- **Distribution Artifact:** `@coreflow/cli` CI tarball (`coreflow-cli-tarballs`, not published to npm until Week 4 `v0.2.0-alpha`)
- **Commit Under Review:** `8b6d9a7` (`feat(cli): add doctor, Workbench 16-vector parity, create scaffold, SEP-55 workflow, and scaffold-e2e CI`)

---

## 1. Definition of Done (DoD) Acceptance Gate

| Gate # | Definition of Done Criterion | Verification Evidence Required | Status (PASS / FAIL / PENDING) |
| --- | --- | --- | --- |
| **DoD-01** | All 4 Sprint 2 User Stories (`US-05` – `US-08`, 20 SP) meet their Acceptance Criteria. | [`docs/sprint-2/user-story-report.md`](user-story-report.md) (`4/4` complete locally) | **PASS (Local)** |
| **DoD-02** | `coreflow doctor` validates Node `>=22`, pinned `rustc +1.97.1`, `wasm32v1-none` on `1.97.1`, and Stellar CLI `30.0+`; CLI `verify`, `inspect`, and `explain` match `apps/workbench` across all 16 canonical vectors. | `packages/cli` `37/37` tests (`doctor.test.ts` 3/3, `golden-parity.test.ts` 3/3 across 16 vectors & 14 queries) + `golden-vectors.json` | **PASS** |
| **DoD-03** | Packed `@coreflow/cli` tarball scaffolds both `--replay sequence` and `--replay unique-id` cleanly with zero `mock_all_auths`, passing `cargo fmt`, `clippy`, `cargo test` (8/8), `stellar contract build`, `npm install`, offline `bindings`, `tsc`, `npm test` (3/3), and `mutation-check.sh` (`6/6` mutants killed in both modes). | [`docs/sprint-2/test-case-report.md`](test-case-report.md) (`TC-S2-005`–`TC-S2-010`, `100.00%` local SE2 Pass Rate: `13/13` executed) | **PASS (Local)** |
| **DoD-04** | GitHub Actions `cli` tarball job and `scaffold-e2e` matrix (`sequence`, `unique-id`) pass on PR #2. | GitHub Actions Run URL on PR #2 (`[PENDING GITHUB PR #2 RUN]`) | **`[PENDING GITHUB PR #2 RUN]`** |
| **DoD-05** | Semver prerelease range guard (`17/17` script tests) and all existing v0.1 kit suites pass with 0 failures; zero changes to `src/`, `prisma/`, `contracts/core-flow/`; `696651c` untouched. | `TC-S2-001`, `TC-S2-012`, `TC-S2-013` (`325/325` v0.1 kit tests green, empty payroll diff) | **PASS** |
| **DoD-06** | Week 2 Design Plan (`docs/03-software-design-plan-week2.md`) and all 6 Sprint 2 Closure Pack files committed on `kit/v0.2.0-alpha` and indexed in `docs/README.md`. | `docs/03-software-design-plan-week2.md`, `docs/sprint-2/*`, `docs/README.md` | **PASS** |

---

## 2. Formal Sign-Off Block

| Stakeholder Role | Name | Organization / Context | Approval Decision | Signature / Handle | Date |
| --- | --- | --- | --- | --- | --- |
| Product Owner & Lead Developer | Arjay Rosel | CoreFlow (`@r-json`) | `[ ] Approved` `[ ] Conditional` | `_______________` | `__________` |
| QA / Code Reviewer | Arjay Rosel (Self-Audit + CI Gate) | CoreFlow Engineering | `[ ] Approved` `[ ] Conditional` | `_______________` | `__________` |
| SE2 Instructor (Academic Sign-Off) | Chris Piamonte *(if submitted for PUP SE2)* | PUP CCIS — Dept. of CS | `[ ] Approved` `[ ] Revisions` | `_______________` | `__________` |
| Ecosystem Checkpoint Reviewer | Nelson Tung Lumbres | Stellar Philippines (Instawards) | `[ ] Reviewed` `[ ] Feedback Given` | `_______________` | `__________` |
