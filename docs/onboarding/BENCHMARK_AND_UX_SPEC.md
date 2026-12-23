# CoreFlow — User Onboarding Benchmark Research & UX Specification

> **Phase 0 Deliverable · Sprint 2 Onboarding Expansion (`coreflow.asia`)**
> Grounded in comparative analysis of modern developer-SaaS onboarding leaders (**Linear, Vercel, Stripe, Supabase, Clerk, Postman, Figma**) and invisible-wallet Web3 onboarding leaders (**Crossmint, Privy, Dynamic, Coinbase Smart Wallet, Stellar Passkey / CAP-33 Sponsorship**).

---

## 1. The Onboarding Problem We Observed

Early CoreFlow testing with Stellar Philippines community builders and non-crypto developers exposed four high-drop-off friction points:

1. **Address & Wallet Wall ("Varial / Stellar Address Confusion"):** Asking new users to install a classic Stellar wallet (such as Varial or Freighter), create/fund a `G...` account, and copy-paste 56-character strkeys before seeing value causes immediate confusion and abandonment.
2. **Zero Account Continuity:** `coreflow.asia` (`apps/workbench`) shipped as a purely stateless offline playground — users could not sign in with Google, save claim drafts, receive a verifiable on-chain signup receipt, or manage/delete their own workspace data.
3. **Byte-Level Cognitive Overload on First Visit:** Opening directly onto 256-byte hex maps, Unix epoch `u64` timestamps, `C...` contract digests, and `payload_encoding` flags intimidates newcomers before they understand the core idea ("sign a real-world fact off-chain → verify it on Stellar").
4. **No Guided First-Run Path:** First-time visitors lacked a structured interactive walkthrough showing *what* CoreFlow does, *why* it matters, and *how* to trigger their first "Aha!" moment (seeing a tampered byte or replay attack blocked live).

---

## 2. Deep Benchmark Synthesis: What Best-in-Class Software Does

### A. Developer & SaaS Onboarding Leaders

| Product | Signature Onboarding Mechanism | Concrete Pattern Adopted in CoreFlow |
|---|---|---|
| **Vercel** | 1-click OAuth entry → instant live preview → zero blank canvas | **"Continue with Google"** primary CTA right in the Hero & Navbar, plus instant **Live Claim Preview** above the fold so value is visible before and after login. |
| **Linear** | Calm visual hierarchy, progressive disclosure, keyboard-accessible flows | **Guided Mode vs. Pro Mode** toggle in Compose: newcomers see plain-English labels & duration presets (`15 min`, `1 hr`, `24 hr`) while Soroban pros flip to full 256-byte hex / CLI JSON in one click. |
| **Stripe** | Interactive sandbox + pre-filled realistic payloads + clear status receipts | Pre-loaded production Soroban patterns (**Compliance Gate** `compliance.kyc.v1`, **Webhook Settlement** `payments.settlement.v1`, **Signed Quote & Limit** `risk.policy.quote.v1`) + a **Stellar Registration Receipt** card with copyable hash and Stellar Expert link. |
| **Supabase** | Auto-provisioned project on OAuth + embedded non-blocking setup checklist | Auto-provisions the user's workspace and Stellar account during Google OAuth callback; embeds a collapsible **Onboarding Checklist** inside the Workspace instead of forcing unskippable blockers. |
| **Clerk** | Frictionless social login + clear security & session controls | Google OAuth 2.0 (PKCE) with `HttpOnly` revocable sessions, active session management, and explicit account/data authority controls. |
| **Postman / Figma** | Empty states as actionable templates + contextual `?` guidance | Empty drafts state displays clickable starter templates; inline `?` popovers explain `Stellar Address`, `Contract ID`, `Replay Protection`, and `Post-Quantum ML-DSA` on demand. |

### B. Invisible-Wallet Web3 & Stellar Onboarding Leaders

| Product / Standard | Signature Onboarding Mechanism | Concrete Pattern Adopted in CoreFlow |
|---|---|---|
| **Crossmint & Privy** | Google/email login → invisible embedded wallet provisioned automatically; exportable key escape hatch | Google Sign-In auto-generates an Ed25519 Stellar keypair encrypted with AES-256-GCM envelope encryption; users enter immediately with zero wallet extension, yet can **export their secret key anytime** into Varial/Freighter. |
| **Coinbase Smart Wallet & Paymasters** | Total gas/reserve abstraction — users never hit "insufficient balance" on Day 1 | **Stellar CAP-33 Sponsored Reserves** (`beginSponsoringFutureReserves` → `createAccount(0 XLM)` → `endSponsoringFutureReserves`) covers the 1 XLM account reserve from CoreFlow's Sponsor Treasury so every user gets a live on-chain Stellar account at **0 XLM cost**. |
| **Privacy-First On-Chain Proofs** | Never write raw user PII (emails/names) to immutable public ledgers | Every signup transaction embeds a **salted `SHA-256` commitment** (`Memo.hash`) proving 1-to-1 email account creation on Stellar while preserving full **Right to Erasure** when a user deletes their account and salt from Postgres. |
| **Stellar Protocol 30 (CAP-87)** | Stage 1 post-quantum `ML-DSA` verification for `C...` smart accounts, preparing for Stage 2 `G...` signers | Multi-scheme wallet schema + interactive browser ML-DSA-65 sandbox (`@noble/post-quantum`) inside Account Security so builders understand and prepare for post-quantum Stellar accounts from Day 1. |

---

## 3. Anti-Patterns Explicitly Avoided

1. **No Freighter/Varial Wall on Entry:** Never require a browser extension or manual `G...` paste to enter CoreFlow.
2. **No Seed-Phrase Interruption Modal:** Never block signup with a 12-word mnemonic quiz; offer key export calmly inside Account Security when the user is ready.
3. **No Blocking Unskippable Tours:** First-run tutorial is interactive, concise (5 steps), keyboard-accessible (`Esc` to pause), skippable, and replayable anytime.
4. **No PII on Public Blockchain:** Raw email addresses never touch Horizon/Soroban memos or contract storage.
5. **No Compromising Offline Verification:** Visiting `/#/evidence` or using Offline Sandbox remains strictly functional without third-party network calls.

---

## 4. Target CoreFlow Onboarding Funnel (`TTFV < 60 Seconds`)

1. **Discover (`#/`)** — Visitor lands on `coreflow.asia`. Hero explains CoreFlow in restrained, technical developer copy with dual authentication paths:
   - **Primary CTAs:** `Continue with Google` (auto-provisions a managed Testnet Stellar account via CAP-33 sponsorship) and `Connect Varial Wallet` (self-custodial SEP-53 message sign-in for Stellar-native builders via `@stellar/varial-sdk@7.0.0`).
   - **Secondary CTA:** `Walkthrough` (interactive 5-step guide) or direct entry into the offline Workbench sandbox.
2. **Authenticate & On-Chain Registration (`/api/auth/google/*` or `/api/auth/varial`)** —
   - **Google Path:** OAuth 2.0 PKCE verifies email → idempotently creates Postgres user + AES-256-GCM encrypted Stellar `G...` keypair → Sponsor Relayer submits atomic CAP-33 `createAccount(0 XLM)` + `Memo.hash` registration tx on Stellar Testnet.
   - **Varial Path:** Backend issues a single-use, domain-bound, 5-minute expiring SEP-53 challenge (`platform_auth_challenges`) → user signs via `@stellar/varial-sdk` `signMessage` (no balance-moving tx prompt) → backend verifies Ed25519 signature, consumes nonce atomically, and on first sign-in logs a verifiable Stellar registration tx (`VARIAL_REGISTRATION_PAYMENT` / Testnet activation) with `Memo.hash`.
3. **Welcome & First-Run Interactive Walkthrough (`#/workspace?welcome=1`)** — 5-step guided tour:
   - **Step 1:** Review your Stellar address (Google managed or Varial self-custodial) & inspect your live Stellar Expert registration receipt.
   - **Step 2:** Select an application pattern (`Compliance Gate`, `Webhook Settlement`, or `Signed Quote & Limit`).
   - **Step 3:** Customize a claim in **Guided Mode** and watch the 5-step verification pipeline verify every check in exact contract order.
   - **Step 4 ("Aha!" Moment):** Click **Tamper 1 Byte** or **Simulate Replay (1106)** to verify contract failure modes immediately.
   - **Step 5:** Save your draft, explore **Account & Data Sovereignty** (edit, export keys/JSON, delete anytime), and run the **Protocol 30 ML-DSA-65 Lab**.
4. **Retain & Empower (`#/workspace` & `#/account`)** — Collapsible Setup Checklist persists progress; users create/edit/delete saved claim drafts, export keys or full data JSON, optionally link external `G...`/`C...` wallets, explore Post-Quantum readiness, or permanently delete their account and cryptographically shred managed keys.

---

## 5. Success Metrics & Proof Deliverables

| Metric | Target | Verification Method |
|---|---|---|
| Time to First Verified Claim (TTFV) | `< 60 seconds` from landing click | Guided Mode + 5-step interactive walkthrough |
| Dual Auth Parity | `Google OAuth PKCE` + `Varial Wallet (SEP-53)` both supported cleanly | Playwright E2E + PGlite E2E |
| On-Chain Proof Coverage | `100%` of new accounts (Google AND Varial) have confirmed Stellar tx hash | `GET /api/admin/onboarding-proof?format=json\|csv` |
| Data Sovereignty Coverage | `100%` CRUD (Create, Read/Export JSON & Key, Update Profile/Drafts, Delete & Shred) | Unit + API integration + UI tests |
| Offline Evidence Regression | `0` external network requests on `/#/evidence` | Existing Playwright `workbench.spec.ts` gate |
