# CoreFlow — Stellar Post-Quantum Readiness Architecture (Protocol 30 / CAP-87)

> **Grounded Source:** Official [`stellar/stellar-dev-skill/skills/stellar-post-quantum`](https://github.com/stellar/stellar-dev-skill/tree/main/skills/stellar-post-quantum) (`SKILL.md`, `contract-accounts.md`, `client-signing.md`) and Stellar Developer Docs verified against **Protocol 30** (Mainnet since November 23, 2026, ledger `65,633,432`), `soroban-sdk` `30.1.0`, Stellar CLI `30.1.0`, `@stellar/stellar-sdk` `17.5.0`, and `@noble/post-quantum` `0.8.0`.

---

## 1. Honest Status: Stellar's 3-Stage Quantum Preparedness Plan

Stellar classic accounts (`G...`) sign with Ed25519. Because a `G...` address *is* an Ed25519 public key (not a hash of one), classic accounts expose their public key from the moment of creation. While no quantum computer can break Ed25519 today, SDF's Quantum Preparedness Plan transitions Stellar in three stages:

| Stage | Capability | Ecosystem Status (Dec 2026) | Impact on CoreFlow |
|---|---|---|---|
| **Stage 1** | Native **ML-DSA-44 / ML-DSA-65 / ML-DSA-87** (NIST FIPS 204) verification inside Soroban smart contracts via **CAP-87** (`ml_dsa_44_verify`, `ml_dsa_65_verify`, `ml_dsa_87_verify`) | **Live** on Testnet & Mainnet (Protocol 30) | Enables post-quantum **`C...` Soroban contract accounts** (e.g., Crossmint v3, OpenZeppelin smart accounts + ML-DSA verifier, custom `__check_auth`) and future `CFCL v2` ML-DSA off-chain claims. |
| **Stage 2** | Post-quantum signers on classic **`G...` accounts** via `set_options` (same `G...` address, balance, and history; hybrid ML-DSA + Ed25519 supported) | **Planned Q1 2027** (open CAP discussions `#2057`, `#2083`, `#2088`, `#2089`) | Every Google-provisioned CoreFlow `G...` account can upgrade **in place** by attaching an ML-DSA signer without migrating addresses. |
| **Stage 3** | Network readiness to retire legacy Ed25519 transaction authorization (with recovery path for unmigrated accounts) | **Target Q2 2027** (community-governed) | CoreFlow users will already have algorithm-agnostic wallet records and guided migration flows ready. |

### Honest Boundary Statement (What Protocol 30 Protects Today vs. Doesn't)
- **What an ML-DSA signer protects today:** Actions authorized by a **`C...` Soroban contract account** through `__check_auth` (moving funds, rotating signers, upgrading contract code).
- **What stays Ed25519 until Stage 2:**
  1. Classic `G...` accounts (including Varial, Freighter classic accounts, and CoreFlow's Google-provisioned `G...` onboarding accounts).
  2. Transaction envelope **source accounts and fee payers / relayers** (which are always `G...` accounts — they pay fees for a `C...` smart account, though they cannot authorize its funds unless listed as signers).
  3. WebAuthn passkeys (secp256r1 / P-256) — passkeys are **not** post-quantum; ML-DSA must be added as an independent signer alongside them.

---

## 2. CAP-87 Host Function Specifications & Resource Budgets

| Parameter Set | Soroban Host Function | `soroban-sdk` (`>= 30.0.0`) | NIST Category | Public Key Size | Signature Size | Recommended Usage |
|---|---|---|---|---|---|---|
| **ML-DSA-44** | `verify_sig_ml_dsa_44` | `env.crypto().ml_dsa_44_verify()` | 2 | `1,312 B` | `2,420 B` | Minimum size; lower margin |
| **ML-DSA-65** | `verify_sig_ml_dsa_65` | `env.crypto().ml_dsa_65_verify()` | 3 | `1,952 B` | `3,309 B` | **CoreFlow Default** (SDF recommended baseline) |
| **ML-DSA-87** | `verify_sig_ml_dsa_87` | `env.crypto().ml_dsa_87_verify()` | 5 | `2,592 B` | `4,627 B` | High-value treasury / institutional upgrade option |

### Critical Engineering Invariants (From `stellar-post-quantum` Pitfalls)

CoreFlow enforces all 8 official pitfalls in both database design and documentation:

1. **No "Either Key" Bypass Rules:** Never allow a legacy Ed25519/passkey rule to bypass an ML-DSA rule for the same action (including admin, upgrade, and recovery paths). Require **hybrid (both)** or **ML-DSA-only** once verified.
2. **Explicit Domain-Separated Context Strings:** FIPS 204 binds a `0–255` byte context string into every pure ML-DSA signature (never HashML-DSA). CoreFlow's sandbox and future `CFCL v2` PQ preview explicitly record `ml_dsa_context` (default `coreflow-pq/v1` for CoreFlow previews, or empty `""` for the minimal `ml_dsa_account` example) so signer and contract match byte-for-byte.
3. **Mandatory 2-Pass Re-Simulation:** For Soroban smart accounts, simulation #1 records authorization entries without executing `__check_auth`. After signing with ML-DSA (`authorizeEntry`), clients **must re-simulate in enforcing mode** so resource metering accounts for ML-DSA CPU cost (~`2.74M` CPU instructions for ML-DSA-65 vs. ~`0.84M` for Ed25519) before assembling and submitting; otherwise submission fails with `INVOKE_HOST_FUNCTION_RESOURCE_LIMIT_EXCEEDED`.
4. **Byte & Event Budgets (Hash-Based `key_data`):** Because OpenZeppelin smart accounts cap external `key_data` at `256` bytes (`MAX_EXTERNAL_KEY_SIZE`, error `3013`) and storing full 1,952-byte keys increases Soroban rent (~`0.36 XLM` vs `~0.042 XLM` for Ed25519), CoreFlow stores the **32-byte `SHA-256(publicKey)` hash** (`public_key_hash`) in wallet signer records, budgeting for ~`5 KB` per ML-DSA-65 authorization payload and respecting the `16,384`-byte per-transaction contract event limit.
5. **Add → Test → Tighten in Separate Transactions (Zero Lockout):** CoreFlow models `pq_lifecycle_state` as an explicit monotonic progression (`CLASSIC_ONLY` → `PQ_SIGNER_ADDED` → `PQ_TESTED` → `PQ_ENFORCED`). Legacy signers or management rules are **never** removed in the same transaction that adds an ML-DSA signer.
6. **Zero Invented APIs:** CoreFlow never fabricates non-existent `set_options` ML-DSA classic signer types, SEP-23 ML-DSA strkeys, or unshipped OpenZeppelin ML-DSA verifiers.
7. **Seed Custody Parity:** An ML-DSA-65 keypair is deterministically derived from a **32-byte seed** (`ml_dsa65.keygen(seed)` produces a 1,952-byte public key and 4,032-byte secret key). CoreFlow's envelope-encryption module encrypts 32-byte seeds uniformly rather than storing bloated 4 KB expanded secret keys.
8. **Target-Network Cost Simulation:** Mainnet rent and fees are always simulated on Mainnet rather than extrapolated from Testnet.

---

## 3. How CoreFlow Implements Post-Quantum Readiness Today (Sprint 2)

While strictly honoring `CLAUDE.md` (**do NOT downgrade or alter `packages/attest` `soroban-sdk = "=29.0.1"` or frozen `256-byte CFCL v1` wire format** during `v0.2.0-alpha`), CoreFlow's onboarding platform implements concrete Day-1 post-quantum readiness in three layers:

1. **Algorithm-Agnostic Multi-Account Postgres Schema (`api/_lib/db/schema.ts`):**
   - `platform_wallets` supports both `CLASSIC_G` (`ED25519`) and `SOROBAN_SMART_C` (`ML_DSA_65`, `ML_DSA_87`, `HYBRID_ED25519_ML_DSA`) records per user.
   - Stores `public_key_hash` (`SHA-256` of raw public key), `ml_dsa_context`, and `pq_lifecycle_state` (`CLASSIC_ONLY` → `PQ_SIGNER_ADDED` → `PQ_TESTED` → `PQ_ENFORCED`).
2. **Interactive Browser ML-DSA-65 Sandbox (`#/account` → Post-Quantum Security Tab):**
   - Powered by **`@noble/post-quantum`** (`ml_dsa65` from `@noble/post-quantum/ml-dsa.js`).
   - Users can generate a real NIST FIPS 204 **ML-DSA-65** keypair directly in browser memory from `crypto.getRandomValues(new Uint8Array(32))`, inspect its `1,952`-byte public key and 32-byte `SHA-256` `key_data` fingerprint, sign & verify a sample Soroban authorization digest with explicit context binding (`coreflow-pq/v1`), test single-bit tamper rejection, and optionally register their public key hash to their CoreFlow profile (`POST /api/account/wallet` with `action: "register_pq_preview"`) — **without ever transmitting the ML-DSA seed to any server**.
3. **CoreFlow `CFCL v2` Post-Quantum Claim Roadmap (Post-`v0.2.0-alpha`):**
   - Once `coreflow-attest` upgrades from `soroban-sdk = "=29.0.1"` to `soroban-sdk >= 30.1.0` after the `v0.2.0-alpha` SOW freeze lifts:
     - Add an opt-in `verify_claim_mldsa65` entry point calling `env.crypto().ml_dsa_65_verify(&pk, &preimage, &sig, &ctx)` while keeping `CFCL v1` Ed25519 intact for backward compatibility.
     - Store `SHA-256(issuer_ml_dsa_pk)` in Persistent `CfaIssuerPq` storage to keep contract rent O(1), matching OpenZeppelin's 32-byte `key_data` hash pattern.
     - Enable 1-click guided upgrades from Google-provisioned `G...` accounts to Stage 2 classic ML-DSA signers (when SDF ships Stage 2) or Stage 1 `C...` Soroban smart accounts (Crossmint v3 / OpenZeppelin + audited ML-DSA verifier).
