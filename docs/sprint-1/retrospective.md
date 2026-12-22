# CoreFlow Kit — Sprint 1 Retrospective Document

- **Sprint Reviewed:** Sprint 1 / Week 1 (`kit/v0.2.0-alpha` · 40h Planned)
- **Facilitator:** Arjay Rosel

---

## 1. Retrospective Observations

| Retrospective Dimension | Pre-Seeded Kickoff Observations (Append Live Sprint 1 Execution Findings at Sprint Close) |
| --- | --- |
| **What Went Well** | 1. Phase A repository audit caught the payroll-app vs. CoreFlow Kit SOW mismatch **before any code was written**, preventing wasted effort on out-of-scope files.<br>2. Upgrading local `stellar-cli` from `27.1.0` to `30.1.0` and switching cleanly to `kit/v0.2.0-alpha` off `main` aligned the workstation directly with SOW Deliverable 2 (`doctor` requires `stellar-cli 30.0+`).<br>3. Dry-run packaging inspection caught missing `publishConfig.access = "public"` on npm packages and cross-directory `tests/vectors.rs` packaging risks in `packages/attest/Cargo.toml` before tagging `v0.1.1`.<br>4. `[APPEND AT SPRINT 1 CLOSE: Top execution win from Week 1]` |
| **What Didn't Go Well / Friction Points** | 1. Initial external research blueprint could not access the private Google Doc SOW or private repo, requiring a full 10-document realignment to CoreFlow Kit `v0.2.0-alpha`.<br>2. First-time npm OIDC trusted publishing and crates.io trusted-publisher bindings require manual one-time registry UI configuration outside Git.<br>3. `[APPEND AT SPRINT 1 CLOSE: Any OIDC, crates.io, or CLI packaging friction encountered]` |
| **Root-Cause Analysis** | Separating the SOW source-of-truth from repository planning docs allowed an external blueprint to extrapolate from the frozen payroll reference app instead of `docs/kit/roadmap.md`. Anchoring `CLAUDE.md` and `docs/01`–`03` directly to the approved SOW prevents any future scope drift. |

---

## 2. Concrete Action Plan for Sprint 2 (Week 2 · 40h)

| Action ID | Specific Process or Engineering Improvement | Owner | Success Metric | Target |
| --- | --- | --- | --- | --- |
| **ACT-01** | Add automated golden-file parity tests comparing `coreflow verify`, `inspect`, and `explain` directly against `apps/workbench` across all 16 canonical vectors. | Arjay Rosel | 16/16 exact parity assertions green in CI | Week 2, Day 9 |
| **ACT-02** | Enforce zero `mock_all_auths` in `packages/cli/templates/` via a scaffold template lint/assertion test and a mutation check executed in `scaffold-e2e` CI. | Arjay Rosel | 100% of scaffold mutants killed in both `--replay sequence` and `--replay unique-id` modes | Week 2, Day 13 |
| **ACT-03** | Verify `git diff --name-only main -- src prisma contracts/core-flow` is empty on every Sprint 2 PR before merge. | Arjay Rosel | Zero payroll-app diffs across all PRs | Every PR |
| **ACT-04** | Prepare recorded-RPC fixture capture scripts ahead of Sprint 3 (`@coreflow/sdk/rpc`, `coreflow state`, `coreflow simulate`) so ≥12 cases (including P23+ auto-restore & `restorePreamble`) start on Day 15. | Arjay Rosel | Fixture directory & schema ready at Sprint 3 kickoff | Week 2, Day 14 |
