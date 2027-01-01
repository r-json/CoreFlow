<div align="center">

<p>
  <a href="https://coreflow.asia">
    <img src="apps/workbench/public/brand/png/mark-color.png" alt="CoreFlow logo" width="240" />
  </a>
</p>

# CoreFlow

### Let your Soroban contract trust off-chain facts — without running an oracle or funding a backend wallet.

Your backend signs a **256-byte** event — *"SEP-12 KYC approved"*, *"fiat transfer cleared"*, or *"FX quote & spend cap authorized"* — with Ed25519 (**0 XLM gas**). Your Soroban contract verifies issuer, contract binding, signed expiry, and replay protection in one call.

[![CoreFlow CI](https://github.com/r-json/CoreFlow/actions/workflows/kit.yml/badge.svg?branch=main)](https://github.com/r-json/CoreFlow/actions/workflows/kit.yml)
[![crates.io](https://img.shields.io/badge/crates.io-coreflow--attest%200.1.1-0070F3)](https://crates.io/crates/coreflow-attest)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-0A0A0A)](LICENSE)
[![Network: Stellar Testnet](https://img.shields.io/badge/network-Stellar%20Testnet-10B981)](examples/marketplace-hold)
[![Status: 0.x Alpha · Unaudited](https://img.shields.io/badge/status-0.x%20Alpha%20%C2%B7%20Unaudited-F59E0B)](docs/kit/security-model.md#audit-status)
[![Try it: coreflow.asia](https://img.shields.io/badge/try%20it-coreflow.asia-0a6cff)](https://coreflow.asia)

**[Try It](https://coreflow.asia)** · **[Quickstart](#quickstart)** · **[How It Works](#how-it-works-in-4-steps)** · **[Claim Format](docs/kit/claim-format.md)** · **[Security Model](#honest-security-model)** · **[Evidence](docs/kit/evidence.md)** · **[Roadmap](#roadmap)**

</div>

> **Status: 0.x Alpha · Unaudited · Stellar Testnet Only.**
> CoreFlow has not had an external security audit. The API and wire format may change before `1.0`. Do not use it to protect real Mainnet value.

<p align="center">
  <a href="https://coreflow.asia">
    <img src="docs/assets/landing-hero.png" alt="The CoreFlow landing page: a signed fact, and the answer a contract gives to it" width="100%" />
  </a>
</p>

---

## Real-World Use Cases

Whenever a real-world event happens off-chain, your backend signs a deterministic 256-byte receipt and lets anyone — buyer, beneficiary, or relayer — submit it on-chain:

| Scenario | Off-Chain Event | On-Chain Soroban Action | Replay Mode |
| --- | --- | --- | --- |
| **Delivery-Gated Release** ([`examples/marketplace-hold`](examples/marketplace-hold)) | Courier backend signs `"Order #42 delivered"` (`marketplace.delivery.v1`) | Releases the buyer's held payment to the seller | `unique-id` |
| **Parametric Typhoon Relief** (`PAGASA Signal No. 3`) | Relief operator signs `"Signal No. 3 raised over municipality"` (`relief.pagasa.signal.v1`) | Unlocks pre-funded relief payouts to registered farmers | `unique-id` |
| **Milestone Approval** | Reviewer backend signs `"Milestone 2 passed"` (`grant.milestone.approved.v1`) | Records milestone completion or unlocks the next escrow tranche | `sequence` |

---

## Why Not Hand-Roll `ed25519_verify`?

Calling Ed25519 takes one line. Getting cross-language byte layout, contract/network binding, persistent replay protection, and key rotation right takes weeks — and subtle bugs fail silently.

| Hand-Rolled Verification (Before) | With CoreFlow (After) |
| --- | --- |
| **Signed bytes drift** between your TypeScript signer and Rust contract, causing opaque host traps or silently dropped fields. | **Signed Off-Chain Receipts for Soroban** — one strict 256-byte wire layout (`CFCL` v1) verified byte-identical across Rust and TypeScript (0 XLM backend gas). |
| **Replayed claims** get submitted twice on the same contract, or replayed across deployments and networks. | **One-Time Use (Replay-Proof)** — built-in issuer registry (`register` / `revoke` / atomic `rotate`) plus Persistent storage markers (`CfaSeq`, `CfaUsed`) reject duplicates immediately (`1106 · ClaimAlreadyUsed`). |
| **Cross-contract replay** when the verifier trusts caller-supplied context instead of rebuilding digests on-chain. | **Locked to One Contract & Network** — `verify_claim` rebuilds `network_id` and the contract digest inside Soroban, so a claim signed for Contract A never verifies on Contract B. |
| **Storage TTL misused as expiry**, temporary replay markers disappearing on rent lapse, and `mock_all_auths` tests staying green even if an admin check is deleted. | **Real Expiry (Not Storage TTL)** — claims expire strictly by signed `issued_at`/`expires_at`, verified by exact-auth tests (`env.mock_auths`) and automated mutation suites. |

### Engineering Proof at a Glance

| `256 B` | `16 / 16` | `13 / 13` | `16` |
| --- | --- | --- | --- |
| **Fixed claim layout** — zero variable-length serialization drift | **Rust mutants killed** in `coreflow-attest` (+ `12/12` in `marketplace-hold`) | **TypeScript mutants killed** in `@coreflow/sdk` | **Shared canonical vectors** (6 valid, 10 invalid) across Rust, TS, CLI & Workbench |

---

## How It Works in 4 Steps

### 01. Scaffold

Generate a hardened Soroban workspace (`__constructor`, `add_issuer`, `act`), exact-auth unit tests (zero `mock_all_auths`), a 6-mutant check script, TypeScript bindings, and a SEP-55 release provenance workflow:

```bash
npx @coreflow/cli create my-app --replay unique-id
```

> **Not on npm yet.** `@coreflow/cli` is first published with `v0.2.0-alpha`; until then the `npx @coreflow/cli` commands on this page fail with a 404. Run the CLI from the repository instead. This creates `my-app` next to your `CoreFlow` clone:

```bash
git clone https://github.com/r-json/CoreFlow.git
cd CoreFlow/packages/cli
npm run setup && npm run build   # builds packages/sdk, then the CLI (Node.js 22+)
node dist/bin.js create ../../../my-app --replay unique-id --sdk-path ../sdk
```

Every other command works the same way: replace `npx @coreflow/cli` with `node dist/bin.js` in `packages/cli`. See [Run from the repository](packages/cli/README.md#run-from-the-repository).

### 02. Sign Off-Chain (`@coreflow/sdk` or `coreflow sign`)

Your backend signs the 256-byte fact with a standard Ed25519 key — never holding XLM or submitting a transaction:

```ts
import { Networks } from '@stellar/stellar-base';
import {
  claimType,
  issuerPublicKey,
  randomClaimId,
  sha256,
  signClaim,
  verifyClaim,
  type Claim,
} from '@coreflow/sdk';

const ctx = {
  networkPassphrase: Networks.TESTNET,
  contractId: 'CBZZ4ATLYUNXXGQHIBYRJK7ZONFWXI5RDOYMXQGDPAHR6HGHFKKL7H6K',
};

const secret = process.env.ISSUER_SECRET!;
const now = BigInt(Math.floor(Date.now() / 1000));

const claim: Claim = {
  issuer: issuerPublicKey(secret),
  claimType: claimType('marketplace.delivery.v1'),
  subject: sha256('order:42'),
  payloadHash: sha256('{"order":42,"status":"delivered"}'),
  payloadEncoding: 'raw',
  replay: { mode: 'unique-id', claimId: randomClaimId() },
  issuedAt: now,
  expiresAt: now + 900n,
};

const { signature } = signClaim(claim, ctx, secret);
verifyClaim(claim, ctx, signature); // Same off-chain pre-check as the Workbench & CLI
```

### 03. Verify On-Chain (`coreflow-attest`)

Anyone submits the claim and signature. One call enforces Issuer Registry → Network & Contract Binding → Signed Time Window → Persistent Replay Marker → Ed25519 Signature:

```rust
use coreflow_attest::{verify_claim, Claim};
use soroban_sdk::{BytesN, Env};

pub fn release(
    env: Env,
    hold_id: u32,
    claim: Claim,
    signature: BytesN<64>,
) -> Result<(), HoldError> {
    let mut hold = Self::load_hold(&env, hold_id)?;
    if claim.claim_type != Self::delivery_claim_type(&env) {
        return Err(HoldError::WrongClaimType);
    }
    if claim.subject != hold.order {
        return Err(HoldError::WrongSubject);
    }

    // 1. Issuer  2. Window  3. Expiry  4. Replay fields & Persistent state  5. Ed25519
    verify_claim(&env, &claim, &signature)?;

    hold.status = HoldStatus::Released;
    Self::transfer_to_seller(&env, &hold);
    Ok(())
}
```

### 04. Inspect & Debug (`@coreflow/cli`)

Catch `1106 · ClaimAlreadyUsed` replays, exact byte diffs, and toolchain mismatches before paying a fee — with deterministic `--json` output across all exit codes (`0`/`1`/`2`/`3`). Until the package is on npm, run these [from the repository](packages/cli/README.md#run-from-the-repository):

```bash
# Explain any Soroban contract error code (1101-1109) or host abort
npx @coreflow/cli explain 1106 --json

# Pre-verify a claim in exact Soroban contract order
npx @coreflow/cli verify --claim claim.json --signature <SIG_HEX> --network testnet --contract <CONTRACT_ID> --json

# Pinpoint the exact differing field and byte offset between two 256-byte preimages
npx @coreflow/cli diff --file-a signer.hex --file-b contract.hex

# Check Node.js, pinned Rust toolchain, wasm32v1-none, and Stellar CLI 30.0+
npx @coreflow/cli doctor --json
```

---

## Try It in Your Browser

**Live:** [coreflow.asia](https://coreflow.asia) (also mirrored on [r-json.github.io/CoreFlow](https://r-json.github.io/CoreFlow/)). It needs no account and **never asks for a real secret key.** Sign-in is optional and uses the CoreFlow API.

<p align="center">
  <a href="https://coreflow.asia/#/confirm">
    <img src="docs/assets/coreflow-confirm.png" alt="The Confirm page: a school has confirmed two students, who were paid, and a second payment to one of them was refused" width="100%" />
  </a>
</p>

- **The first page** signs a real claim in your browser. Try to fool the contract: use the claim twice, change it, send it to another contract, or send it late.
- **Programs, Confirm and Report** are an example app built on the kit: hold scholarships, medical aid or stipends until the school, clinic or trainer confirms, then pay each person once. This is practice mode. No money moves, but every confirmation is a real signed claim, checked by `@coreflow/sdk`.
- **Developers** lists the claim tools, which are also in the sidebar. **Compose** builds, signs and tries to break a claim. **Verify** shows which check fails and why. **Inspect** reads or compares the 256 signed bytes. The rest are error codes (`1101–1109`), the 16 shared test vectors and recorded Testnet runs.

Run locally with Node.js 20+:

```bash
git clone https://github.com/r-json/CoreFlow.git
cd CoreFlow/apps/workbench
npm run setup   # builds packages/sdk, then installs the Workbench
npm run dev     # open http://localhost:5173
```

---

## Accounts & Onboarding (Testnet)

Sign in at [coreflow.asia](https://coreflow.asia) to save claim drafts and follow a guided setup checklist:

- **Google** creates a Stellar Testnet account for you, with its reserve sponsored through CAP-33. The key is stored encrypted, and you can export it or delete the account.
- **Varial wallet** signs a one-time SEP-53 message. Your key stays in your wallet.

Each new account records a registration transaction on Testnet, with a link to Stellar Expert. A sign-up that failed can be finished later, and a transaction whose reply was lost is looked up on the ledger before anything is sent again.

**How accounts are protected**

- Showing a secret key or deleting an account needs a fresh sign-in.
- Roles are User, Auditor (read-only, emails hidden) and Admin. The server checks them on every request.
- A security log records sensitive actions without names, emails or wallet addresses, and shows if it was changed.
- Sign-ups, sign-ins and exports have rate limits. Sponsored sign-ups also have a daily limit.
- The browser blocks anything a page loads that is not CoreFlow's own or Google's sign-in button.

CoreFlow holds the key of accounts made with Google, so treat them as Testnet accounts only. None of this has been audited independently.

The API code is in [`api`](api). Read the [decision records](docs/adr/README.md), the [threat model](docs/onboarding/THREAT_MODEL.md), the [admin runbook](docs/onboarding/ADMIN_RUNBOOK.md) and the [launch checklist](docs/onboarding/LAUNCH_CHECKLIST.md).

---

## Packages & Tools

| Package | Role | Status |
| --- | --- | --- |
| [`coreflow-attest`](packages/attest) | Rust verifier crate (`verify_claim`, `CfaIssuer` registry with atomic `rotate`, `CfaSeq`/`CfaUsed` Persistent replay protection, `MockIssuer` `testutils`, `soroban-sdk = "=29.0.1"`, `wasm32v1-none`) | Live on [crates.io `0.1.1`](https://crates.io/crates/coreflow-attest) |
| [`@coreflow/sdk`](packages/sdk) | TypeScript SDK (Node & browser): 256-byte encode/decode, Ed25519 sign, pre-verify, preimage diff, contract error mapping (`1101–1109`), and read-only Testnet inspection (`@coreflow/sdk/rpc`) | [`0.1.0-alpha` on npm](https://www.npmjs.com/package/@coreflow/sdk) (`0.1.1` / `0.2.0-alpha` OIDC pipeline ready) |
| [`@coreflow/cli`](packages/cli) | Deterministic CLI (`sign`, `verify`, `inspect`, `diff`, `explain`, `doctor`, `create`, `state`, `simulate`) with `--json`, strict secret hygiene, Workbench golden-file parity, and SEP-55 scaffold | Shipped on `main` (CI tarball; npm publish with `v0.2.0-alpha`) |
| [`@coreflow/test-vectors`](packages/test-vectors) | Independent reference encoder and 16 canonical vectors (6 valid, 10 invalid) | [`0.1.0-alpha` on npm](https://www.npmjs.com/package/@coreflow/test-vectors) |
| [`apps/workbench`](apps/workbench) | React/Vite site and claim tools (`coreflow.asia`) with 136 unit/page tests and 47 Playwright E2E tests | Live & CI-verified |
| [`api`](api) | Testnet onboarding API: Google and Varial sign-in, sponsored accounts, saved drafts, account export and deletion, roles, and the Admin Console's data | Live & CI-verified (192 tests) |
| [`examples/marketplace-hold`](examples/marketplace-hold) | Complete delivery-gated payment hold contract + Testnet E2E harness + archived Horizon evidence | CI-verified (`24` contract tests, `12/12` mutants killed) |
| [`docs/kit`](docs/kit) | **Guides:** [Getting started](docs/kit/getting-started.md) · [Commands](docs/kit/cli.md) · [Reading a contract](docs/kit/rpc.md) · [Encoding](docs/kit/encoding.md) · [Replays](docs/kit/replay.md) · [Troubleshooting](docs/kit/troubleshooting.md). **Reference:** [Claim format spec](docs/kit/claim-format.md) · [Security model](docs/kit/security-model.md) · [Key rotation runbook](docs/kit/key-rotation.md) · [When not to use this](docs/kit/when-not-to-use.md) · [Releasing](docs/kit/releasing.md) | Guide commands run in CI |

---

## Quickstart

### Add `coreflow-attest` to a Soroban Contract

```toml
# Cargo.toml
[dependencies]
coreflow-attest = "0.1.1"
soroban-sdk = "=29.0.1"

[profile.release]
overflow-checks = true   # required for safe Soroban contract builds
```

### Run the Worked Testnet Example End-to-End

Deploys a fresh [`marketplace-hold`](examples/marketplace-hold) contract on Stellar Testnet with throwaway keys, funds a hold, signs an `"order:42"` delivery claim off-chain, verifies it on-chain to release funds, and proves a duplicate submission is refused with `1106 ClaimAlreadyUsed`:

**Prerequisites:** Node.js `22+`, pinned Rust toolchain (`wasm32v1-none`), and [Stellar CLI](https://developers.stellar.org/docs/tools/cli) `30.0+`.

```bash
git clone https://github.com/r-json/CoreFlow.git
cd CoreFlow

# 1. Build @coreflow/sdk locally
(cd packages/sdk && npm ci && npm run build)

# 2. Test and run examples/marketplace-hold on Stellar Testnet (throwaway keys)
cd examples/marketplace-hold
npm install
(cd contracts/marketplace-hold && cargo test)
npm run e2e
```

Recorded passing runs and archived Horizon responses (with SHA-256 manifests so records survive Testnet resets) live in [`examples/marketplace-hold/evidence/`](examples/marketplace-hold/evidence/testnet-e2e-20261018T020314Z.json) and [`docs/evidence/testnet-archive/kit-e2e/`](docs/evidence/testnet-archive/kit-e2e/manifest.json).

---

## Architecture

```mermaid
flowchart LR
    subgraph offchain[Off-Chain · 0 XLM Gas]
        ISS["Issuer Backend<br/>@coreflow/sdk · signClaim"]
        REL["Relayer / Client<br/>@coreflow/sdk · verifyClaim"]
    end
    subgraph soroban[Soroban · Stellar Testnet]
        HOST["Your Contract<br/>e.g. marketplace-hold"]
        ATT["coreflow-attest<br/>verify_claim"]
        REG[("CfaIssuer<br/>Persistent Storage")]
        RPL[("CfaSeq / CfaUsed<br/>Persistent Storage")]
        SAC["Stellar Asset Contract"]
    end
    ADMIN["Contract Admin"]

    ISS -- "256-byte claim + 64-byte Ed25519 sig" --> REL
    REL -- "invoke release(claim, signature)" --> HOST
    HOST --> ATT
    ATT --> REG
    ATT --> RPL
    HOST -- "transfer on Ok(())" --> SAC
    ADMIN -- "register / rotate / revoke" --> HOST
```

The signing backend never touches Stellar or holds XLM. Because the 256-byte preimage binds `network_id` and the verifying contract digest, any untrusted relayer can submit the claim without being able to redirect or replay it.

---

## Honest Security Model

Read the full threat model in [`docs/kit/security-model.md`](docs/kit/security-model.md).

### What `verify_claim` proves

- **Registered issuer:** The 32-byte Ed25519 public key is active in your contract's `CfaIssuer` registry.
- **Bound to one contract & network:** `network_id` and the contract address digest are rebuilt on-chain inside `verify_claim`.
- **Within its signed window:** `expires_at > issued_at` and ledger timestamp `<= expires_at` (never tied to Soroban storage TTL).
- **Not replayed:** Enforced in **Persistent** storage only (`CfaSeq` exact next nonce or `CfaUsed` one-time marker), so markers survive archival and cannot silently reset.

### What it does NOT independently prove

- **Real-world truth:** Your contract trusts the registered issuer key for the accuracy of the off-chain event.
- **Issuer key custody:** If your backend key leaks, revoke or atomically rotate it via `registry::revoke` / `registry::rotate` ([key rotation runbook](docs/kit/key-rotation.md)).
- **Host-contract authorization:** Your contract must still enforce admin `require_auth` around registry mutations and check `claim.claim_type`, `claim.subject`, and `claim.payload_hash`.
- **Mainnet audit readiness:** CoreFlow `0.x` alpha is **unaudited** and supports **Stellar Testnet only**.

---

## Track Record

CoreFlow is built by [Arjay Rosel](https://github.com/r-json), a computer science student at the Polytechnic University of the Philippines and member of the Stellar Philippines Ambassador Chapter. Every claim below links to verifiable artifacts:

| Milestone | Verifiable Proof |
| --- | --- |
| **CoreFlow `v0.1.1` OIDC crates.io release** | [`coreflow-attest 0.1.1`](https://crates.io/crates/coreflow-attest/0.1.1) published automatically via GitHub OIDC (`rust-lang/crates-io-auth-action`) |
| **`@coreflow/cli` + `coreflow create` scaffold + SEP-55 CI (PR #18)** | [PR #18](https://github.com/r-json/CoreFlow/pull/18) — 19/19 GitHub Actions checks green, 16-vector Workbench golden parity, `scaffold-e2e` matrix (`sequence` & `unique-id`, zero `mock_all_auths`) |
| **CoreFlow `v0.1.0-alpha` core verifier & SDK** | [Tag `v0.1.0-alpha`](https://github.com/r-json/CoreFlow/tree/v0.1.0-alpha) · [Testnet run](examples/marketplace-hold/evidence/testnet-e2e-20261018T020314Z.json) · 36/36 mutants killed (`16` Rust + `8` TS + `12` example) |
| **Browser Workbench (`coreflow.asia`)** | [`apps/workbench`](apps/workbench) · 136 unit/page tests + 47 Playwright desktop/mobile E2E tests |
| **Live Testnet onboarding (PRs #22–#24, audited in #26)** | [PR #26](https://github.com/r-json/CoreFlow/pull/26) fixed 11 sign-up and recovery bugs · [Sponsored sign-up transaction](https://stellar.expert/explorer/testnet/tx/34cf674c44a217336031aecbb4facf6e6fc185fe0173e954662d661037923e5f) from development testing |
| **Testnet inspection and property tests (PR #30)** | [PR #30](https://github.com/r-json/CoreFlow/pull/30) · 16 recorded Testnet answers and 10,000 generated claims per language on every CI run |
| **Launch readiness (PRs #32–#42)** | [Release notes](docs/sprint-3/release-notes-sprint3.md) · [threat model](docs/onboarding/THREAT_MODEL.md) |
| **Three Testnet runs from a generated project** | [Records](docs/evidence/scaffold-runs) · [archived transactions](docs/evidence/testnet-archive/scaffold) · [summary](docs/kit/evidence.md#runs-from-a-generated-project). One run is from a fresh public clone |
| **Sprint 3 closure documents** | [Closure pack (PDF)](docs/sprint-3/CoreFlow-Sprint-3-Closure-Pack.pdf) · [test cases and defect log](docs/sprint-3/test-case-report.md) |
| **Sprint 2 closure documents** | [Closure pack (PDF)](docs/sprint-2/CoreFlow-Sprint-2-Closure-Pack.pdf) · [test cases and defect log](docs/sprint-2/test-case-report.md) |
| **Earlier reference application** | Preserved frozen in this repository ([`docs/README.md`](docs/README.md)) |

---

## Roadmap

- **Shipped (`v0.1.0-alpha` → `v0.1.1` & `main`):**
  - Normative 256-byte wire v1 spec (`docs/kit/claim-format.md`) and 16 shared canonical test vectors
  - `coreflow-attest` (`soroban-sdk 29`, `wasm32v1-none`, published on crates.io `0.1.1`)
  - `@coreflow/sdk` (encode, sign, pre-verify, inspect, diff, error mapping)
  - `@coreflow/cli` (`sign`, `verify`, `inspect`, `diff`, `explain`, `doctor`, `create` scaffold with exact-auth tests, mutation suite, and SEP-55 workflow)
  - Browser Workbench (`coreflow.asia`) with 5-check pipeline, Break It on Purpose simulator, and 256-byte X-Ray
  - `@coreflow/sdk/rpc`, `coreflow state` and `coreflow simulate`: read a Testnet contract's issuers, nonces, used claims and storage rent, and dry-run a claim
  - Property tests with 10,000 generated claims per language on every CI run (`proptest` and `fast-check`), byte-equal on a shared corpus
  - Testnet onboarding with Google and Varial sign-in, sponsored accounts, and a guided workspace
  - Roles, security log, rate limits and an Admin Console for the Testnet platform
- **In Progress (`v0.2.0-alpha` — see [roadmap](docs/kit/roadmap.md)):**
  - Full 4-package `v0.2.0-alpha` trusted publishing release (`coreflow-attest`, `@coreflow/sdk`, `@coreflow/test-vectors`, `@coreflow/cli`) with SEP-55 Testnet deployment evidence. The guides and three Testnet runs are done; the attested deployment and the release remain
- **Later (Post-`0.2`):**
  - Threshold claims (`k`-of-`n` issuers), XDR payload helpers, registry timelock & marker pruning, and an external security audit prior to any `1.0` / Mainnet guidance

---

## Contributing & Verification

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md). Run the full CoreFlow verification suite before opening a PR:

```bash
(cd packages/attest && cargo fmt --check && cargo clippy --all-targets --all-features -- -D warnings && cargo test --all-features && SOROBAN_SDK_BUILD_SYSTEM_SUPPORTS_SPEC_SHAKING_V2=1 cargo check --target wasm32v1-none --release && bash scripts/mutation-check.sh)
(cd packages/sdk && npm ci && npm run typecheck && npm test && npm run build && npm run mutation)
(cd packages/test-vectors && npm ci && npm run check && npm test)
(cd packages/cli && npm run setup && npm run typecheck && npm test && npm run build)
(cd api && npm ci && npm run typecheck && npm test)
(cd apps/workbench && npm run setup && npm run typecheck && npm run format:check && npm test && npm run build && npm run e2e)
(cd examples/marketplace-hold/contracts/marketplace-hold && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test && cd ../.. && bash scripts/mutation-check.sh)
```

Please report security issues privately following [SECURITY.md](SECURITY.md).

> **Repository note:** Legacy reference files in `src/`, `prisma/`, and `contracts/core-flow/` belong to an earlier frozen prototype and are not part of CoreFlow; see [`docs/README.md`](docs/README.md) for the documentation index.

## License

Licensed under the [Apache License 2.0](LICENSE).
