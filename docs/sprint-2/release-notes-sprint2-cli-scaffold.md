# CoreFlow — Sprint 2 Release Notes (`@coreflow/cli` Scaffold, Live `coreflow.asia` Onboarding & Enterprise UX)

- **Sprint Window:** Week 2 / Sprint 2 (Baseline 40.0h / 20 SP SOW Deliverable 2 Part 2 & Deliverable 3 · Milestones M1–M2 + Approved Week 2 User Onboarding, Production Activation & Enterprise UX Expansion `+16.0h` / `+14 SP`, Revised Total `56.0h` · `34 / 34 SP`)
- **Merged Pull Requests & Commits on `main`:**
  - [PR #18](https://github.com/r-json/CoreFlow/pull/18) (`6a29e70`, 19/19 CI green): `@coreflow/cli` core, `doctor`, 16-vector Workbench parity, `coreflow create` scaffold, SEP-55 workflow & `scaffold-e2e` matrix CI
  - [PR #19](https://github.com/r-json/CoreFlow/pull/19)–[PR #21](https://github.com/r-json/CoreFlow/pull/21) (`bb8814a`, `e423c65`, `5b83d3a`): CoreFlow Workbench rebuild, official brand identity & Vercel production cutover
  - [PR #22](https://github.com/r-json/CoreFlow/pull/22) (`0bd8921`, 14/14 CI green): Week 2 User Onboarding Platform, dual Google + Varial SEP-53 auth, CAP-33 proof, Guided UX & Protocol 30 ML-DSA-65 lab
  - [PR #23](https://github.com/r-json/CoreFlow/pull/23) (`d00fd7c`, 14/14 CI green) + `f1729f7`: Live production activation on `https://coreflow.asia` (Google Identity Services RS256 OIDC + auto-provisioned AES-256-GCM encrypted Testnet Sponsor Treasury + `privacy.html` & `terms.html`)
  - [PR #24](https://github.com/r-json/CoreFlow/pull/24) (`b4937de`, 14/14 CI green): Enterprise UX polish, global `Cmd+K / Ctrl+K` Command Palette & unified motion system (`+6.42 kB` gzipped JS delta, `0` new npm packages)
- **Distribution & Live Status:** `@coreflow/cli` ships as a CI tarball artifact (`coreflow-cli-tarballs`, first npm publish at Week 4 `v0.2.0-alpha`); **`https://coreflow.asia`** (`apps/workbench` + `api/` 9 Vercel Node.js Fluid Compute Functions) is **live in production** on Stellar Testnet serving `assets/index-qTKwhiZd.js` with `/api/health` reporting all auth, sponsor, database, and Protocol 30 readiness flags `true`.
- **License & Status:** Apache-2.0 · Unaudited · Stellar Testnet Only
- **Verification Status:** **100% PASS (`26/26` Sprint 2 Test Cases, including PR #26, PR #27 and PR #28)**
  - Hosted PR #18 CI: CoreFlow CI [`51167821546`](https://github.com/r-json/CoreFlow/actions/runs/51167821546) (8/8 PASS), push [`51167805736`](https://github.com/r-json/CoreFlow/actions/runs/51167805736) (8/8 PASS), CoreFlow CI Pipeline [`51167821610`](https://github.com/r-json/CoreFlow/actions/runs/51167821610) (3/3 PASS)
  - Hosted PR #22, PR #23 & PR #24 CI + Vercel Checks: **14/14 PASS** on each PR (`gitleaks`, Soroban Rust contract tests, Next.js build, `apps/workbench` Playwright E2E, `api`, `cli`, `scaffold-e2e` matrix, Vercel Preview & Production)
  - Full-Stack Automated & Live Verification: `api/` **14/14** Vitest + PGlite PostgreSQL E2E PASS; `apps/workbench/` **61/61** Vitest + **17/17** Playwright real-browser E2E PASS (desktop + mobile + `reducedMotion: 'reduce'`); **3 Live Stellar Testnet Signup Proofs Confirmed** — dev CAP-33 Ledger `6406543` ([tx `34cf674c...`](https://stellar.expert/explorer/testnet/tx/34cf674c44a217336031aecbb4facf6e6fc185fe0173e954662d661037923e5f)), dev Varial SEP-53 Ledger `6406544` ([tx `8219d379...`](https://stellar.expert/explorer/testnet/tx/8219d37954b4ea129bd5faa0e11c1fec33bdab34965d13d3d55eb814bab6004e)), and **live production `coreflow.asia`** Ledger `6407292` ([tx `89786c5d...`](https://stellar.expert/explorer/testnet/tx/89786c5d726b6d3e7484babddca72f83222c8eda65b88133285a934c1787eb98))

---

## Summary of Sprint 2 Increment

### Part A — CoreFlow CLI Core & `coreflow create` Scaffold (PR #18)

1. **Semver Prerelease Range Guard (`scripts/verify-release-versions.mjs`):**
   - Added `semverSatisfies()` enforcing npm `0.x` caret bounds and prerelease opt-in semantics (`17/17` release script tests under `scripts/tests/`).
2. **`coreflow doctor` (`packages/cli/src/commands/doctor.ts`):**
   - Read-only validation (`RUSTUP_AUTO_INSTALL=0`) of Node.js `>=22`, pinned Rust `1.97.1`, `wasm32v1-none`, and Stellar CLI `30.0+` with deterministic `--json`.
3. **16-Vector Workbench Golden-File Parity (`packages/cli/test/golden-parity.test.ts`):**
   - Cross-checks CLI `verify`, `inspect`, and `explain` against `apps/workbench` across all 16 canonical vectors and 14 error queries (`37/37` CLI tests green, re-verified post-PR #24).
4. **`coreflow create` Claim-Gated Contract Scaffold (`packages/cli/src/commands/create.ts`):**
   - Generates Cargo (`soroban-sdk = "=29.0.1"`) + TypeScript workspaces for both `--replay sequence` and `--replay unique-id`, zero `mock_all_auths`, exact-auth + negative tests (`8/8`), 6-mutant `mutation-check.sh` (`6/6` mutants killed), offline `@stellar/stellar-sdk generate` bindings, env/file-only `sign-claim.ts`, Mainnet-refusing `testnet-run.ts`, and SEP-55 Sigstore WASM release workflow.
5. **Hosted `cli` Tarball & `scaffold-e2e` Matrix CI (`.github/workflows/kit.yml`):**
   - Both `sequence` ([`158029923402`](https://github.com/r-json/CoreFlow/actions/runs/51167821546/job/158029923402)) and `unique-id` ([`158029923238`](https://github.com/r-json/CoreFlow/actions/runs/51167821546/job/158029923238)) passed end-to-end on GitHub Actions.

### Part B — Week 2 User Onboarding Platform & Post-Quantum Readiness (PR #22)

6. **Deep Onboarding Benchmark & UX Architecture (`docs/onboarding/BENCHMARK_AND_UX_SPEC.md`, `ARCHITECTURE_AND_SETUP.md`):**
   - Synthesized onboarding craft from Linear, Vercel, Stripe, Supabase, Clerk, Crossmint, Privy, and Coinbase Smart Wallet to eliminate day-one Varial/Freighter address walls and achieve `< 60s` Time-to-First-Value.
7. **Dual Authentication (Google + Varial SEP-53) & Verifiable On-Chain Signup Proof (`api/`):**
   - Added 9 isolated Vercel Node.js Fluid Compute Functions (`api/package.json`, Drizzle ORM + Neon Serverless / `pg` `platform_*` schema; zero touches to frozen `src/`, `prisma/`, `contracts/core-flow/`, or `packages/*`).
   - **Google Path:** Idempotently generates an Ed25519 Stellar keypair, encrypts its 32-byte seed using **AES-256-GCM envelope encryption**, and submits an atomic **CAP-33 Sponsored Reserves** transaction (`beginSponsoringFutureReserves` → `createAccount(0 XLM)` → `endSponsoringFutureReserves`) with a privacy-preserving `Memo.hash` signup commitment (`SHA-256` with per-user salt — zero raw email PII on-chain).
   - **Varial Wallet Path (`@stellar/varial-sdk@7.0.0`):** Self-custodial developers authenticate via a single-use, domain-bound, 5-minute expiring **SEP-53** message challenge (`platform_auth_challenges`, consumed atomically to block replay; zero balance-moving prompts) with on-chain registration proof (`Memo.hash`).
   - Added protected Founder/Auditor Onboarding Proof Export (`GET /api/admin/onboarding-proof?format=json|csv`) and strict Testnet default (`COREFLOW_ALLOW_MAINNET=1` opt-in + daily sponsor cap).
8. **New-User-Friendly UX, Production Patterns & Interactive 5-Step Walkthrough (`apps/workbench`):**
   - Upgraded `LandingNavbar`, `BlueprintHero`, `SignInModal`, and `OnboardingStrip` with restrained developer-tooling copy and three production Soroban patterns (**Compliance Gate** `compliance.kyc.v1`, **Webhook Settlement** `payments.settlement.v1`, **Signed Quote & Limit** `risk.policy.quote.v1`).
   - Added **Guided Mode vs. Pro Mode**, expiry presets (`15 min`, `1 hour`, `24 hours`), `?` `HelpTip` popovers, Workspace (`#/workspace`), collapsible `OnboardingChecklist`, interactive 5-step `OnboardingTour`, and full data sovereignty in `#/account` (profile/draft CRUD, JSON export, secret key export, external wallet link, session revocation, and 2-step permanent account deletion + cryptographic key shredding).
9. **Stellar Post-Quantum Readiness (Protocol 30 / CAP-87 ML-DSA · `docs/onboarding/POST_QUANTUM_READINESS.md`):**
   - Ingested the official [`stellar-post-quantum`](https://github.com/stellar/stellar-dev-skill/tree/main/skills/stellar-post-quantum) skill documentation, designed multi-scheme `platform_wallets` (`ED25519`, `ML_DSA_65`, `ML_DSA_87`, `HYBRID_ED25519_ML_DSA`) + monotonic `pq_lifecycle_state`, and shipped a live in-browser **FIPS 204 ML-DSA-65 Lab** (`#/account`, `@noble/post-quantum`, `1,952B` pubkey / `3,309B` sig / tamper & context checks).

### Part C — Production Go-Live Activation & Enterprise UX / Motion Craft (PR #23, `f1729f7`, PR #24)

10. **Google Identity Services (GIS) RS256 OIDC & Auto-Funded Encrypted Testnet Sponsor Treasury (PR #23 `d00fd7c` + `f1729f7`):**
    - Activated zero-secret **Google Identity Services (GIS) RS256 OIDC** on `https://coreflow.asia` (`client_id` verified server-side against Google JWKS + signed `HttpOnly` nonce cookie, retaining OAuth PKCE fallback) and an **auto-provisioned AES-256-GCM encrypted Testnet Sponsor Treasury** stored in Postgres (`platform_system_config`, Friendbot-funded on Testnet, strictly refused on Mainnet).
    - Published `https://coreflow.asia/privacy.html` and `https://coreflow.asia/terms.html` (`f1729f7`, both `HTTP/2 200`) for Google Cloud OAuth **In production / External** verification.
    - Verified live end-to-end production signup on `https://coreflow.asia`: Testnet Sponsor `GB4FAYEBSRNIJTNKGZE3LNC3HUWOYBLCDZOP4LLKLCFNI65E5JFSDCHZ` confirmed CAP-33 tx `89786c5d726b6d3e7484babddca72f83222c8eda65b88133285a934c1787eb98` at Ledger `6407292` (throwaway test user subsequently deleted & shredded).
11. **Enterprise UX Polish & Unified Motion System (PR #24 `b4937de`):**
    - Authored `docs/onboarding/ENTERPRISE_UX_MOTION_SPEC.md` (Linear, Stripe, Vercel Geist, Raycast, Clerk, Supabase craft benchmarks) and centralized Framer Motion / CSS tokens in `apps/workbench/src/lib/motion.ts` and `styles.css` with comprehensive `@media (prefers-reduced-motion: reduce)` rules.
    - Shipped global `Cmd+K / Ctrl+K` **`CommandPalette`** (fuzzy search, grouped navigation & pattern actions, keyboard nav with `layoutId`, focus restoration), accessible `aria-live="polite"` **`ToastProvider`** stack (max 3 visible, `3.5s` auto-dismiss, hover-to-pause), and zero-jitter CSS-grid-locked **`CopyButton`**.
    - Added shared-element `layoutId` sliding indicators across `WorkbenchChrome`, `Account` tabs, `Compose` Guided/Pro toggle, and `BlueprintHero` pattern pills; upgraded `ByteMap` (`450ms` changed-byte highlight flash), `VerificationPipeline5` (`35ms`-staggered verification wave + restrained `180ms` horizontal micro-shake on failing checks), `SignInModal`, `HelpTip`, directional `OnboardingTour` slide + GPU `scaleX` progress bars, and `Workspace`/`Account` dimension-matched `.wb-skeleton` loaders (`0 CLS`).
    - Strictly held bundle growth to **`+6.42 kB` gzipped** (`77.25 kB` → `83.67 kB`, `< 15 KB` budget, **0 new npm dependencies**), with `61/61` Vitest, `17/17` Playwright E2E, `37/37` CLI parity, and zero external requests on `/#/evidence`.

### Part D — Post-Closure Onboarding Audit (PR #26, merged `04e38bb`)

12. **Onboarding fixes ([PR #26](https://github.com/r-json/CoreFlow/pull/26)):**
    - Failed signup transactions are retried at sign-in, and a transaction that landed without a response is adopted instead of repeated.
    - Users left without a wallet are repaired, and simultaneous sign-ins share one account and one transaction.
    - Database details no longer reach the browser or the logs.
    - Google sign-in recovers after a failed attempt or script download, and new accounts see the walkthrough.
    - No database migration, and no changes to frozen paths or the claim format.

### Part E — CLI Command Fixes (PR #27, merged `2599474`)

13. **Commands shown on the website and README ([PR #27](https://github.com/r-json/CoreFlow/pull/27)):**
    - Every one-off command uses `npx @coreflow/cli`. The unscoped `coreflow` name on npm belongs to an unrelated package.
    - Pages say the CLI is not on npm yet and link to steps that run it from the repository.
    - The `create` and `diff` examples use the flags the CLI accepts.

---

### Part F — Carry-Over Cleanup Before Week 3 (PR #28, awaiting merge)

14. **Open items from Sprints 1 and 2 ([PR #28](https://github.com/r-json/CoreFlow/pull/28)):**
    - "Copy inspect" copies a command that runs, and the site lists only the 7 commands the CLI has. `state` and `simulate` are marked as planned.
    - Every CLI sample on the landing page and the "JSON Output" tab in Compose now matches real CLI output. Tests run the CLI and compare.
    - The landing page no longer claims 10,000 generated claims per CI run. That suite is Week 3 work.
    - Deleting accounts no longer lowers the daily sponsor count. This adds one table, `platform_sponsored_signups`, created automatically. It stores no user data.
    - Setting `WALLET_ENCRYPTION_KEY` in production no longer locks wallets created before it was set.

---

## Known Limitations & Week 3 Scope

- No live Google or Varial sign-in has been completed since PR #26 was deployed.
- It is not confirmed whether `WALLET_ENCRYPTION_KEY` is set in production. Without it, the wallet key is derived from another server secret, and changing that secret would make stored Testnet wallets undecryptable. Wallets created before the key is set keep depending on that older secret.
- npm `0.1.1` was still unpublished on 31 December 2026. `coreflow-attest 0.1.1` is live on crates.io; the npm packages remain at `0.1.0-alpha`, and the 4-job `clean-install` matrix has not run.
- `https://coreflow.asia` is **live in production on Stellar Testnet** (`googleAuthConfigured: true`, `varialAuthConfigured: true`, `sponsorConfigured: true`, `databaseConfigured: true`). Publishing the Google consent screen (*External / In production*) still needs to be confirmed in Google Cloud Console (`ACT-S3-00`).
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
curl -sS https://coreflow.asia/api/health
```
