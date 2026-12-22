# CoreFlow Kit — Sprint 2 Sign-Off Document

- **Sprint:** Sprint 2 / Week 2 (`kit/v0.2.0-alpha` · Milestones M1 Finish & M2)
- **Distribution Artifact:** `@coreflow/cli` CI tarball (`coreflow-cli-tarballs`, not published to npm until Week 4 `v0.2.0-alpha`)
- **Pull Request & Commits Under Review:** [PR #18 (19/19 GitHub Actions Checks Green)](https://github.com/r-json/CoreFlow/pull/18) (`8b6d9a7`..`373f39a`)

---

## 1. Definition of Done (DoD) Acceptance Gate

| Gate # | Definition of Done Criterion | Verification Evidence Required | Status (PASS / FAIL / PENDING) |
| --- | --- | --- | --- |
| **DoD-01** | All 4 Sprint 2 User Stories (`US-05` – `US-08`, 20 SP) meet their Acceptance Criteria. | [`docs/sprint-2/user-story-report.md`](user-story-report.md) (`4/4` Done, `20/20 SP`) | **PASS** |
| **DoD-02** | `coreflow doctor` validates Node `>=22`, pinned `rustc +1.97.1` (`RUSTUP_AUTO_INSTALL=0`), `wasm32v1-none` on `1.97.1`, and Stellar CLI `30.0+`; CLI `verify`, `inspect`, and `explain` match `apps/workbench` across all 16 canonical vectors. | `packages/cli` `37/37` tests (`doctor.test.ts` 3/3, `golden-parity.test.ts` 3/3 across 16 vectors & 14 queries) + `golden-vectors.json` + hosted `cli` job [`158029619781`](https://github.com/r-json/CoreFlow/actions/runs/51167821546/job/158029619781) | **PASS** |
| **DoD-03** | Packed `@coreflow/cli` tarball scaffolds both `--replay sequence` and `--replay unique-id` cleanly with zero `mock_all_auths`, passing `cargo fmt`, `clippy`, `cargo test` (8/8), `stellar contract build`, `npm install`, offline `bindings`, `tsc`, `npm test` (3/3), and `mutation-check.sh` (`6/6` mutants killed in both modes). | [`docs/sprint-2/test-case-report.md`](test-case-report.md) (`TC-S2-005`–`TC-S2-010`, **`100.00%` SE2 Pass Rate: `14/14` executed**) | **PASS** |
| **DoD-04** | GitHub Actions `cli` tarball job and `scaffold-e2e` matrix (`sequence`, `unique-id`) pass on PR #18. | CoreFlow Kit CI PR Run [`51167821546`](https://github.com/r-json/CoreFlow/actions/runs/51167821546) (`cli` [`158029619781`](https://github.com/r-json/CoreFlow/actions/runs/51167821546/job/158029619781), `scaffold-e2e (sequence)` [`158029923402`](https://github.com/r-json/CoreFlow/actions/runs/51167821546/job/158029923402), `scaffold-e2e (unique-id)` [`158029923238`](https://github.com/r-json/CoreFlow/actions/runs/51167821546/job/158029923238)) + push Run [`51167805736`](https://github.com/r-json/CoreFlow/actions/runs/51167805736) | **PASS** |
| **DoD-05** | Semver prerelease range guard (`17/17` script tests) and all existing v0.1 kit suites + repo pipelines pass with 0 failures; zero changes to `src/`, `prisma/`, `contracts/core-flow/`; `v0.1.1` (`88b68e2`) untouched. | `TC-S2-001`, `TC-S2-012`, `TC-S2-013` + CoreFlow Kit CI [`51167821546`](https://github.com/r-json/CoreFlow/actions/runs/51167821546) & CoreFlow CI Pipeline [`51167821610`](https://github.com/r-json/CoreFlow/actions/runs/51167821610) (empty payroll diff) | **PASS** |
| **DoD-06** | Week 2 Design Plan (`docs/03-software-design-plan-week2.md`) and all 6 Sprint 2 Closure Pack files committed on `kit/v0.2.0-alpha`, pushed to PR #18, and indexed in `docs/README.md`. | `docs/03-software-design-plan-week2.md`, `docs/sprint-2/*`, `docs/README.md` on [PR #18](https://github.com/r-json/CoreFlow/pull/18) | **PASS** |

---

## 2. Formal Sign-Off Block

| Stakeholder Role | Name | Organization / Context | Approval Decision | Signature / Handle | Date |
| --- | --- | --- | --- | --- | --- |
| Product Owner & Lead Developer | Arjay Rosel | CoreFlow (`@r-json`) | `[ ] Approved` `[ ] Conditional` | `_______________` | `__________` |
| QA / Code Reviewer | Arjay Rosel (Self-Audit + CI Gate) | CoreFlow Engineering | `[ ] Approved` `[ ] Conditional` | `_______________` | `__________` |
| SE2 Instructor (Academic Sign-Off) | Chris Piamonte *(if submitted for PUP SE2)* | PUP CCIS — Dept. of CS | `[ ] Approved` `[ ] Revisions` | `_______________` | `__________` |
| Ecosystem Checkpoint Reviewer | Nelson Tung Lumbres | Stellar Philippines (Instawards) | `[ ] Reviewed` `[ ] Feedback Given` | `_______________` | `__________` |
