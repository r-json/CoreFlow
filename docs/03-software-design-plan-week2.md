# CoreFlow Kit `v0.2.0-alpha` — Weekly Software Design Plan (Week 2 / Sprint 2)

> **Document ID:** `03-software-design-plan-week2`  
> **Sprint:** Sprint 2 / Week 2 (40h: 30h Dev / 10h QA · SOW Deliverable 2 Part 2 & Deliverable 3 · Milestones M1–M2)  
> **Scope:** Semver Prerelease Range Guard (`scripts/verify-release-versions.mjs`), `coreflow doctor`, 16-Vector Workbench Golden-File Parity, `@coreflow/cli` CI Tarball Artifact, `coreflow create` Scaffold (`--replay sequence` & `--replay unique-id`), Contract Mutation Guard (6 mutants), SEP-55 Attested WASM Release Workflow, and `scaffold-e2e` Matrix CI  
> **Frozen Dependencies:** Wire v1 claim format (`docs/kit/claim-format.md`), `coreflow-attest` (`soroban-sdk = "=29.0.1"`), `@coreflow/sdk`, `@coreflow/test-vectors`, `apps/workbench`. Zero payroll-app modifications (`src/`, `prisma/`, `contracts/core-flow/` untouched). Commit `696651c` preserved untouched as the pre-CLI `v0.1.1` OIDC release point.

---

## 1. Semver Prerelease Range Guard (`scripts/verify-release-versions.mjs`)

### 1.1 Problem Solved
Under npm semver semantics for `0.x` packages:
- `^0.1.0-alpha` caps at `<0.2.0` and therefore does **not** satisfy `0.2.0-alpha`.
- `^0.2.0` does **not** match prerelease `0.2.0-alpha` unless the range explicitly carries a prerelease comparator on the same `[major, minor, patch]` tuple (e.g., `^0.2.0-alpha` or `=0.2.0-alpha`).

Without a pre-publish check, tagging `v0.2.0-alpha` in Week 4 with `"@coreflow/sdk": "^0.1.0-alpha"` left in `packages/cli/package.json` would publish a broken `@coreflow/cli` manifest that cannot resolve `@coreflow/sdk@0.2.0-alpha` (which introduces `@coreflow/sdk/rpc`).

### 1.2 Design
- Added `semverSatisfies(targetVersion, rangeSpec)` supporting exact (`1.2.3`, `=1.2.3`), caret (`^`), and tilde (`~`) ranges with strict npm `0.x` upper bounds and prerelease opt-in rules.
- Whenever `hasCli` is true (`packages/cli/package.json` exists), `verifyReleaseVersions()` asserts that:
  1. `dependencies["@coreflow/sdk"]` contains no non-publishable protocol (`file:`, `link:`, `workspace:`), and
  2. `semverSatisfies(expectedVersion, cliSdkRange)` evaluates to `true`.

---

## 2. `coreflow doctor` Architecture (`packages/cli/src/commands/doctor.ts`)

### 2.1 Pinned-Toolchain Verification Flow
`coreflow doctor` validates the four required local developer tools and supports an injectable `DoctorProbe` interface for deterministic unit testing alongside live workstation execution:

| Check ID | Command / Source Probed | Requirement | Failure Action (`nextStep`) |
| --- | --- | --- | --- |
| `node` | `process.versions.node` | `>=22.0.0` | `Install Node.js 22+` |
| `rust` | `rustc +<pinned> --version` (where `<pinned>` is parsed from `rust-toolchain.toml`, default `1.97.1`) | Exact pinned channel (`1.97.1`) | `rustup toolchain install <pinned>` |
| `wasm-target` | `rustup target list --installed --toolchain <pinned>` | `wasm32v1-none` on `<pinned>` | `rustup target add wasm32v1-none --toolchain <pinned>` |
| `stellar-cli` | `stellar --version` (parsed line-by-line via `/^stellar\s+(\d+\.\d+\.\d+...)/m` to ignore leading `⚠️` banners) | `>=30.0.0` | Official Stellar CLI install/upgrade command |

### 2.2 Exit Code & JSON Contract
- Exits `0` (`EXIT_OK`) when all 4 checks pass; exits `1` (`EXIT_VERIFICATION_FAILED`) when any check fails; exits `3` (`EXIT_IO_OR_ENV`) if an explicit `--toolchain-file` path does not exist.
- With `--json`, emits `{ ok, exitCode, toolchainFile?, pinnedRust, checks: [...] }` strictly on `stdout` across all exit codes.

---

## 3. Workbench 16-Vector Golden-File Parity (`packages/cli/test/golden-parity.test.ts`)

### 3.1 Parity Guarantees
To guarantee zero behavioral drift between the browser Workbench (`apps/workbench`) and `@coreflow/cli`:
- `golden-parity.test.ts` imports `runVerification`, `inspectPreimage`, and `lookupError` directly from `apps/workbench/src/lib/{verification,inspect,errorCatalog}.ts` (resolved cleanly in standalone CI via `packages/cli/vitest.config.ts` alias to `packages/sdk/dist/index.js`).
- Iterates over all **16 canonical vectors** (6 valid + 10 invalid) in `packages/test-vectors/vectors/claim-v1.json`:
  - **`verify`:** asserts deep equality on `ok`, `steps` (exact 7-step contract order), `failure` (`code`, `onChainCode`, `message`, `nextStep`), `preimageHex`, and `now`, plus exit codes (`0` valid, `1` invalid) and non-empty human-readable text output.
  - **`inspect`:** asserts deep equality on all 14 `rows` (`name`, `offset`, `size`, `hex`, `meaning`, `tone`) and `warnings` across all 16 preimages (rebuilt via `encodeClaim` for invalid vectors that omit `preimage_hex`).
  - **`explain`:** asserts deep equality across 14 queries (`1101`–`1109`, `Error(Crypto, InvalidInput)`, `InvalidSignature`, `IssuerMismatch`, `InvalidInput`, and unknown `9999` caveat).
- Simultaneously freezes the exact CLI `--json` wire output in committed fixture `packages/cli/test/fixtures/golden-vectors.json`.

---

## 4. `coreflow create` Scaffold Architecture (`packages/cli/src/commands/create.ts` & `templates/`)

### 4.1 Packaging & Dotfile Preservation
`npm pack` strips or renames nested `.gitignore` files inside package directories. To guarantee 100% tarball fidelity:
- Templates live under `packages/cli/templates/` (declared in `packages/cli/package.json` `"files"`).
- Dotfiles are stored without leading dots (`templates/_gitignore`, `templates/_github/workflows/release-wasm.yml`) and mapped to `.gitignore` and `.github/workflows/release-wasm.yml` at scaffold write time.
- Default dependency versions are derived dynamically from `@coreflow/cli`'s own `package.json` version (`"@coreflow/sdk": "^<ver>"`, `coreflow-attest = "=<ver>"`), ensuring zero `file:` or `path =` leaks in default scaffolds while remaining automatically synchronized on Week 4's `0.2.0-alpha` bump. Optional `--sdk-path` and `--attest-path` flags exist strictly for local/CI monorepo testing.

### 4.2 Generated Workspace File Tree

```text
<target-dir>/
├── .gitignore                              # From templates/_gitignore
├── .github/workflows/release-wasm.yml      # SEP-55 Sigstore attested WASM workflow
├── Cargo.toml                              # Workspace root + Soroban release profile
├── rust-toolchain.toml                     # Pinned channel = "1.97.1", target wasm32v1-none
├── contracts/<crate_name>/
│   ├── Cargo.toml                          # soroban-sdk = "=29.0.1", coreflow-attest
│   ├── src/lib.rs                          # Claim-gated contract with 6 mutation markers
│   └── tests/contract.rs                   # Exact-auth MockAuth tests (zero mock_all_auths)
├── package.json                            # bindings, sign, testnet, typecheck, test, mutation
├── tsconfig.json                           # Strict NodeNext ESM config
├── src/
│   ├── sign-claim.ts                       # Env/file-only issuer signer (refuses CLI secret flags)
│   └── testnet-run.ts                      # Throwaway Testnet runner (refuses Mainnet)
├── test/
│   └── claim.test.ts                       # Off-chain signing, secret hygiene & Mainnet refusal tests
├── scripts/
│   └── mutation-check.sh                   # Executable (0755) 6-mutant scratch harness
└── README.md                               # Quick start, Testnet run & SEP-55 verify commands
```

### 4.3 Generated Soroban Contract ABI, Storage & Authorization

```mermaid
flowchart TD
    A["act(claim, signature)"] --> B["extend_instance TTL"]
    B --> C["check:claim-type<br/>claim.claim_type == SHA256(CLAIM_TYPE)"]
    C -->|mismatch| E1["Err(WrongClaimType = 1)"]
    C -->|match| D["check:subject<br/>claim.subject == ExpectedSubject"]
    D -->|unset| E4["Err(SubjectNotConfigured = 4)"]
    D -->|mismatch| E2["Err(WrongSubject = 2)"]
    D -->|match| F["check:replay-mode<br/>claim.replay_mode == Sequence | UniqueId"]
    F -->|mismatch| E3["Err(WrongReplayMode = 3)"]
    F -->|match| G["check:verify-claim<br/>coreflow_attest::verify_claim"]
    G -->|err 1101-1107 or trap| E5["Err(ContractError::1101..1107) / Trap"]
    G -->|ok| H["check:record-action<br/>Increment ActionCount + store LastPayload + extend TTL"]
    H --> I["Publish ActionExecuted event -> Ok(next_count)"]
```

- **Constructor:** `__constructor(env: Env, admin: Address)` stores `DataKey::Admin` in instance storage and extends instance TTL.
- **Admin-Gated Entrypoints (all call `Self::require_admin(&env)` → `admin.require_auth()`):**
  - `add_issuer(issuer: BytesN<32>) -> Result<(), ContractError>`
  - `remove_issuer(issuer: BytesN<32>) -> Result<(), ContractError>`
  - `rotate_issuer(old: BytesN<32>, new: BytesN<32>) -> Result<(), ContractError>`
  - `set_subject(subject: BytesN<32>) -> Result<(), ContractError>`
- **Relayed Claim Entrypoint:** `act(claim: Claim, signature: BytesN<64>) -> Result<u64, ContractError>` (requires no caller auth; validates `claim_type`, `subject`, and selected `ReplayMode` before invoking `coreflow_attest::verify_claim` so misdirected claims fail cheaply without consuming replay state).
- **Read-Only Accessors:** `is_issuer`, `next_nonce`, `is_claim_used`, `action_count`, `last_payload`, `expected_subject`, `claim_type_hash`.
- **Error Space:** Host errors `1–4` (`WrongClaimType`, `WrongSubject`, `WrongReplayMode`, `SubjectNotConfigured`) + exact `1101–1109` mirror of `AttestError`.

### 4.4 Exact-Auth Test Strategy & 6 Mutation Targets
Every privileged call in `contracts/<crate_name>/tests/contract.rs` uses explicit `MockAuth` / `MockAuthInvoke` entries bound to exact `(signer, contract, fn_name, args)`. Wildcard `mock_all_auths` is prohibited and enforced by CI `grep`.

| Mutant Name | Location in `src/lib.rs` | Guarded Property | Killing Test(s) |
| --- | --- | --- | --- |
| `admin-auth` | `require_admin` | `admin.require_auth()` on all 4 admin methods | `non_admin_cannot_manage_issuers_or_subject` |
| `claim-type` | `act` | `claim.claim_type == SHA256(CLAIM_TYPE)` | `act_refuses_wrong_claim_type` |
| `subject` | `act` | `ExpectedSubject` configured & matches `claim.subject` | `act_refuses_unconfigured_or_wrong_subject` |
| `replay-mode` | `act` | Enforces scaffolded `Sequence` or `UniqueId` mode | `act_refuses_wrong_replay_mode` |
| `verify-claim` | `act` | Calls `coreflow_attest::verify_claim` | `act_refuses_replay_of_consumed_claim`, `act_refuses_bad_signature_unregistered_issuer_and_expired_claim` |
| `record-action` | `act` | Increments `ActionCount` & stores `LastPayload` | `act_accepts_valid_claim_and_records_action` |

### 4.5 TypeScript Bindings, Signing Hygiene & Mainnet Refusal
- **Offline Bindings Generation:** `"bindings": "npx @stellar/stellar-sdk generate --wasm ./target/wasm32v1-none/release/<crate>.wasm --output-dir ./bindings --contract-name <Struct> --overwrite"` works offline in `scaffold-e2e` CI without requiring Testnet RPC calls (replacing deprecated `stellar contract bindings typescript`).
- **Signing Hygiene (`src/sign-claim.ts`):** Loads issuer Ed25519 keys strictly from `--key-env` (default `COREFLOW_ISSUER_SECRET`) or `--key-file`, rejects `--secret`/`--key`/`--private-key`/`--issuer-secret`, and redacts malformed key errors.
- **Testnet-Only Guardrail (`src/testnet-run.ts`):** Explicitly refuses both `Public Global Stellar Network ; September 2015` and Mainnet RPC hostnames (`mainnet`, `pubnet`, `horizon.stellar.org`, non-HTTPS URLs), uses throwaway per-run funded Testnet accounts + in-memory issuer key, and verifies replay refusal (`1105` `NonceMismatch` for `sequence`, `1106` `ClaimAlreadyUsed` for `unique-id`).

---

## 5. SEP-55 Attested WASM Release Workflow & CI Pipeline

### 5.1 SEP-55 Contract Build Attestation (`.github/workflows/release-wasm.yml`)
- Supports both `push: tags: ['v*']` (publishes GitHub Release) and `workflow_dispatch` (manual verification run producing downloadable attested artifacts).
- Requests least-privilege job permissions: `contents: write`, `id-token: write`, `attestations: write`.
- Compiles with Stellar CLI `30.1.0`: `stellar contract build --meta source_repo=github:${{ github.repository }}` (strictly `github:<owner>/<repo>` format per SEP-55; no deprecated `stellar contract optimize` step).
- Computes `SHA256SUMS.txt` alongside `<crate>.wasm`, attests the binary with `actions/attest-build-provenance@4d101475d8b20a2381f78447822ac1eab6504dd8 # v4.2.2`, uploads artifacts, and attaches both `.wasm` and `SHA256SUMS.txt` to the GitHub Release for Week 4's `gh attestation verify` Testnet verification.

### 5.2 CI Pipeline Additions (`.github/workflows/kit.yml`)
1. **`cli` job:** Runs `setup`, `typecheck`, `test` (including 16-vector Workbench golden parity), `build`, packs `@coreflow/sdk` & `@coreflow/cli` `.tgz` tarballs (no npm publish until Week 4 `v0.2.0-alpha`), smoke-installs them in a clean temp directory (`coreflow --version`, `explain 1106`, `verify`), and uploads `coreflow-cli-tarballs`.
2. **`scaffold-e2e` matrix job (`needs: cli`, `replay: [sequence, unique-id]`):** Installs Rust `1.97.1` (`wasm32v1-none`), Stellar CLI `30.1.0`, and Node `22`; downloads the `@coreflow/cli` tarball; verifies `coreflow doctor`; runs `coreflow create` into an empty directory; enforces zero `mock_all_auths`; runs `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test`, `stellar contract build`, `npm install`, `npm run bindings`, `npm run typecheck`, `npm test`, and `bash scripts/mutation-check.sh` (all 6 mutants killed).
