# CoreFlow Kit — Sprint 2 Release Notes (`@coreflow/cli` Complete Core + `coreflow create` Scaffold)

- **Sprint Window:** Week 2 / Sprint 2 (40 Planned Hours: 30h Dev / 10h QA · SOW Deliverable 2 Part 2 & Deliverable 3 · Milestones M1–M2)
- **Feature Branch:** `kit/v0.2.0-alpha` (off `main` at `7dd995d`)
- **Committed Sprint 2 Increment:** `8b6d9a7` — `feat(cli): add doctor, Workbench 16-vector parity, create scaffold, SEP-55 workflow, and scaffold-e2e CI` (31 files changed; commit `696651c` preserved untouched as the pre-CLI `v0.1.1` release point)
- **Distribution Status (Per Approved SOW):** In Sprint 2, `@coreflow/cli` is built, packed, smoke-tested, and uploaded as a **CI tarball artifact** (`coreflow-cli-tarballs` in `.github/workflows/kit.yml`). `@coreflow/cli` is **not** published to npm yet; its first registry publication occurs at the Week 4 `v0.2.0-alpha` tag alongside `@coreflow/sdk`, `@coreflow/test-vectors`, and `coreflow-attest`.
- **License & Status:** Apache-2.0 · Unaudited · Stellar Testnet Only
- **Remote CI Status:** GitHub Actions `cli` tarball + `scaffold-e2e` matrix (`sequence`, `unique-id`) — `[PENDING GITHUB PR #2 RUN]`

---

## Summary of Sprint 2 Increment

1. **Semver Prerelease Range Guard (`scripts/verify-release-versions.mjs`):**
   - Added `semverSatisfies()` enforcing npm `0.x` caret bounds and prerelease opt-in semantics (`0.2.0-alpha` satisfies `^0.2.0-alpha` and `=0.2.0-alpha`, and fails `^0.1.0-alpha` and `^0.2.0`) whenever `packages/cli` is present. Verified with `17/17` release script tests.
2. **`coreflow doctor` (`packages/cli/src/commands/doctor.ts`):**
   - Validates Node.js (`>=22`), the exact Rust toolchain pinned in `rust-toolchain.toml` (`rustc +<pinned> --version`), `wasm32v1-none` installed on that pinned toolchain (`rustup target list --installed --toolchain <pinned>`), and Stellar CLI `30.0+` (resilient to leading `⚠️` CLI banners).
   - Emits deterministic `--json` on `stdout` and actionable `nextStep` messages with exit `0` (pass) or `1` (fail).
3. **16-Vector Workbench Golden-File Parity (`packages/cli/test/golden-parity.test.ts`, `fixtures/golden-vectors.json`):**
   - Cross-checks CLI `verify`, `inspect` (all 16 canonical vectors), and `explain` (14 queries: `1101–1109`, `Error(Crypto, InvalidInput)`, SDK errors, and unknown-code caveats) directly against `apps/workbench/src/lib/{verification,inspect,errorCatalog}.ts` and committed golden fixtures.
   - Added `@coreflow/sdk` alias in `packages/cli/vitest.config.ts` so Workbench parity tests run reliably in standalone CI jobs without requiring `apps/workbench/node_modules`.
4. **`coreflow create` Claim-Gated Contract Scaffold (`packages/cli/src/commands/create.ts` & `packages/cli/templates/`):**
   - Generates a complete Cargo workspace (`soroban-sdk = "=29.0.1"`, Rust `1.97.1`, `wasm32v1-none`) + strict TypeScript workspace for both `--replay sequence` (`1105 NonceMismatch`) and `--replay unique-id` (`1106 ClaimAlreadyUsed`).
   - Dotfile-safe npm tarball packaging (`templates/_gitignore` → `.gitignore`, `templates/_github/workflows/release-wasm.yml` → `.github/workflows/release-wasm.yml`), verified surviving inside `npm pack --dry-run --json`.
   - Default registry dependencies derive dynamically from `@coreflow/cli`'s own `package.json` version (`^<ver>` / `=<ver>`) with zero `file:`/`path` leaks (optional `--sdk-path` / `--attest-path` for CI/local dev).
   - Generated contract implements `__constructor(admin)`, admin-gated `add_issuer`, `remove_issuer`, `rotate_issuer`, `set_subject` (all via `require_admin`), and `act(claim, signature)` checking `claim_type`, `subject`, and selected `ReplayMode` before `verify_claim`, with proactive persistent/instance TTL extension and 6 mutation markers.
   - Generated tests use exact `MockAuth` / `MockAuthInvoke` (zero `mock_all_auths`), negative non-admin + empty-auth tests covering all 4 admin methods, and an executable 6-mutant `scripts/mutation-check.sh` (`6/6` mutants killed in both replay modes).
   - Ships offline TypeScript bindings generation (`npx @stellar/stellar-sdk generate --wasm ...`), env/file-only `src/sign-claim.ts`, Mainnet-refusing `src/testnet-run.ts` (refuses both Mainnet passphrase and Mainnet RPC endpoints), and a SEP-55 Sigstore WASM release workflow pinned to `actions/attest-build-provenance@4d101475d8b20a2381f78447822ac1eab6504dd8` (`v4.2.2`) with `source_repo=github:${{ github.repository }}`, `SHA256SUMS.txt`, and `workflow_dispatch`.
5. **CI Pipeline (`cli` Tarball + `scaffold-e2e` Matrix in `.github/workflows/kit.yml`):**
   - `cli` job packs `@coreflow/sdk` and `@coreflow/cli` `.tgz` tarballs, smoke-installs them in a clean temp directory (`--version`, `explain 1106`, `verify`), and uploads `coreflow-cli-tarballs`.
   - `scaffold-e2e` matrix job runs `coreflow doctor`, scaffolds from the packed tarball for both `sequence` and `unique-id`, asserts zero `mock_all_auths`, and executes `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test`, `stellar contract build`, `npm install`, `npm run bindings`, `npm run typecheck`, `npm test`, and `mutation-check.sh`.

---

## Known Limitations & Deferred Scope (Planned for Sprints 3–4)

- Live GitHub Actions `cli` + `scaffold-e2e` run awaits PR #2 push (`[PENDING GITHUB PR #2 RUN]`).
- `@coreflow/sdk/rpc`, `coreflow state`, `coreflow simulate`, ≥12 `rpc-fixtures`, and `proptest`/`fast-check` property suites (≥10,000 generated claims/language) ship in **Sprint 3 (Week 3)**.
- Malformed-input property generators, seeded encoder-fault check, ≥2 Testnet runs deploying the SEP-55-attested WASM (`gh attestation verify`, `1106` replay refusal, `coreflow state` TTL, Horizon archive + SHA-256 manifest in `docs/evidence/`), executable `docs` CI guides, `v0.2.0-alpha` 4-package npm/crates.io release, and `< 5 min` video ship in **Sprint 4 (Week 4)**.
- Mainnet deployment, external audit, wire claim-format changes, and payroll app work remain explicitly out of scope.

---

## Reproducible Verification Steps

```bash
node --test scripts/verify-release-versions.test.mjs scripts/generate-release-manifest.test.mjs
(cd packages/cli && npm ci && npm run typecheck && npm test && npm run build && npm pack --dry-run)
(cd packages/attest && cargo fmt --check && cargo clippy --all-targets --all-features -- -D warnings && cargo test --all-features && SOROBAN_SDK_BUILD_SYSTEM_SUPPORTS_SPEC_SHAKING_V2=1 cargo check --target wasm32v1-none --release)
(cd packages/sdk && npm run typecheck && npm test && npm run build)
(cd packages/test-vectors && npm run check && npm test)
(cd apps/workbench && npm run typecheck && npm run format:check && npm test && npm run build)
git diff --name-only main -- src prisma contracts/core-flow
```
