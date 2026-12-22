# CoreFlow Kit — Sprint 1 Release Notes (`v0.1.1` Pipeline Proof + CLI Core)

- **Sprint Window:** Week 1 / Sprint 1 (40 Planned Hours: 30h Dev / 10h QA)
- **Target Release Tag (Pipeline Proof):** `v0.1.1` (proving trusted publishing from pure v0.1 code at commit `696651c` (`hasCli: false`) ahead of `v0.2.0-alpha`)
- **Feature Branch:** `kit/v0.2.0-alpha` (off `main` at `7dd995d`)
- **Committed Sprint 1 Increments:**
  - `696651c` — `ci(release): add OIDC trusted-publishing pipeline, manifest checks, and releasing runbook` (pre-CLI `v0.1.1` release point)
  - `663ad66` — `feat(cli): implement @coreflow/cli core commands (sign, verify, inspect, diff, explain) and CI job`
- **License & Status:** Apache-2.0 · Unaudited · Stellar Testnet Only
- **Published Registry Artifacts (M1 Proof):**
  - `@coreflow/sdk@0.1.1` — `[PENDING REMOTE v0.1.1 TAG: npmjs.com URL + npm audit signatures output]`
  - `@coreflow/test-vectors@0.1.1` — `[PENDING REMOTE v0.1.1 TAG: npmjs.com URL + npm audit signatures output]`
  - `coreflow-attest` `0.1.1` — `[PENDING REMOTE v0.1.1 TAG: crates.io URL + cargo search output]`
  - GitHub Actions `release.yml` & 4-Job `clean-install` Matrix — `[PENDING REMOTE v0.1.1 TAG: Actions Run URL]`

---

## Summary of Sprint 1 Increment

Sprint 1 delivers the registry release pipeline (Deliverable 1, part 1) and the core command set of `@coreflow/cli` (Deliverable 2, part 1) without modifying the wire v1 claim format or the frozen payroll reference application (`src/`, `prisma/`, `contracts/core-flow/` untouched):

1. **Trusted Publishing Release Pipeline (`696651c` — `.github/workflows/release.yml`, `scripts/`, `docs/kit/releasing.md`):**
   - Tag-triggered `v*` (plus `workflow_dispatch` `dry_run`) workflow enforcing tag-to-manifest parity via `scripts/verify-release-versions.mjs` and generating `SHA256SUMS.txt` + `release-metadata.json` via `scripts/generate-release-manifest.mjs`.
   - Least-privilege job permissions (`publish-npm` and `publish-crates` scoped strictly to `contents: read` + `id-token: write`; `github-release` isolated with `contents: write`).
   - npm OIDC trusted publishing (`registry-url: 'https://registry.npmjs.org'`, `package-manager-cache: false`, npm CLI `>=11.5.1` on Node `22.14+`, zero `NODE_AUTH_TOKEN`), crates.io publishing via `rust-lang/crates-io-auth-action@3268eb413133e2960fa4ae0e963ca76380c54cd9` (`v1.0.6`), and a 4-job `clean-install` matrix (Node 22/24 × Linux/macOS) verifying all 16 canonical vectors in TS & Rust (including `u64::MAX -> NonceOverflow`).
   - Documented the one-time `0.1.0-alpha` bootstrap and Trusted Publishing setup in [`docs/kit/releasing.md`](../kit/releasing.md).
2. **Packaging Hardening (`696651c`):**
   - Added `"publishConfig": { "access": "public" }` to `@coreflow/sdk` and `@coreflow/test-vectors`.
   - Added `exclude = ["scripts/", "test_snapshots/", "tests/"]` to `packages/attest/Cargo.toml` and verified `cargo publish --dry-run --locked` offline (17 files, 28.9 KiB).
3. **`@coreflow/cli` Core (`663ad66` — `packages/cli/` + `cli` job in `.github/workflows/kit.yml`):**
   - Implemented `sign`, `verify`, `inspect`, `diff`, and `explain` using zero external CLI-parser dependencies (`node:util` `parseArgs`) with deterministic `--json` output on `stdout` across all exit codes (`0`/`1`/`2`/`3`).
   - Enforced strict secret hygiene in `sign` (loads ONLY from `--key-env` or `--key-file`, rejects `--secret`/`--key` with exit `2`, scrubs secrets from all error/JSON paths) and exact Workbench contract-order verification (`1101–1109`) in `verify`.
   - Local verification passed 100% across all offline gates (`15/15` release script tests, `27/27` CLI tests, and all existing v0.1 suites + `36/36` mutants killed).

---

## Known Limitations & Deferred Scope

- **Pending Remote M1 Proof (`[PENDING REMOTE v0.1.1 TAG]`):** Pushing PR #1 from `696651c` (`kit/v0.1.1-release-pipeline` → `main`), executing the one-time `0.1.0-alpha` registry bootstrap + Trusted Publishing binding, and tagging `v0.1.1` on GitHub remain to be executed by the maintainer once branches are pushed.
- **Sprint 2 (Week 2 — completed in `8b6d9a7`):** `coreflow doctor`, 16-vector Workbench golden-file parity, CLI CI tarball, `coreflow create` scaffold, SEP-55 workflow, and `scaffold-e2e` CI.
- **Sprint 3–4 (Weeks 3–4):** `@coreflow/sdk/rpc`, `coreflow state`, `coreflow simulate`, ≥12 `rpc-fixtures`, `proptest`/`fast-check` suites (≥10k/lang + malformed + seeded fault), ≥2 SEP-55 Testnet runs with archived Horizon evidence, executable `docs` CI guides, `v0.2.0-alpha` 4-package release, and `< 5 min` video.
- Mainnet deployment, external audit, wire claim-format changes, and payroll app work remain explicitly out of scope.

---

## Reproducible Verification Steps

```bash
node --test scripts/verify-release-versions.test.mjs scripts/generate-release-manifest.test.mjs
(cd packages/attest && cargo fmt --check && cargo clippy --all-targets --all-features -- -D warnings && cargo test --all-features && cargo publish --dry-run --locked && bash scripts/mutation-check.sh)
(cd packages/sdk && npm ci && npm run typecheck && npm test && npm run build && npm run mutation && npm pack --dry-run)
(cd packages/test-vectors && npm ci && npm run check && npm test && npm pack --dry-run)
(cd packages/cli && npm ci && npm run typecheck && npm test && npm run build)
(cd apps/workbench && npm run setup && npm run typecheck && npm run format:check && npm test && npm run build)
(cd examples/marketplace-hold/contracts/marketplace-hold && cargo test && cd ../.. && bash scripts/mutation-check.sh)
git diff --name-only main -- src prisma contracts/core-flow
```
