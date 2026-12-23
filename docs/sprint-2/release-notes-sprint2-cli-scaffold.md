# CoreFlow — Sprint 2 Release Notes (`@coreflow/cli` Scaffold + Week 2 User Onboarding & Post-Quantum Platform)

- **Sprint Window:** Week 2 / Sprint 2 (Baseline 40h SOW Deliverable 2 Part 2 & Deliverable 3 · Milestones M1–M2 + Approved Week 2 User Onboarding Readiness Expansion `+12h`, Revised Total `52.0h` · `30 / 30 SP`)
- **Feature Branches & Pull Requests:**
  - `kit/v0.2.0-alpha` → `main` ([PR #18](https://github.com/r-json/CoreFlow/pull/18) — merged, 19/19 GitHub Actions checks green)
  - `feat/platform-onboarding-pq` (Week 2 User Onboarding Platform, CAP-33 Sponsored Stellar Proof & Protocol 30 ML-DSA-65 Readiness)
- **Distribution Status:** `@coreflow/cli` ships as a CI tarball artifact (`coreflow-cli-tarballs`, first npm publish at Week 4 `v0.2.0-alpha`); `coreflow.asia` (`apps/workbench` + `api/` Vercel Node.js Fluid Compute Functions) is now onboarding-ready for Week 2 builders.
- **License & Status:** Apache-2.0 · Unaudited · Stellar Testnet Only
- **Verification Status:** **100% PASS (`19/19` Sprint 2 Test Cases)**
  - Hosted PR #18 CI (`kit/v0.2.0-alpha`): CoreFlow CI [`51167821546`](https://github.com/r-json/CoreFlow/actions/runs/51167821546) (8/8 PASS), push [`51167805736`](https://github.com/r-json/CoreFlow/actions/runs/51167805736) (8/8 PASS), CoreFlow CI Pipeline [`51167821610`](https://github.com/r-json/CoreFlow/actions/runs/51167821610) (3/3 PASS)
  - Week 2 Onboarding Verification (`feat/platform-onboarding-pq`): `api/` **12/12** Vitest + PGlite PostgreSQL E2E PASS (Google OAuth + Varial SEP-53); `apps/workbench/` **58/58** Vitest + **16/16** Playwright real-browser E2E PASS (desktop + mobile); **Live Dual-Path Stellar Testnet Signup Proofs Confirmed** at Ledger `6406543` (Google CAP-33 [tx `34cf674c...`](https://stellar.expert/explorer/testnet/tx/34cf674c44a217336031aecbb4facf6e6fc185fe0173e954662d661037923e5f)) and Ledger `6406544` (Varial SEP-53 [tx `8219d379...`](https://stellar.expert/explorer/testnet/tx/8219d37954b4ea129bd5faa0e11c1fec33bdab34965d13d3d55eb814bab6004e))

---

## Summary of Sprint 2 Increment

### Part A — CoreFlow CLI Core & `coreflow create` Scaffold (PR #18)

1. **Semver Prerelease Range Guard (`scripts/verify-release-versions.mjs`):**
   - Added `semverSatisfies()` enforcing npm `0.x` caret bounds and prerelease opt-in semantics (`17/17` release script tests under `scripts/tests/`).
2. **`coreflow doctor` (`packages/cli/src/commands/doctor.ts`):**
   - Read-only validation (`RUSTUP_AUTO_INSTALL=0`) of Node.js `>=22`, pinned Rust `1.97.1`, `wasm32v1-none`, and Stellar CLI `30.0+` with deterministic `--json`.
3. **16-Vector Workbench Golden-File Parity (`packages/cli/test/golden-parity.test.ts`):**
   - Cross-checks CLI `verify`, `inspect`, and `explain` against `apps/workbench` across all 16 canonical vectors and 14 error queries (`37/37` CLI tests green).
4. **`coreflow create` Claim-Gated Contract Scaffold (`packages/cli/src/commands/create.ts`):**
   - Generates Cargo (`soroban-sdk = "=29.0.1"`) + TypeScript workspaces for both `--replay sequence` and `--replay unique-id`, zero `mock_all_auths`, exact-auth + negative tests (`8/8`), 6-mutant `mutation-check.sh` (`6/6` mutants killed), offline `@stellar/stellar-sdk generate` bindings, env/file-only `sign-claim.ts`, Mainnet-refusing `testnet-run.ts`, and SEP-55 Sigstore WASM release workflow.
5. **Hosted `cli` Tarball & `scaffold-e2e` Matrix CI (`.github/workflows/kit.yml`):**
   - Both `sequence` ([`158029923402`](https://github.com/r-json/CoreFlow/actions/runs/51167821546/job/158029923402)) and `unique-id` ([`158029923238`](https://github.com/r-json/CoreFlow/actions/runs/51167821546/job/158029923238)) passed end-to-end on GitHub Actions.

### Part B — Week 2 Platform User Onboarding & Stellar Post-Quantum Readiness (`feat/platform-onboarding-pq`)

6. **Deep Onboarding Benchmark & UX Architecture (`docs/onboarding/BENCHMARK_AND_UX_SPEC.md`, `ARCHITECTURE_AND_SETUP.md`):**
   - Synthesized best practices from Linear, Vercel, Stripe, Supabase, Clerk, Crossmint, Privy, and Coinbase Smart Wallet to eliminate day-one Varial/Freighter address walls and achieve `< 60s` Time-to-First-Value.
7. **Dual Authentication (Google OAuth PKCE + Varial Wallet SEP-53) & Verifiable On-Chain Signup Proof (`api/`):**
   - Added 9 isolated Vercel Node.js Fluid Compute Functions (`api/package.json`, Drizzle ORM + Neon Serverless / `pg` `platform_*` schema; zero touches to frozen `src/`, `prisma/`, `contracts/core-flow/`, or `packages/*`).
   - **Google Path:** OAuth 2.0 PKCE idempotently generates an Ed25519 Stellar keypair, encrypts its 32-byte seed using **AES-256-GCM envelope encryption**, and submits an atomic **CAP-33 Sponsored Reserves** transaction (`beginSponsoringFutureReserves` → `createAccount(0 XLM)` → `endSponsoringFutureReserves`) with a privacy-preserving `Memo.hash` signup commitment (`SHA-256` with per-user salt — zero raw email PII on-chain).
   - **Varial Wallet Path (`@stellar/varial-sdk@7.0.0`):** Self-custodial developers authenticate via a single-use, domain-bound, 5-minute expiring **SEP-53** message challenge (`platform_auth_challenges`, consumed atomically to prevent replay; zero balance-moving prompts). First sign-in records a verifiable Stellar registration transaction (`Memo.hash`) so 100% of signups—Google and Varial—have on-chain proof.
   - **Live Dual-Path Stellar Testnet Proofs Archived** (`docs/evidence/testnet-onboarding-sponsor-proof.json`):
     - **Google CAP-33 Account:** `GAYJQKUJUSS3ALMZHJHJWK52574VKVJ7Q6FOC6XWYNCKOOUO3HWZL3T6` (`0.0000000 XLM`, `num_sponsored: 2`) — Tx `34cf674c44a217336031aecbb4facf6e6fc185fe0173e954662d661037923e5f` (Ledger `6406543`, [`Stellar Expert`](https://stellar.expert/explorer/testnet/tx/34cf674c44a217336031aecbb4facf6e6fc185fe0173e954662d661037923e5f))
     - **Varial SEP-53 Account:** `GB7NZHULOKF45WOTENXGJKQVDR33FB2LYM52726OK3AYZ32ZAQCY2UPA` (`VARIAL_REGISTRATION_PAYMENT`) — Tx `8219d37954b4ea129bd5faa0e11c1fec33bdab34965d13d3d55eb814bab6004e` (Ledger `6406544`, [`Stellar Expert`](https://stellar.expert/explorer/testnet/tx/8219d37954b4ea129bd5faa0e11c1fec33bdab34965d13d3d55eb814bab6004e))
   - Added protected Founder/Auditor Onboarding Proof Export (`GET /api/admin/onboarding-proof?format=json|csv`) producing auditable proof tables (`authProvider`, `custodyMode`, `stellarPublicKey`, `signupTxHash`, `signupLedger`, `onChainCommitmentMemoHash`) for every onboarded account.
   - Enforced strict Testnet default with explicit `COREFLOW_ALLOW_MAINNET=1` opt-in and daily sponsor cap (`MAX_DAILY_SPONSORED_SIGNUPS`).
8. **New-User-Friendly UX, Production Patterns & Interactive 5-Step Walkthrough (`apps/workbench`):**
   - Upgraded `LandingNavbar`, `BlueprintHero`, `SignInModal`, and `OnboardingStrip` with restrained developer-tooling copy leading into **Continue with Google**, **Connect Varial Wallet**, and **Walkthrough**, featuring three production Soroban patterns (**Compliance Gate** `compliance.kyc.v1`, **Webhook Settlement** `payments.settlement.v1`, and **Signed Quote & Limit** `risk.policy.quote.v1`).
   - Added **Guided Mode vs. Pro Mode**, human-friendly expiry presets (`15 min`, `1 hour`, `24 hours`), contextual `?` `HelpTip` popovers, personal Workspace (`#/workspace`), collapsible `OnboardingChecklist`, and interactive 5-step `OnboardingTour` (with zero-network-call Offline Evidence integrity preserved).
9. **Complete User Data Authority & Sovereignty (`#/account` & `/api/account*`, `/api/drafts`):**
   - Users can create/edit/delete saved claim drafts, edit profile/preferences, export all account data as JSON, reveal/export their `S...` Stellar secret key for Varial/Freighter portability, link external `G...`/`C...` wallets, revoke active sessions, or permanently delete their account and cryptographically shred keys with two-step `DELETE` confirmation.
10. **Stellar Post-Quantum Readiness (Protocol 30 / CAP-87 ML-DSA · `docs/onboarding/POST_QUANTUM_READINESS.md`):**
    - Ingested the official [`stellar-post-quantum`](https://github.com/stellar/stellar-dev-skill/tree/main/skills/stellar-post-quantum) skill documentation.
    - Designed `platform_wallets` for multi-scheme keys (`ED25519`, `ML_DSA_65`, `ML_DSA_87`, `HYBRID_ED25519_ML_DSA`), 32-byte `SHA-256(pk)` `key_data` hashes, and monotonic `pq_lifecycle_state` transitions (`CLASSIC_ONLY` → `PQ_SIGNER_ADDED` → `PQ_TESTED` → `PQ_ENFORCED`).
    - Shipped an interactive in-browser **FIPS 204 ML-DSA-65 Lab** (`#/account`, powered by `@noble/post-quantum`) verifying `1,952`-byte pubkeys, `3,309`-byte signatures, 1-bit tamper rejection, and context-mismatch rejection without touching frozen `packages/attest` (`soroban-sdk = "=29.0.1"`).

---

## Known Limitations & Production Launch Checklist (Week 2 → Week 3)

- Production Google Sign-In & live CAP-33 Testnet sponsorship on `coreflow.asia` require configuring environment variables from `.env.workbench.example` in Vercel (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, Neon `DATABASE_URL`, `SESSION_SECRET`, `WALLET_ENCRYPTION_KEY`, `STELLAR_SPONSOR_SECRET`, `ADMIN_PROOF_SECRET`).
- `@coreflow/sdk/rpc`, `coreflow state`, `coreflow simulate`, ≥12 `rpc-fixtures`, and `proptest`/`fast-check` property suites ship in **Sprint 3 (Week 3)**.
- Mainnet deployment, external security audit, `CFCL v2` wire changes, and legacy payroll app edits remain out of scope.

---

## Reproducible Verification Steps

```bash
(cd api && npm ci && npm run typecheck && npm test && npm run test:live-sponsor)
(cd apps/workbench && npm run typecheck && npm run format:check && npm test && npm run build && npm run e2e)
(cd packages/cli && npm test)
(cd packages/sdk && npm test)
(cd packages/test-vectors && npm run check && npm test)
(cd packages/attest && cargo test --all-features)
(cd examples/marketplace-hold/contracts/marketplace-hold && cargo test)
git diff --name-only main -- src prisma contracts/core-flow packages/attest packages/sdk packages/test-vectors docs/kit/claim-format.md
```
