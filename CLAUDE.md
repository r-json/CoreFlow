# CoreFlow — Agent Orientation & Engineering Rules

**Active Scope (`kit/v0.2.0-alpha`):** CoreFlow `v0.2.0-alpha` (Apache-2.0, unaudited, Stellar Testnet only) — a developer toolkit for verifying issuer-signed off-chain Ed25519 claims inside Soroban smart contracts.

**Hard Scope Boundary (Zero Exceptions):**
- **DO NOT** modify `src/`, `prisma/`, `contracts/core-flow/`, or any legacy payroll reference app files. The payroll app is a frozen reference application and explicitly **out of scope** per the approved Instawards SOW.
- **DO NOT** modify the wire v1 claim format (`docs/kit/claim-format.md`) — 256-byte `CFCL` v1 layout is frozen for `v0.2.0-alpha`.
- **DO NOT** downgrade `packages/attest` off `soroban-sdk = "=29.0.1"` or introduce OpenZeppelin dependencies.

## Repository Map (CoreFlow)

- `packages/attest/` — `coreflow-attest` Rust crate (`soroban-sdk = "=29.0.1"`, Rust `1.97.1`, `wasm32v1-none`), issuer registry, sequence/unique-id replay protection, `MockIssuer` (`testutils`).
- `packages/sdk/` — `@coreflow/sdk` TypeScript package (encode, sign, pre-verify, decode/diff, error mapping, and `v0.2` `@coreflow/sdk/rpc` read-only inspection).
- `packages/test-vectors/` — `@coreflow/test-vectors` (independent reference encoder + 16 canonical vectors: 6 valid, 10 invalid).
- `packages/cli/` — `@coreflow/cli` (`v0.2` deliverable: `sign`, `verify`, `inspect`, `diff`, `explain`, `doctor`, `create`, `state`, `simulate` + `templates/`).
- `apps/workbench/` — Browser Workbench (Vite + React, offline-only, golden-file reference for CLI parity).
- `examples/marketplace-hold/` — Worked Soroban contract + Testnet E2E harness.
- `docs/kit/` & `docs/01`–`03` & `docs/sprint-1/` — Normative claim spec, security model, roadmap, and Instawards SOW governance docs.

## Mandatory Verification Commands (Run Before Declaring Any Task Done)

- **`coreflow-attest` (Rust):** `cd packages/attest && cargo fmt --check && cargo clippy --all-targets --all-features -- -D warnings && cargo test --all-features && SOROBAN_SDK_BUILD_SYSTEM_SUPPORTS_SPEC_SHAKING_V2=1 cargo check --target wasm32v1-none --release && bash scripts/mutation-check.sh`
- **`@coreflow/sdk` (TS):** `cd packages/sdk && npm ci && npm run typecheck && npm test && npm run build && npm run mutation`
- **`@coreflow/test-vectors`:** `cd packages/test-vectors && npm ci && npm run check && npm test`
- **`@coreflow/cli` (once created):** `cd packages/cli && npm ci && npm run typecheck && npm test && npm run build`
- **`apps/workbench`:** `cd apps/workbench && npm run setup && npm run typecheck && npm run format:check && npm test && npm run build && npm run e2e`
- **`examples/marketplace-hold`:** `cd examples/marketplace-hold/contracts/marketplace-hold && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test && cd ../.. && bash scripts/mutation-check.sh`
- **All existing suites MUST stay green (0 failures):** `coreflow-attest` (46 + 3 vector tests, 16/16 mutants), `@coreflow/sdk` (221 tests, 8/8 mutants), `@coreflow/test-vectors` (16 vectors), `apps/workbench` (52 unit/page + 11 browser tests).

## Hard Stellar, Security & Packaging Invariants

1. **Tooling & Target:** Use `stellar` CLI `30.0+` (`stellar contract build` targeting `wasm32v1-none`; NEVER `wasm32-unknown-unknown`, NEVER deprecated `soroban` binary). Pass explicit `--rpc-url https://soroban-testnet.stellar.org` and `--network-passphrase "Test SDF Network ; September 2015"` in Testnet scripts.
2. **Testnet-Only & Read-Only Safety:** `coreflow state`, `coreflow simulate`, `@coreflow/sdk/rpc`, and scaffold Testnet scripts MUST refuse Mainnet endpoints/passphrases (`Public Global Stellar Network ; September 2015`) and MUST never sign or submit transactions in read-only RPC commands.
3. **Secret Hygiene:** `coreflow sign` MUST read issuer secrets ONLY from an environment variable or explicit local file path — NEVER from CLI arguments, and NEVER print secrets to stdout/stderr/JSON/logs. Never read, print, or commit `.env` or secret keys.
4. **Soroban Contract Rules (Scaffold & Crate):**
   - Replay state (`CfaSeq`, `CfaUsed`) and issuer registry (`CfaIssuer`) MUST live in **Persistent** storage only (never Temporary) with proactive `extend_ttl`. Claim expiry comes solely from signed `expires_at`, never storage TTL.
   - Scaffold tests MUST use exact-auth mocking (`env.mock_auths` / `env.auths()`) and negative non-admin tests — **NEVER `mock_all_auths`**.
   - Error codes `1101–1109` belong exclusively to `coreflow-attest`; host contracts use codes `< 1101`.
   - Every `[profile.release]` for Soroban contracts MUST set `overflow-checks = true`.
5. **Publishing Provenance:** npm packages (`@coreflow/sdk`, `@coreflow/test-vectors`, `@coreflow/cli`) publish ONLY from `.github/workflows/release.yml` via GitHub OIDC trusted publishing (`id-token: write`, npm CLI `11.5.1+`, Node `22.14+`, `publishConfig.access = "public"`). `coreflow-attest` publishes to crates.io via `rust-lang/crates-io-auth-action`.
6. **Workflow & MCP Discipline:** Query `stellar-docs` MCP before writing unfamiliar `soroban-sdk`, `stellar-cli`, SEP-55, or Stellar RPC (`getLedgerEntries` / `simulateTransaction`) APIs. Follow **Explore → Plan → Write Failing Tests → Implement → Verify → Commit** on branch `kit/v0.2.0-alpha` (≥ 4 attributable PRs into `main`).
7. **Commit Authorship:** Commits, pull requests and squash-merge messages name only the human author. NEVER add a `Co-Authored-By` line for Claude or any other AI tool, or a "Generated with" line.
