# CoreFlow Kit — Sprint 1 Test Case Report

> Structured strictly to PUP CCIS SE2 Module 6 Software Quality Assurance guidelines (Test Case ID, Test Scenario, Preconditions, Test Data, Execution Steps, Expected Result, Actual Result, Status, and official Pass Rate formula).

---

## 1. Test Execution Summary & Official Pass Rate Formula

Per PUP SE2 Module 6, the official Test Pass Rate is calculated as:

$$\text{Pass Rate} = \frac{\text{Passed Test Cases}}{\text{Executed Test Cases}} \times 100$$

| Metric | Planned Baseline | Actual Sprint 1 Execution (Update at Sprint Close) | Illustrative Benchmark Example (For Formula Verification Only) |
| --- | --- | --- | --- |
| Total Designed Test Cases | 15 (5 Release/Matrix, 8 CLI Unit/Integration, 2 Regression/Scope) | 15 | 15 |
| Executed Test Cases | 15 | `[PENDING]` | 14 (1 blocked awaiting npm org OIDC binding) |
| Passed Test Cases | 15 (Release Gate: ≥95%) | `[PENDING]` | 13 |
| Failed Test Cases | 0 Critical / 0 High | `[PENDING]` | 1 (logged in Defect Table) |
| Blocked / Not Run | 0 | `[PENDING]` | 1 |
| **Official SE2 Pass Rate (`Passed / Executed × 100`)** | **100.00%** | `[PENDING]%` | `92.86% (13 / 14 × 100)` |
| Overall Suite Coverage (`Passed / Total × 100`) | 100.00% | `[PENDING]%` | `86.67% (13 / 15 × 100)` |

---

## 2. Detailed Test Case Matrix (15 Concrete Sprint 1 Test Cases)

| Test Case ID | Level / Tool | Test Scenario (Traces To) | Preconditions | Test Data | Execution Steps | Expected Result | Actual Result | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **TC-REL-001** | CI / Packaging (`cargo`, `npm`) | Verify `cargo publish --dry-run` and `npm pack --dry-run` succeed cleanly (`FR-01`, `NFR-10`) | `packages/attest`, `packages/sdk`, `packages/test-vectors` updated with packaging metadata | Local branch `kit/v0.2.0-alpha` | 1. Run `cargo publish --dry-run --locked` in `packages/attest`. 2. Run `npm pack --dry-run` in `packages/sdk` and `packages/test-vectors`. | All 3 packages pack cleanly with Apache-2.0 `LICENSE`, `README.md`, `CHANGELOG.md`, `publishConfig.access = "public"`, and zero stray repo-outside test failures. | `[PENDING]` | `[PENDING]` |
| **TC-REL-002** | CI (`release.yml`) | Verify tag-to-manifest version mismatch fails fast before publish (`FR-01`) | `.github/workflows/release.yml` committed | Simulated tag `v0.1.9` vs manifest `0.1.1` | 1. Run the version-check script with mismatched tag and manifests. | Script exits non-zero citing the exact mismatched manifest; no publish step executes. | `[PENDING]` | `[PENDING]` |
| **TC-REL-003** | Release / Registry (`npm`) | Verify `v0.1.1` OIDC trusted publish & `npm audit signatures` (`FR-01`, `NFR-04`) | npm OIDC trusted publisher bound to `r-json/CoreFlow` + `release.yml`; tag `v0.1.1` pushed | `@coreflow/sdk@0.1.1`, `@coreflow/test-vectors@0.1.1` | 1. Push tag `v0.1.1`. 2. In fresh temp dir run `npm install @coreflow/sdk@0.1.1 @coreflow/test-vectors@0.1.1 && npm audit signatures`. | Both packages published with GitHub OIDC provenance (no static npm token); `npm audit signatures` passes with verified attestations. | `[PENDING]` | `[PENDING]` |
| **TC-REL-004** | Release / Registry (`cargo`) | Verify `coreflow-attest` `0.1.1` crates.io publish via `crates-io-auth-action` (`FR-01`, `NFR-04`) | crates.io trusted publisher configured; tag `v0.1.1` pushed | `coreflow-attest = "0.1.1"` | 1. Confirm `publish-crates` job succeeds via `rust-lang/crates-io-auth-action`. 2. Run `cargo search coreflow-attest`. | `cargo search coreflow-attest` lists `0.1.1`; no static crates.io token stored in GitHub Secrets. | `[PENDING]` | `[PENDING]` |
| **TC-REL-005** | System / Matrix (`clean-install`) | Verify 4-job `clean-install` matrix passes all 16 vectors in TS & Rust (`FR-02`, `NFR-06`) | `0.1.1` live on npm and crates.io | Matrix: Node `22`/`24` × `ubuntu-latest`/`macos-latest` | 1. Trigger post-publish `clean-install` matrix. 2. Inspect TS + Rust 16-vector runner logs across all 4 jobs. | All 4 matrix jobs install from public registries into empty dirs and pass all 6 valid + 10 invalid vectors in both TS and Rust. | `[PENDING]` | `[PENDING]` |
| **TC-CLI-001** | Unit (`vitest`) | Verify `coreflow sign` signs using `--key-env` and `--key-file` cleanly (`FR-03`, `NFR-03`) | `packages/cli` built | Public test vector issuer 0 seed in env var and temp file; vector `sequence-first` | 1. Run `coreflow sign --key-env TEST_ISSUER_KEY --json`. 2. Repeat with `--key-file <tmp>`. | Both exit `0`; produced `preimageHex` and `signatureHex` match `claim-v1.json` byte-for-byte; secret never appears in output. | `[PENDING]` | `[PENDING]` |
| **TC-CLI-002** | Security Unit (`vitest`) | Verify `coreflow sign` rejects raw secret passed on CLI args & never echoes secrets (`FR-03`, `NFR-03`, `PR-05`) | `packages/cli` built | `--secret S...` and `--key <hex>` arguments | 1. Invoke `coreflow sign --secret S...`. 2. Inspect exit code, stderr, and stdout. | Exits `2` (`EXIT_USAGE_OR_INPUT`) explaining secrets must come from `--key-env` or `--key-file`; secret value never echoed in stderr/stdout. | `[PENDING]` | `[PENDING]` |
| **TC-CLI-003** | Unit (`vitest`) | Verify `coreflow verify` accepts all 6 valid vectors with exit code `0` (`FR-04`, `NFR-08`) | `packages/cli` built | 6 valid vectors from `packages/test-vectors/vectors/claim-v1.json` | 1. Execute `coreflow verify --claim ... --signature ... --now ... --json` for each valid vector. | All 6 exit `0`; `ok: true`; off-chain steps (`window`, `expiry`, `replay-fields`, `signature`) marked `pass`; on-chain steps (`registry`, `replay-state`, `consume`) marked `contract-only`. | `[PENDING]` | `[PENDING]` |
| **TC-CLI-004** | Unit (`vitest`) | Verify `coreflow verify` rejects invalid vectors in exact contract order with exit `1` (`FR-04`, `PR-02`) | `packages/cli` built | Invalid vectors covering `1102 InvalidWindow`, `1103 ClaimExpired`, `1104 InvalidReplayFields`, `InvalidSignature` | 1. Execute `coreflow verify --json` on each invalid vector. 2. Also test multi-fault claim (expired + bad window). | Each exits `1` with matching `code`, `onChainCode`, and `nextStep`; multi-fault claim stops at `1102 InvalidWindow` (step 2 before step 3) and marks later steps `not-reached`. | `[PENDING]` | `[PENDING]` |
| **TC-CLI-005** | Unit (`vitest`) | Verify `coreflow inspect` decodes all 14 fields with exact offsets and meanings (`FR-05`, `NFR-08`) | `packages/cli` built | 256-byte `preimage_hex` from `sequence-first` and malformed 256-byte buffer | 1. Run `coreflow inspect <hex> --contract C... --network testnet --now ... --json`. 2. Run on wrong magic bytes. | Valid preimage exits `0` with all 14 fields (`offset 0..248`, `size`, `hex`, `meaning`); bad magic reports warning/decodeError cleanly. | `[PENDING]` | `[PENDING]` |
| **TC-CLI-006** | Unit (`vitest`) | Verify `coreflow diff` detects identical (exit `0`) vs. single-byte tampered preimage (exit `1`) (`FR-05`, `NFR-08`) | `packages/cli` built | `sequence-first` preimage vs copy with 1 bit flipped at byte offset 135 (`subject`) | 1. Run `coreflow diff A A --json`. 2. Run `coreflow diff A B --json`. | `A vs A` exits `0` with `identical: true, diffs: []`; `A vs B` exits `1` with `identical: false`, `firstDiff.field === "subject"`, and `firstDiff.byteOffset === 135`. | `[PENDING]` | `[PENDING]` |
| **TC-CLI-007** | Unit (`vitest`) | Verify `coreflow explain` maps `1101–1109`, host traps, and SDK errors (`FR-05`, `NFR-08`) | `packages/cli` built | Inputs: `1106`, `Error(Contract, #1103)`, `ClaimExpired`, `Error(Crypto, InvalidInput)`, `9999` | 1. Run `coreflow explain <input> --json` for each case. | Known codes exit `0` with exact meaning, verification step, and `nextStep`; unknown code `9999` returns caveat explaining range `1101–1109`. | `[PENDING]` | `[PENDING]` |
| **TC-CLI-008** | Unit (`vitest`) | Verify strict `--json` parseability & exit code `2`/`3` on bad flags or missing files (`FR-03`–`FR-05`, `NFR-08`) | `packages/cli` built | Invalid JSON claim, missing `--key-file`, unknown flag | 1. Run commands with invalid inputs and `--json`. 2. Parse stdout with `JSON.parse`. | Valid JSON error envelope returned; exits `2` on usage/input errors and `3` on missing key file / env var. | `[PENDING]` | `[PENDING]` |
| **TC-REG-001** | Regression CI (`kit.yml`) | Verify zero regressions across all existing v0.1 kit suites & 36/36 mutation checks (`NFR-01`) | Sprint 1 changes applied on `kit/v0.2.0-alpha` | Full kit monorepo | 1. Run `coreflow-attest` (46+3 tests, 16/16 mutants), `@coreflow/sdk` (221 tests, 8/8 mutants), `@coreflow/test-vectors` (16 vectors), `apps/workbench` (52+11 tests), `marketplace-hold` (23 tests, 12/12 mutants). | 100% pass rate with zero failures and 36/36 mutants killed. | `[PENDING]` | `[PENDING]` |
| **TC-REG-002** | Governance / Security (`git`, `gitleaks`) | Verify zero payroll-app modifications and zero leaked secrets (`PR-07`, `NFR-03`) | Sprint 1 commits on `kit/v0.2.0-alpha` | Diff against `main` | 1. Run `git diff --name-only main -- src prisma contracts/core-flow`. 2. Run `gitleaks` scan. | Empty diff for payroll-app paths; `gitleaks` reports 0 findings. | `[PENDING]` | `[PENDING]` |

---

## 3. Sprint 1 Defect Log

| Defect ID | Linked TC | Severity (Critical/High/Med/Low) | Summary & Root Cause | Fix PR | Status |
| --- | --- | --- | --- | --- | --- |
| `[DEF-001]` | `[TC-...]` | `[e.g., Medium]` | `[Record any failed test defects identified during Sprint 1 execution]` | `[PR #]` | `[Open / Verified Fixed]` |
