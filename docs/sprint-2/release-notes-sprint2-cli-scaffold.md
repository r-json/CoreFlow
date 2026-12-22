# CoreFlow Kit — Sprint 2 Release Notes (`@coreflow/cli` Complete Core + `coreflow create` Scaffold)

- **Sprint Window:** Week 2 / Sprint 2 (40 Planned Hours: 30h Dev / 10h QA · SOW Deliverable 2 Part 2 & Deliverable 3 · Milestones M1–M2)
- **Feature Branch & Pull Request:** `kit/v0.2.0-alpha` → `main` ([PR #18](https://github.com/r-json/CoreFlow/pull/18))
- **Committed Sprint 2 Increment:** `8b6d9a7` (`feat(cli): add doctor, Workbench 16-vector parity, create scaffold, SEP-55 workflow, and scaffold-e2e CI`), synced with `main` `v0.1.1` (`736140f`), plus live-CI hardening commits `429b76e`..`373f39a` (tag `v0.1.1` remains anchored at pre-CLI `88b68e2`)
- **Distribution Status (Per Approved SOW):** In Sprint 2, `@coreflow/cli` is built, packed, smoke-tested, and uploaded as a **CI tarball artifact** (`coreflow-cli-tarballs` in `.github/workflows/kit.yml`). `@coreflow/cli` is **not** published to npm yet; its first registry publication occurs at the Week 4 `v0.2.0-alpha` tag alongside `@coreflow/sdk`, `@coreflow/test-vectors`, and `coreflow-attest`.
- **License & Status:** Apache-2.0 · Unaudited · Stellar Testnet Only
- **Remote CI Status:** **100% PASS (19/19 GitHub Actions checks green on PR #18)**
  - CoreFlow Kit CI (PR): [`51167821546`](https://github.com/r-json/CoreFlow/actions/runs/51167821546) — `@coreflow/cli` ([`158029619781`](https://github.com/r-json/CoreFlow/actions/runs/51167821546/job/158029619781)), `scaffold-e2e (sequence)` ([`158029923402`](https://github.com/r-json/CoreFlow/actions/runs/51167821546/job/158029923402)), `scaffold-e2e (unique-id)` ([`158029923238`](https://github.com/r-json/CoreFlow/actions/runs/51167821546/job/158029923238)), `coreflow-attest`, `@coreflow/sdk`, `@coreflow/test-vectors`, `apps/workbench` (incl. Playwright E2E), `examples/marketplace-hold`
  - CoreFlow Kit CI (push): [`51167805736`](https://github.com/r-json/CoreFlow/actions/runs/51167805736) (8/8 jobs PASS)
  - CoreFlow CI Pipeline (PR): [`51167821610`](https://github.com/r-json/CoreFlow/actions/runs/51167821610) (`Build & Test Validation`, `Soroban Contract Tests`, `Secret Scan (gitleaks)` — 3/3 PASS)

---

## Summary of Sprint 2 Increment

1. **Semver Prerelease Range Guard (`scripts/verify-release-versions.mjs`):**
   - Added `semverSatisfies()` enforcing npm `0.x` caret bounds and prerelease opt-in semantics (`0.2.0-alpha` satisfies `^0.2.0-alpha` and `=0.2.0-alpha`, and fails `^0.1.0-alpha` and `^0.2.0`) whenever `packages/cli` is present. Verified with `17/17` release script tests under `scripts/tests/`.
2. **`coreflow doctor` (`packages/cli/src/commands/doctor.ts`):**
   - Validates Node.js (`>=22`), the exact Rust toolchain pinned in `rust-toolchain.toml` (`rustc +<pinned> --version` with `RUSTUP_AUTO_INSTALL=0` so probes remain strictly read-only and never trigger background toolchain downloads), `wasm32v1-none` installed on that pinned toolchain (`rustup target list --installed --toolchain <pinned>`), and Stellar CLI `30.0+` (resilient to leading `⚠️` CLI banners).
   - Emits deterministic `--json` on `stdout` and actionable `nextStep` messages with exit `0` (pass) or `1` (fail).
3. **16-Vector Workbench Golden-File Parity (`packages/cli/test/golden-parity.test.ts`, `fixtures/golden-vectors.json`):**
   - Cross-checks CLI `verify`, `inspect` (all 16 canonical vectors), and `explain` (14 queries: `1101–1109`, `Error(Crypto, InvalidInput)`, SDK errors, and unknown-code caveats) directly against `apps/workbench/src/lib/{verification,inspect,errorCatalog}.ts` and committed golden fixtures.
   - Added `@coreflow/sdk` alias in `packages/cli/vitest.config.ts` so Workbench parity tests run reliably in standalone CI jobs without requiring `apps/workbench/node_modules`.
4. **`coreflow create` Claim-Gated Contract Scaffold (`packages/cli/src/commands/create.ts` & `packages/cli/templates/`):**
   - Generates a complete Cargo workspace (`soroban-sdk = "=29.0.1"`, Rust `1.97.1`, `wasm32v1-none`) + strict TypeScript workspace (`vitest@^3.2.4` verified cleanly across both Node 22 / npm 10.9 and Node 24 / npm 11) for both `--replay sequence` (`1105 NonceMismatch`) and `--replay unique-id` (`1106 ClaimAlreadyUsed`).
   - Dotfile-safe npm tarball packaging (`templates/_gitignore` → `.gitignore`, `templates/_github/workflows/release-wasm.yml` → `.github/workflows/release-wasm.yml`), verified surviving inside `npm pack --dry-run --json`.
   - Default registry dependencies derive dynamically from `@coreflow/cli`'s own `package.json` version (`^<ver>` / `=<ver>`, currently `0.1.1`) with zero `file:`/`path` leaks (optional `--sdk-path` / `--attest-path` for CI/local dev).
   - Generated contract implements `__constructor(admin)`, admin-gated `add_issuer`, `remove_issuer`, `rotate_issuer`, `set_subject` (all via `require_admin`), and `act(claim, signature)` checking `claim_type`, `subject`, and selected `ReplayMode` before `verify_claim`, with proactive persistent/instance TTL extension and 6 mutation markers.
   - Generated tests use exact `MockAuth` / `MockAuthInvoke` (zero `mock_all_auths`), negative non-admin + empty-auth tests covering all 4 admin methods, and an executable 6-mutant `scripts/mutation-check.sh` (`6/6` mutants killed in both replay modes).
   - Ships offline TypeScript bindings generation (`npx @stellar/stellar-sdk generate --wasm ...`), env/file-only `src/sign-claim.ts`, Mainnet-refusing `src/testnet-run.ts` (refuses both Mainnet passphrase and Mainnet RPC endpoints), and a SEP-55 Sigstore WASM release workflow pinned to `actions/attest-build-provenance@4d101475d8b20a2381f78447822ac1eab6504dd8` (`v4.2.2`) with `source_repo=github:${{ github.repository }}`, `SHA256SUMS.txt`, and `workflow_dispatch`.
5. **CI Pipeline (`cli` Tarball + `scaffold-e2e` Matrix in `.github/workflows/kit.yml`):**
   - `cli` job packs `@coreflow/sdk` and `@coreflow/cli` `.tgz` tarballs, smoke-installs them in a clean temp directory (`--version`, `explain 1106`, `verify`), and uploads `coreflow-cli-tarballs` — verified live on GitHub Actions PR #18 ([`158029619781`](https://github.com/r-json/CoreFlow/actions/runs/51167821546/job/158029619781)).
   - `scaffold-e2e` matrix job runs live `coreflow doctor`, scaffolds from the packed tarball using the packed `$SDK_TGZ` for both `sequence` ([`158029923402`](https://github.com/r-json/CoreFlow/actions/runs/51167821546/job/158029923402)) and `unique-id` ([`158029923238`](https://github.com/r-json/CoreFlow/actions/runs/51167821546/job/158029923238)), asserts zero `mock_all_auths`, and executes `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test`, `stellar contract build`, `npm install`, `npm run bindings`, `npm run typecheck`, `npm test`, and `mutation-check.sh` (`6/6` mutants killed in both modes).

---

## Known Limitations & Deferred Scope (Planned for Sprints 3–4)

- The pre-existing legacy `Vercel` preview check on PR #18 reflects an unrelated Next.js payroll deployment configuration issue already present on `main` (e.g., PR #14); all 19 GitHub Actions checks across `CoreFlow Kit CI` and `CoreFlow CI Pipeline` pass 100%.
- `@coreflow/sdk/rpc`, `coreflow state`, `coreflow simulate`, ≥12 `rpc-fixtures`, and `proptest`/`fast-check` property suites (≥10,000 generated claims/language) ship in **Sprint 3 (Week 3)**.
- Malformed-input property generators, seeded encoder-fault check, ≥2 Testnet runs deploying the SEP-55-attested WASM (`gh attestation verify`, `1106` replay refusal, `coreflow state` TTL, Horizon archive + SHA-256 manifest in `docs/evidence/`), executable `docs` CI guides, `v0.2.0-alpha` 4-package npm/crates.io release, and `< 5 min` video ship in **Sprint 4 (Week 4)**.
- Mainnet deployment, external audit, wire claim-format changes, and payroll app work remain explicitly out of scope.

---

## Reproducible Verification Steps

```bash
node --test scripts/tests/verify-release-versions.mjs scripts/tests/generate-release-manifest.mjs
(cd packages/cli && npm ci && npm run typecheck && npm test && npm run build && npm pack --dry-run)
(cd packages/attest && cargo fmt --check && cargo clippy --all-targets --all-features -- -D warnings && cargo test --all-features && SOROBAN_SDK_BUILD_SYSTEM_SUPPORTS_SPEC_SHAKING_V2=1 cargo check --target wasm32v1-none --release)
(cd packages/sdk && npm run typecheck && npm test && npm run build)
(cd packages/test-vectors && npm run check && npm test)
(cd apps/workbench && npm run typecheck && npm run format:check && npm test && npm run build)
git diff --name-only main -- src prisma contracts/core-flow
```
