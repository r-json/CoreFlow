# CoreFlow — Sprint 2 Sign-Off Document

- **Sprint:** Sprint 2 / Week 2 (`kit/v0.2.0-alpha` Milestones M1–M2 + Live `coreflow.asia` User Onboarding, Protocol 30 Post-Quantum Lab & Enterprise UX / Motion Craft Expansion)
- **Deliverables Under Review:** `@coreflow/cli` CI tarball ([PR #18](https://github.com/r-json/CoreFlow/pull/18)) + Live `https://coreflow.asia` User Onboarding Platform ([PR #22](https://github.com/r-json/CoreFlow/pull/22), [PR #23](https://github.com/r-json/CoreFlow/pull/23), `f1729f7`) + Enterprise UX & Unified Motion System ([PR #24](https://github.com/r-json/CoreFlow/pull/24), `b4937de`) + 3 Confirmed Live Stellar Testnet Signup Proofs (Ledgers `6406543`, `6406544` & Live Prod `coreflow.asia` Ledger `6407292`)
- **Verification Summary:** **26/26 Sprint 2 Test Cases PASS (`100.00%`) · 11 post-closure defects fixed and deployed in [PR #26](https://github.com/r-json/CoreFlow/pull/26); 3 CLI command defects fixed and deployed in [PR #27](https://github.com/r-json/CoreFlow/pull/27); 7 carry-over defects fixed in [PR #28](https://github.com/r-json/CoreFlow/pull/28), awaiting merge · Zero Frozen-Scope Modifications · Live in Production (`https://coreflow.asia`)**

---

## 1. Definition of Done (DoD) Acceptance Gate

| Gate # | Definition of Done Criterion | Verification Evidence Required | Status (PASS / FAIL / PENDING) |
| --- | --- | --- | --- |
| **DoD-01** | All 7 Sprint 2 User Stories (`US-05`–`US-08`, `US-08A`–`US-08C` · `34 / 34 SP`) meet their Acceptance Criteria. | [`docs/sprint-2/user-story-report.md`](user-story-report.md) (`7/7` Done, `34/34 SP`) | **PASS** |
| **DoD-02** | `coreflow doctor` validates pinned toolchain (`RUSTUP_AUTO_INSTALL=0`), and CLI `verify`, `inspect`, `explain` match `apps/workbench` across all 16 canonical vectors. | `packages/cli` `37/37` tests (`golden-parity.test.ts` re-verified post-PR #24) + hosted `cli` job [`158029619781`](https://github.com/r-json/CoreFlow/actions/runs/51167821546/job/158029619781) | **PASS** |
| **DoD-03** | Packed `@coreflow/cli` tarball scaffolds both `--replay sequence` and `--replay unique-id` cleanly with zero `mock_all_auths`, `8/8` Rust tests, offline bindings, `3/3` TS tests, and `6/6` mutants killed. | [`docs/sprint-2/test-case-report.md`](test-case-report.md) (`TC-S2-005`–`TC-S2-010`) + PR #18 `scaffold-e2e` [`158029923402`](https://github.com/r-json/CoreFlow/actions/runs/51167821546/job/158029923402) & [`158029923238`](https://github.com/r-json/CoreFlow/actions/runs/51167821546/job/158029923238) | **PASS** |
| **DoD-04** | Hosted GitHub Actions `cli` tarball, `scaffold-e2e` matrix, `platform-api`, `apps/workbench` Playwright E2E, `gitleaks`, and Vercel Preview/Production gates pass across all merged Sprint 2 PRs. | PR #18 (`19/19` PASS), PR #22 (`14/14` PASS), PR #23 (`14/14` PASS), PR #24 (`14/14` PASS) + `TC-S2-011`, `TC-S2-014` | **PASS** |
| **DoD-05** | Semver prerelease guard (`17/17`) and all existing v0.1 kit suites pass (`296/296` total); zero edits to frozen `src/`, `prisma/`, `contracts/core-flow/`, `packages/attest`, `packages/sdk`, `packages/test-vectors`, or `docs/kit/claim-format.md`. | `TC-S2-001`, `TC-S2-012`, `TC-S2-013` (`0` frozen files modified across PRs #18–#24) | **PASS** |
| **DoD-06** | Live Production Onboarding Backend (`api/`, 9 Vercel Functions): Google GIS RS256 OIDC + OAuth PKCE + Varial SEP-53 auth, AES-256-GCM envelope wallet, auto-funded encrypted Testnet Sponsor Treasury, on-chain registration proofs (`Memo.hash`), OAuth legal pages (`privacy.html`, `terms.html`), founder CSV/JSON export, and user data CRUD/erasure verified in automated PGlite & live `https://coreflow.asia` production. | `TC-S2-015`–`TC-S2-018`, `TC-S2-020` (`14/14` API + PGlite E2E PASS; dev Testnet Ledgers `6406543` & `6406544` + live prod `coreflow.asia` CAP-33 tx `89786c5d...` Ledger `6407292`; `/api/health` all flags `true`) | **PASS** |
| **DoD-07** | Live `coreflow.asia` Frontend (`apps/workbench`): dual Google/Varial Sign-In, production Soroban patterns (`Compliance Gate`, `Webhook Settlement`, `Signed Quote & Limit`), Guided/Pro Compose, Workspace, 5-step walkthrough, Account Data Sovereignty Center, Protocol 30 / CAP-87 ML-DSA-65 browser lab, **and** Enterprise UX / Unified Motion System (`Cmd+K / Ctrl+K` Command Palette, `ToastProvider`, zero-jitter `CopyButton`, `layoutId` indicators, `ByteMap` flash, `VerificationPipeline5` wave + micro-shake, strict `prefers-reduced-motion`, `+6.42 kB` gzipped JS delta). | `TC-S2-019`, `TC-S2-021` (`61/61` Vitest + `17/17` Playwright E2E PASS; `0` console errors; `0` horizontal scroll; `0` external requests on `/#/evidence`; live prod serving `assets/index-qTKwhiZd.js`) | **PASS** |
| **DoD-08** | Updated Week 2 Design Plan (`docs/03-software-design-plan-week2.md`), onboarding & motion specs (`docs/onboarding/*`), and rebuilt Sprint 2 Closure Pack (Markdown + XeLaTeX PDFs) indexed in `docs/README.md`. | `docs/03-software-design-plan-week2.md`, `docs/onboarding/*`, `docs/sprint-2/*`, `CoreFlow-Sprint-2-Closure-Pack.pdf` | **PASS** |

### Post-Closure Audit (31 December 2026)

An audit of the live onboarding flow found 11 defects after this pack was first closed: 5 High, 4 Medium and 2 Low (`DEF-S2-013` to `DEF-S2-023`). All are fixed with regression tests in [PR #26](https://github.com/r-json/CoreFlow/pull/26). DoD-06 and DoD-07 describe the original go-live checks, which did not cover these failure paths. PR #26 was merged and deployed on 31 December 2026 (`04e38bb`), with CI green on `main`. The live sign-in dialog and API responses were checked after the deploy. A follow-up check of the CLI commands shown to visitors found 3 more defects (`DEF-S2-024` to `DEF-S2-026`), fixed and deployed in [PR #27](https://github.com/r-json/CoreFlow/pull/27) (`2599474`). A final review before Week 3 found 7 more (`DEF-S2-027` to `DEF-S2-033`), fixed in [PR #28](https://github.com/r-json/CoreFlow/pull/28) and awaiting merge. Sign-off should wait until PR #28 is merged and one live Google sign-in and one live Varial sign-in have been completed.

---

## 2. Formal Sign-Off Block

| Stakeholder Role | Name | Organization / Context | Approval Decision | Signature / Handle | Date |
| --- | --- | --- | --- | --- | --- |
| Product Owner & Lead Developer | Arjay Rosel | CoreFlow (`@r-json`) | `[ ] Approved` `[ ] Conditional` | `_______________` | `__________` |
| QA / Code Reviewer | Arjay Rosel (Self-Audit + CI Gate) | CoreFlow Engineering | `[ ] Approved` `[ ] Conditional` | `_______________` | `__________` |
| Ecosystem Checkpoint Reviewer | Nelson Tung Lumbres | Stellar Philippines (Instawards) | `[ ] Reviewed` `[ ] Feedback Given` | `_______________` | `__________` |
