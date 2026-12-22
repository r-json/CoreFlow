# CoreFlow Kit — Sprint 1 Release Notes (`v0.1.1` Pipeline Proof + CLI Core)

- **Sprint Window:** Week 1 / Sprint 1 (40 Planned Hours: 30h Dev / 10h QA)
- **Target Release Tag (Pipeline Proof):** `v0.1.1` (proving trusted publishing from pure v0.1 code ahead of `v0.2.0-alpha`)
- **Feature Branch:** `kit/v0.2.0-alpha` (off `main` at `7dd995d`)
- **Pull Requests & Key Commits:**
  - **PR #1 (GitHub PR #17 — Merged):** https://github.com/r-json/CoreFlow/pull/17 (`696651c` + `d46b982`, merged into `main` at `9b9c0b7`; `v0.1.1` bump `c3e8257` + npm OIDC fix `88b68e2`)
  - **PR #2 (GitHub PR #18 — All GitHub Actions CI Green):** https://github.com/r-json/CoreFlow/pull/18 (`663ad66` `@coreflow/cli` core 5 commands + Week 2 deliverables)
  - **`release.yml` Dry Run on `main` (PASS):** https://github.com/r-json/CoreFlow/actions/runs/51144526663
- **License & Status:** Apache-2.0 · Unaudited · Stellar Testnet Only
- **Published Registry Artifacts (M1 Proof):**
  - `coreflow-attest` **`0.1.1`** — **LIVE via OIDC:** https://crates.io/crates/coreflow-attest/0.1.1 (published automatically by `rust-lang/crates-io-auth-action@v1.0.6` in https://github.com/r-json/CoreFlow/actions/runs/51153361168/job/157982392975; `cargo search coreflow-attest` lists `coreflow-attest = "0.1.1"`)
  - `@coreflow/test-vectors` — `0.1.0-alpha` bootstrap live at https://www.npmjs.com/package/@coreflow/test-vectors · `0.1.1` OIDC publish `[PENDING npm 72h RECOVERY-CODE COOLDOWN — UNLOCKS 2026-12-25 20:14 UTC]`
  - `@coreflow/sdk` — `0.1.0-alpha` bootstrap live at https://www.npmjs.com/package/@coreflow/sdk · `0.1.1` OIDC publish `[PENDING npm 72h RECOVERY-CODE COOLDOWN — UNLOCKS 2026-12-25 20:14 UTC]`
  - 4-Job `clean-install` Matrix & GitHub Release `v0.1.1` — `[PENDING npm 72h RECOVERY-CODE COOLDOWN — rerun gh run rerun 51154985113 --failed after 2026-12-25 20:14 UTC]`

---

## Summary of Sprint 1 Increment

Sprint 1 delivers the registry release pipeline (Deliverable 1, part 1) and the core command set of `@coreflow/cli` (Deliverable 2, part 1) without modifying the wire v1 claim format or the frozen payroll reference application (`src/`, `prisma/`, `contracts/core-flow/` untouched):

1. **Trusted Publishing Release Pipeline (PR #17 — `.github/workflows/release.yml`, `scripts/`, `docs/kit/releasing.md`):**
   - Tag-triggered `v*` (plus `workflow_dispatch` `dry_run`) workflow enforcing tag-to-manifest parity via `scripts/verify-release-versions.mjs` and generating `SHA256SUMS.txt` + `release-metadata.json` via `scripts/generate-release-manifest.mjs`.
   - Least-privilege job permissions (`publish-npm` and `publish-crates` scoped strictly to `contents: read` + `id-token: write`; `github-release` isolated with `contents: write`).
   - crates.io OIDC publishing proven live via `rust-lang/crates-io-auth-action@3268eb413133e2960fa4ae0e963ca76380c54cd9` (`v1.0.6`), publishing `coreflow-attest 0.1.1` with zero static tokens.
   - npm OIDC publishing configured on Node 24 (`actions/setup-node@v6`, no `registry-url` placeholder token) with idempotent version guards; awaiting completion of npm's automatic 72-hour recovery-code safety cooldown (`2026-12-25 20:14 UTC`) to finish linking Trusted Publisher settings on npmjs.com and re-run `51154985113`.
   - Documented the one-time `0.1.0-alpha` bootstrap and Trusted Publishing setup in [`docs/kit/releasing.md`](../kit/releasing.md).
2. **Packaging Hardening (PR #17):**
   - Added `"publishConfig": { "access": "public" }` to `@coreflow/sdk` and `@coreflow/test-vectors`.
   - Added `exclude = ["scripts/", "test_snapshots/", "tests/"]` to `packages/attest/Cargo.toml` and verified `cargo publish --dry-run --locked` and live crates.io `0.1.1` publish (17 files, 29.1 KiB).
3. **`@coreflow/cli` Core (`663ad66`, verified in PR #18 — `packages/cli/` + `cli` job in `.github/workflows/kit.yml`):**
   - Implemented `sign`, `verify`, `inspect`, `diff`, and `explain` using zero external CLI-parser dependencies (`node:util` `parseArgs`) with deterministic `--json` output on `stdout` across all exit codes (`0`/`1`/`2`/`3`).
   - Enforced strict secret hygiene in `sign` (loads ONLY from `--key-env` or `--key-file`, rejects `--secret`/`--key` with exit `2`, scrubs secrets from all error/JSON paths) and exact Workbench contract-order verification (`1101–1109`) in `verify`.

---

## Known Limitations & Deferred Scope

- **Pending npm 72-Hour Cooldown:** npm automatically placed account `arjayrosel` into a 72-hour read-only cooldown after a recovery-code login (unlocks **2026-12-25 20:14 UTC / 2026-12-26 04:14 PHT**). Once unlocked, linking Trusted Publishing on `@coreflow/test-vectors` & `@coreflow/sdk` and running `gh run rerun 51154985113 --failed` completes the npm `0.1.1` OIDC publish, 4-job `clean-install` matrix, and GitHub Release `v0.1.1`.
- **Sprint 2 (Week 2 — completed and CI-green in PR #18):** `coreflow doctor`, 16-vector Workbench golden-file parity, CLI CI tarball, `coreflow create` scaffold, SEP-55 workflow, and `scaffold-e2e` matrix CI.
- **Sprint 3–4 (Weeks 3–4):** `@coreflow/sdk/rpc`, `coreflow state`, `coreflow simulate`, ≥12 `rpc-fixtures`, `proptest`/`fast-check` suites (≥10k/lang + malformed + seeded fault), ≥2 SEP-55 Testnet runs with archived Horizon evidence, executable `docs` CI guides, `v0.2.0-alpha` 4-package release, and `< 5 min` video.
- Mainnet deployment, external audit, wire claim-format changes, and payroll app work remain explicitly out of scope.

---

## Reproducible Verification Steps

```bash
node --test scripts/tests/verify-release-versions.mjs scripts/tests/generate-release-manifest.mjs
cargo search coreflow-attest
(cd packages/attest && cargo fmt --check && cargo clippy --all-targets --all-features -- -D warnings && cargo test --all-features && bash scripts/mutation-check.sh)
(cd packages/sdk && npm ci && npm run typecheck && npm test && npm run build && npm run mutation && npm pack --dry-run)
(cd packages/test-vectors && npm ci && npm run check && npm test && npm pack --dry-run)
(cd packages/cli && npm run setup && npm run typecheck && npm test && npm run build)
(cd apps/workbench && npm run setup && npm run typecheck && npm run format:check && npm test && npm run build)
git diff --name-only main -- src prisma contracts/core-flow
```
