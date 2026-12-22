# CoreFlow Kit — Sprint 1 Retrospective Document

- **Sprint Reviewed:** Sprint 1 / Week 1 (`kit/v0.2.0-alpha` · Commits `696651c`, `663ad66` · 40h Planned)
- **Facilitator:** Arjay Rosel

---

## 1. Retrospective Observations

| Retrospective Dimension | Sprint 1 Actual Execution Findings |
| --- | --- |
| **What Went Well** | 1. Phase A repository audit caught the payroll-app vs. CoreFlow Kit SOW mismatch **before any code was written**, preventing wasted effort on out-of-scope files (`src/`, `prisma/`, `contracts/core-flow/`).<br>2. Upgrading local `stellar-cli` from `27.1.0` to `30.1.0` and switching cleanly to `kit/v0.2.0-alpha` off `main` aligned the workstation directly with SOW Deliverable 2 (`doctor` requires `stellar-cli 30.0+`).<br>3. Sequencing `696651c` (`release.yml` + packaging fixes, `hasCli: false`) strictly ahead of `663ad66` (`packages/cli`) kept a clean pre-CLI `v0.1.1` proof commit isolated for PR #1.<br>4. Offline packaging dry runs (`cargo publish --dry-run --locked`, `npm pack --dry-run`) caught `packages/attest/tests/vectors.rs` bundling outside the crate and missing `publishConfig.access = "public"` before any live tag was pushed.<br>5. Building `@coreflow/cli` (`27/27` tests) directly on `node:util` `parseArgs` with exact Workbench parity (`1101–1109` + `Error(Crypto, InvalidInput)`) and strict `--json`-on-`stdout` error envelopes eliminated external CLI parser bloat and prepared Sprint 2 golden parity with zero rework. |
| **What Didn't Go Well / Friction Points** | 1. Initial external research blueprint could not access the private Google Doc SOW or private repo, requiring a 10-document realignment to CoreFlow Kit `v0.2.0-alpha`.<br>2. Neither npm Trusted Publishing nor crates.io Trusted Publishing allows creating a brand-new package via OIDC on first publish, requiring a documented one-time `0.1.0-alpha` manual bootstrap (`docs/kit/releasing.md`) before pushing `v0.1.1`.<br>3. `packages/cli/package.json` initially used `"@coreflow/sdk": "^0.1.0-alpha"`, which under npm `0.x` semver caps at `<0.2.0` and would have blocked Week 4's `0.2.0-alpha` resolution (caught during Sprint 1 review and fixed in Sprint 2 via `semverSatisfies`).<br>4. `release.yml` `clean-install` initially risked an infinite loop on vector `u64-extremes` (`nonce = u64::MAX`), and `generate-release-manifest.mjs` initially used PCRE-only `\Z` in a JS `RegExp` (both fixed before commit `696651c`). |
| **Root-Cause Analysis** | Separating SOW documentation from repo-local planning allowed early drift, while registry OIDC constraints and `0.x` semver caret boundaries are easy to overlook without offline dry-run gates and unit-tested manifest validators. Automating version, `publishConfig`, `Cargo.lock`, and semver-range checks in `scripts/verify-release-versions.mjs` moves these hazards from manual checklists to deterministic CI gates. |

---

## 2. Concrete Action Plan Carried Into Sprint 2 (Week 2 · 40h)

| Action ID | Specific Process or Engineering Improvement | Owner | Success Metric | Status / Target |
| --- | --- | --- | --- | --- |
| **ACT-01** | Add automated golden-file parity tests comparing `coreflow verify`, `inspect`, and `explain` directly against `apps/workbench` across all 16 canonical vectors. | Arjay Rosel | 16/16 exact parity assertions green in CI | Completed in Sprint 2 (`8b6d9a7`) |
| **ACT-02** | Enforce zero `mock_all_auths` in `packages/cli/templates/` via a scaffold template assertion test, CI `grep`, and a 6-mutant check executed in `scaffold-e2e` CI. | Arjay Rosel | 100% of scaffold mutants killed in both `--replay sequence` and `--replay unique-id` modes | Completed in Sprint 2 (`8b6d9a7`) |
| **ACT-03** | Enforce npm `0.x` prerelease semver range validation for `@coreflow/cli`'s `@coreflow/sdk` dependency inside `scripts/verify-release-versions.mjs`. | Arjay Rosel | Unit tests verify `0.2.0-alpha` passes `^0.2.0-alpha` and fails `^0.1.0-alpha` & `^0.2.0` | Completed in Sprint 2 (`8b6d9a7`) |
| **ACT-04** | Verify `git diff --name-only main -- src prisma contracts/core-flow` is empty on every PR before merge, and push `696651c` (`kit/v0.1.1-release-pipeline`) for live `v0.1.1` OIDC proof before tagging `v0.2.0-alpha`. | Arjay Rosel | Zero payroll-app diffs across all PRs; live `v0.1.1` green on npm & crates.io | Payroll guard active; live `v0.1.1` pending push |
