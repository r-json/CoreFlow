# CoreFlow — Sprint 2 Sign-Off Document

- **Sprint:** Sprint 2 / Week 2 (`kit/v0.2.0-alpha` Milestones M1–M2 + Week 2 Platform User Onboarding & Post-Quantum Readiness Expansion)
- **Deliverables Under Review:** `@coreflow/cli` CI tarball (`PR #18`) + `coreflow.asia` User Onboarding Platform (`api/` + `apps/workbench` on `feat/platform-onboarding-pq`) + Live Dual-Path Stellar Testnet Signup Proofs (Google CAP-33 `34cf674c...` & Varial SEP-53 `8219d379...`)
- **Verification Summary:** **19/19 Sprint 2 Test Cases PASS (`100.00%`) · 0 Open Defects · Zero Frozen-Scope Modifications**

---

## 1. Definition of Done (DoD) Acceptance Gate

| Gate # | Definition of Done Criterion | Verification Evidence Required | Status (PASS / FAIL / PENDING) |
| --- | --- | --- | --- |
| **DoD-01** | All 6 Sprint 2 User Stories (`US-05`–`US-08`, `US-08A`, `US-08B` · `30 / 30 SP`) meet their Acceptance Criteria. | [`docs/sprint-2/user-story-report.md`](user-story-report.md) (`6/6` Done, `30/30 SP`) | **PASS** |
| **DoD-02** | `coreflow doctor` validates pinned toolchain (`RUSTUP_AUTO_INSTALL=0`), and CLI `verify`, `inspect`, `explain` match `apps/workbench` across all 16 canonical vectors. | `packages/cli` `37/37` tests (`golden-parity.test.ts` re-verified post-onboarding) + hosted `cli` job [`158029619781`](https://github.com/r-json/CoreFlow/actions/runs/51167821546/job/158029619781) | **PASS** |
| **DoD-03** | Packed `@coreflow/cli` tarball scaffolds both `--replay sequence` and `--replay unique-id` cleanly with zero `mock_all_auths`, `8/8` Rust tests, offline bindings, `3/3` TS tests, and `6/6` mutants killed. | [`docs/sprint-2/test-case-report.md`](test-case-report.md) (`TC-S2-005`–`TC-S2-010`) + PR #18 `scaffold-e2e` [`158029923402`](https://github.com/r-json/CoreFlow/actions/runs/51167821546/job/158029923402) & [`158029923238`](https://github.com/r-json/CoreFlow/actions/runs/51167821546/job/158029923238) | **PASS** |
| **DoD-04** | GitHub Actions `cli` tarball, `scaffold-e2e` matrix, and new `platform-api` CI workflow job validate cleanly. | PR #18 CI [`51167821546`](https://github.com/r-json/CoreFlow/actions/runs/51167821546) & [`51167821610`](https://github.com/r-json/CoreFlow/actions/runs/51167821610) (19/19 PASS) + `TC-S2-011` (`kit.yml` YAML valid) | **PASS** |
| **DoD-05** | Semver prerelease guard (`17/17`) and all existing v0.1 kit suites pass (`296/296` total); zero edits to frozen `src/`, `prisma/`, `contracts/core-flow/`, `packages/attest`, `packages/sdk`, `packages/test-vectors`, or `docs/kit/claim-format.md`. | `TC-S2-001`, `TC-S2-012`, `TC-S2-013` (`FROZEN_PATHS_CHECK_OK`: `0` files modified) | **PASS** |
| **DoD-06** | Week 2 Onboarding Platform Backend (`api/`, 9 Functions): Google OAuth PKCE + Varial Wallet SEP-53 auth, AES-256-GCM envelope wallet, CAP-33 & Varial on-chain registration proofs (`Memo.hash`), founder CSV/JSON proof export, and user data CRUD/erasure pass automated + live Stellar Testnet verification. | `TC-S2-015`–`TC-S2-018` (`12/12` API + PGlite E2E PASS; live Testnet Google tx `34cf674c...` Ledger `6406543` & Varial tx `8219d379...` Ledger `6406544` archived in `docs/evidence/testnet-onboarding-sponsor-proof.json`) | **PASS** |
| **DoD-07** | Upgraded `coreflow.asia` (`apps/workbench`): dual Google/Varial Sign-In modal, restrained developer copy, production Soroban patterns (`Compliance Gate`, `Webhook Settlement`, `Signed Quote & Limit`), Guided/Pro Compose UX, Workspace, 5-step walkthrough, Account Data Sovereignty Center, and official `stellar-post-quantum` (Protocol 30 / CAP-87) ML-DSA-65 browser lab pass full unit + Playwright E2E with zero offline regressions. | `TC-S2-019` (`58/58` Vitest + `16/16` Playwright desktop/mobile E2E PASS; zero console errors; zero external requests on `/#/evidence`) | **PASS** |
| **DoD-08** | Updated Week 2 Design Plan (`docs/03-software-design-plan-week2.md`), onboarding specs (`docs/onboarding/*`), and rebuilt Sprint 2 Closure Pack (Markdown + XeLaTeX PDFs) indexed in `docs/README.md`. | `docs/03-software-design-plan-week2.md`, `docs/onboarding/*`, `docs/sprint-2/*`, `CoreFlow-Sprint-2-Closure-Pack.pdf` | **PASS** |

---

## 2. Formal Sign-Off Block

| Stakeholder Role | Name | Organization / Context | Approval Decision | Signature / Handle | Date |
| --- | --- | --- | --- | --- | --- |
| Product Owner & Lead Developer | Arjay Rosel | CoreFlow (`@r-json`) | `[ ] Approved` `[ ] Conditional` | `_______________` | `__________` |
| QA / Code Reviewer | Arjay Rosel (Self-Audit + CI Gate) | CoreFlow Engineering | `[ ] Approved` `[ ] Conditional` | `_______________` | `__________` |
| Ecosystem Checkpoint Reviewer | Nelson Tung Lumbres | Stellar Philippines (Instawards) | `[ ] Reviewed` `[ ] Feedback Given` | `_______________` | `__________` |
