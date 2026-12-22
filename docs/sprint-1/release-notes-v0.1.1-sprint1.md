# CoreFlow Kit — Sprint 1 Release Notes (`v0.1.1` Pipeline Proof + CLI Core)

- **Sprint Window:** Week 1 / Sprint 1 (40 Planned Hours: 30h Dev / 10h QA)
- **Target Release Tag (Pipeline Proof):** `v0.1.1` (proving trusted publishing from v0.1 code ahead of `v0.2.0-alpha`)
- **Feature Branch:** `kit/v0.2.0-alpha` (off `main`)
- **License & Status:** Apache-2.0 · Unaudited · Stellar Testnet Only
- **Published Registry Artifacts (M1 Proof):**
  - `@coreflow/sdk@0.1.1` — `[PENDING PUBLISH: npmjs.com URL + npm audit signatures output]`
  - `@coreflow/test-vectors@0.1.1` — `[PENDING PUBLISH: npmjs.com URL + npm audit signatures output]`
  - `coreflow-attest` `0.1.1` — `[PENDING PUBLISH: crates.io URL + cargo search output]`

---

## Summary of Sprint 1 Increment

Sprint 1 delivers the registry release pipeline (Deliverable 1, part 1) and the core command set of `@coreflow/cli` (Deliverable 2, part 1) without modifying the wire v1 claim format or the frozen payroll reference application:

1. **Trusted Publishing Release Pipeline (`.github/workflows/release.yml`):** Tag-triggered `v*` workflow enforcing tag-to-manifest version alignment, running full verification gates, publishing npm packages via GitHub OIDC trusted publishing (`id-token: write`, npm CLI `11.5.1+`, Node `22.14+`) with automatic provenance, publishing `coreflow-attest` to crates.io via `rust-lang/crates-io-auth-action`, and running a 4-job `clean-install` verification matrix (Node 22 & 24 × Linux & macOS) across all 16 canonical vectors.
2. **Packaging Hardening:** Added `publishConfig.access = "public"` to `@coreflow/sdk` and `@coreflow/test-vectors` and crates.io `exclude` hygiene to `packages/attest/Cargo.toml`.
3. **`@coreflow/cli` Core (`packages/cli/`):** Implemented `sign`, `verify`, `inspect`, `diff`, and `explain` with deterministic `--json` output, documented exit codes (`0`/`1`/`2`/`3`), secret-free CLI flag discipline (env/file secret loading only), and contract-order verification reporting (`1101–1109`).

---

## Known Limitations & Deferred Scope (Planned for Sprints 2–4)

- `coreflow doctor`, Workbench 16-vector golden-file parity suite, CLI tarball CI, and `coreflow create` scaffold ship in **Sprint 2 (Week 2)**.
- `@coreflow/sdk/rpc`, `coreflow state`, `coreflow simulate`, ≥12 `rpc-fixtures`, and `proptest`/`fast-check` property suites ship in **Sprint 3 (Week 3)**.
- Malformed-input & seeded encoder-fault checks, ≥2 SEP-55 Testnet runs with archived Horizon evidence, executable `docs` CI guides, `v0.2.0-alpha` 4-package release, and `< 5 min` video ship in **Sprint 4 (Week 4)**.
- Mainnet deployment, external audit, wire claim-format changes, and payroll app work remain explicitly out of scope.

---

## Reproducible Verification Steps

```bash
(cd packages/attest && cargo fmt --check && cargo clippy --all-targets --all-features -- -D warnings && cargo test --all-features && bash scripts/mutation-check.sh)
(cd packages/sdk && npm ci && npm run typecheck && npm test && npm run build && npm run mutation)
(cd packages/test-vectors && npm ci && npm run check && npm test)
(cd packages/cli && npm ci && npm run typecheck && npm test && npm run build)
(cd apps/workbench && npm run setup && npm run typecheck && npm run format:check && npm test && npm run build)
```
