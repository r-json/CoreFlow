# CoreFlow Kit `v0.2.0-alpha` — Weekly Software Design Plan (Week 1 / Sprint 1)

> **Document ID:** `03-software-design-plan-week1`  
> **Sprint:** Sprint 1 / Week 1 (40h: 30h Dev / 10h QA · Deliverables D1 part 1 & D2 part 1)  
> **Scope:** Registry Trusted Publishing Pipeline (`.github/workflows/release.yml`, `0.1.1` Proof & 4-Job Clean-Install Matrix) and `@coreflow/cli` Core Architecture (`packages/cli/`: `sign`, `verify`, `inspect`, `diff`, `explain`)  
> **Frozen Dependencies:** Wire v1 claim format (`docs/kit/claim-format.md`), `coreflow-attest` (`soroban-sdk = "=29.0.1"`), `@coreflow/sdk`, `@coreflow/test-vectors`, `apps/workbench`. Zero payroll-app modifications.

---

## 1. Registry Release Pipeline Design (`.github/workflows/release.yml`)

### 1.1 Trigger, Permissions & Version Discipline

- **Trigger:** `push: tags: ['v*']` plus `workflow_dispatch` (with optional `dry_run: true` input so the workflow can be validated on `kit/v0.2.0-alpha` before tagging `v0.1.1`).
- **Least-Privilege Permissions:** Top-level `permissions: {}` (empty); only publishing jobs request `id-token: write` and `contents: read` (and optional GitHub Release job requests `contents: write`).
- **Tag-to-Manifest Validation Gate (`verify-tag`):** Strips leading `v` from `GITHUB_REF_NAME` (e.g., `v0.1.1` → `0.1.1`, `v0.2.0-alpha` → `0.2.0-alpha`) and asserts exact version equality across `packages/sdk/package.json`, `packages/test-vectors/package.json`, `packages/attest/Cargo.toml`, and (when `packages/cli/package.json` exists) `packages/cli/package.json`. Fails fast on any mismatch.

### 1.2 Publishing Jobs & Pre-Publish Packaging Hygiene

| Job | Registry / Auth Mechanism | Runtime Pin | Pre-Publish Gates | Published Artifacts |
| --- | --- | --- | --- | --- |
| `verify-and-gate` | Read-only | Node `22.14+`, Rust `1.97.1` (`wasm32v1-none`) | Runs full test, typecheck, `fmt`, `clippy`, `wasm32v1-none` check, and mutation suites for `packages/attest`, `packages/sdk`, `packages/test-vectors`, and `packages/cli` (if present). | None (blocks all publish jobs on failure) |
| `publish-npm` | GitHub OIDC Trusted Publishing (`id-token: write`, **no `NODE_AUTH_TOKEN` secret**) | Node `22.14+`, npm CLI `>=11.5.1` (auto-provenance) | Verifies `publishConfig.access = "public"` and matching `repository.url`; publishes in dependency order: `@coreflow/test-vectors` → `@coreflow/sdk` → `@coreflow/cli` (conditional if `packages/cli` exists). | `@coreflow/test-vectors`, `@coreflow/sdk`, `@coreflow/cli` (v0.2+) |
| `publish-crates` | `rust-lang/crates-io-auth-action@v1` (`id-token: write`, short-lived token, **no static `CARGO_REGISTRY_TOKEN`**) | Rust `1.97.1` | Runs `cargo publish --dry-run --locked` before `cargo publish --locked`. | `coreflow-attest` |
| `clean-install` | Public registry read-only (runs `needs: [publish-npm, publish-crates]`) | 4-job matrix: `os: [ubuntu-latest, macos-latest]` × `node: [22, 24]` + Rust `1.97.1` | Waits for registry propagation (bounded retry loop); creates an empty temp TS project (`npm install @coreflow/sdk@<ver> @coreflow/test-vectors@<ver>`), runs `npm audit signatures`, verifies all 16 vectors in TS; creates an empty temp Rust crate (`cargo add coreflow-attest@=<ver> --features testutils`, `soroban-sdk = "=29.0.1"`), runs all 16 vectors in Rust (including `u64::MAX -> NonceOverflow`). | Clean-install verification report |
| `github-release` | `contents: write` only (isolated from OIDC publish jobs) | Node `22` | Runs `scripts/generate-release-manifest.mjs` to emit `SHA256SUMS.txt`, `release-metadata.json`, changelog excerpt, and CI provenance links, then attaches artifacts to the GitHub Release. | `SHA256SUMS.txt`, `release-metadata.json`, GitHub Release |

### 1.3 Packaging Hardening Identified During Audit

1. **`packages/sdk/package.json` & `packages/test-vectors/package.json`:** Added `"publishConfig": { "access": "public" }` and verified exact GitHub casing (`git+https://github.com/r-json/CoreFlow.git`) via `scripts/verify-release-versions.mjs` so scoped `@coreflow/*` packages publish cleanly under npm trusted publishing (`registry-url: 'https://registry.npmjs.org'`, `package-manager-cache: false`, zero `NODE_AUTH_TOKEN`).
2. **`packages/attest/Cargo.toml`:** Added `exclude = ["scripts/", "test_snapshots/", "tests/"]` and verified `cargo publish --dry-run --locked` passes offline (17 files, 28.9 KiB), while `packages/attest` keeps running `cargo test --all-features` against `packages/test-vectors` in monorepo CI and in the `clean-install` matrix.
3. **One-Time Registry Bootstrap (`docs/kit/releasing.md`):** Documented the one-time `0.1.0-alpha` bootstrap publish (with `--tag alpha` on npm) required because neither npm nor crates.io permits attaching Trusted Publishing to a non-existent package/crate, followed by binding `release.yml` (filename only on npmjs.com) on both registries, revoking any temporary bootstrap token, and pushing tag `v0.1.1` purely through OIDC.
4. **Release Automation Scripts (`scripts/`):** Added `scripts/verify-release-versions.mjs` (+ `.test.mjs`) and `scripts/generate-release-manifest.mjs` (+ `.test.mjs`) to enforce tag-to-manifest parity, `Cargo.lock` sync, `publishConfig`, `repository.url` casing, and release checksum manifests.

---

## 2. `@coreflow/cli` Core Architecture (`packages/cli/`)

### 2.1 Package Layout & Dependencies

- **Package Name:** `@coreflow/cli` (ESM `"type": "module"`, `"bin": { "coreflow": "./dist/bin.js" }`, `"engines": { "node": ">=22" }`, `"publishConfig": { "access": "public" }`, `"license": "Apache-2.0"`).
- **Runtime Dependency:** `@coreflow/sdk` (reuses `encodeClaim`, `signClaim`, `verifyClaim`, `decodePreimage`, `comparePreimages`, `claimFromJSON`, `claimToJSON`, `fromContractErrorCode`, `PREIMAGE_LAYOUT`, `KNOWN_NETWORKS`, `identifyNetwork`, `issuerToStrkey`, `issuerFromStrkey`, `toHex`, `fromHex`, `sha256`, `claimType`, `randomClaimId`) — zero duplicated cryptographic or preimage logic!
- **Argument Parsing:** Zero-dependency or minimal typed parser (`node:util` `parseArgs`) to keep install footprint tiny, deterministic, and easy to audit.

```text
packages/cli/
├── package.json
├── tsconfig.json
├── tsconfig.build.json
├── README.md
├── CHANGELOG.md
├── LICENSE
├── src/
│   ├── bin.ts              # CLI entrypoint, exit-code dispatch, global --json / --help / --version
│   ├── cli.ts              # Pure command dispatcher (injectable stdin/stdout/stderr/env for tests)
│   ├── exitCodes.ts        # Documented stable exit codes
│   ├── format.ts           # Shared hex/time formatting aligned with apps/workbench
│   ├── catalog.ts          # Shared error explanations (1101–1109, SDK, Host Error(Crypto, InvalidInput))
│   ├── io.ts               # Safe JSON/hex/file reading & secret loader (env/file only; rejects CLI args)
│   └── commands/
│       ├── sign.ts         # Week 1: sign
│       ├── verify.ts       # Week 1: verify
│       ├── inspect.ts      # Week 1: inspect
│       ├── diff.ts         # Week 1: diff
│       ├── explain.ts      # Week 1: explain
│       ├── doctor.ts       # Week 2: doctor
│       └── create.ts       # Week 2: create
└── test/
    ├── helpers.ts
    ├── sign.test.ts
    ├── verify.test.ts
    ├── inspect.test.ts
    ├── diff.test.ts
    ├── explain.test.ts
    └── golden-parity.test.ts  # Week 2: 16-vector Workbench parity
```

### 2.2 Documented Exit-Code Contract

| Exit Code | Constant | Meaning |
| --- | --- | --- |
| `0` | `EXIT_OK` | Command succeeded (`verify` passed all off-chain checks, `diff` identical, `sign`/`inspect`/`explain` succeeded — including `explain` unknown-code caveat responses). |
| `1` | `EXIT_VERIFICATION_FAILED` | Domain check failed (`verify` detected `1102`/`1103`/`1104`/`InvalidSignature`, `diff` found ≥1 differing field, or `doctor` check failed in Week 2). |
| `2` | `EXIT_USAGE_OR_INPUT` | Invalid CLI flags, missing/malformed JSON/hex input, or rejected raw secret passed via CLI flag. |
| `3` | `EXIT_IO_OR_ENV` | Unreadable key/claim file or missing secret environment variable (`--key-env`). |

### 2.3 Week 1 Command Specifications (All Support `--json`)

1. **`coreflow sign`**
   - **Inputs:** `--claim <file|->` (or individual claim flags `--claim-type`, `--subject`, `--payload`/`--payload-hash`, `--replay sequence|unique-id`, `--nonce`/`--claim-id`, `--issued-at`, `--expires-at`), `--network testnet|futurenet|custom` / `--network-passphrase <str>`, `--contract <C...>`, plus secret source **`--key-env <VAR>`** (default `COREFLOW_ISSUER_SECRET`) OR **`--key-file <path>`**.
   - **Security Guard:** Explicitly rejects any `--secret` / `--key` literal flag with exit code `2` and guidance pointing to `--key-env` or `--key-file`. Never logs or includes the secret key in stdout, stderr, or `--json`.
   - **JSON Output:** `{ ok: true, claim: ClaimJSON, context: { networkPassphrase, contractId }, preimageHex, signatureHex }`.
2. **`coreflow verify`**
   - **Inputs:** `--claim <file|->` (accepting either raw `ClaimJSON` or a signed bundle `{ claim, context?, signature? }`), `--signature <hex>`, `--network` / `--network-passphrase`, `--contract <C...>`, optional `--now <unix-seconds>`.
   - **Behavior:** Runs `encodeClaim` + `verifyClaim` in exact contract order (`docs/kit/claim-format.md` §5): marks Step 1 (`registry`, `1101`), Step 5 (`replay-state`, `1105`/`1106`), and Step 7 (`consume`, `1107`) as `contract-only`; marks Steps 2 (`window`, `1102`), 3 (`expiry`, `1103`), 4 (`replay-fields`, `1104`), and 6 (`signature`) as `pass`, `fail`, or `not-reached` — matching [`apps/workbench/src/lib/verification.ts`](../apps/workbench/src/lib/verification.ts) exactly!
   - **Exit Code:** `0` when all off-chain checks pass; `1` when a verification check fails (`code`, `onChainCode`, `message`, `nextStep` emitted).
3. **`coreflow inspect`**
   - **Inputs:** `<preimage-hex>` or `--file <path|->`, optional `--network` / `--network-passphrase`, `--contract <C...>`, `--now <unix-seconds>`, `--claim-type-name <name>` (repeatable).
   - **Output:** All 14 fields of `PREIMAGE_LAYOUT` (`magic`, `version`, `network_id`, `contract`, `issuer`, `claim_type`, `subject`, `payload_hash`, `payload_encoding`, `replay_mode`, `nonce`, `claim_id`, `issued_at`, `expires_at`) with `offset`, `size`, `hex`, decoded `meaning`, `tone`, and `warnings` — matching [`apps/workbench/src/lib/inspect.ts`](../apps/workbench/src/lib/inspect.ts) field-for-field.
4. **`coreflow diff`**
   - **Inputs:** `<preimage-a>` `<preimage-b>` (64-char-aligned 512-char hex strings or file paths).
   - **Output:** Uses `comparePreimages(a, b)` to report `identical: boolean`, `firstDiff: { field, offset, byteOffset } | null`, and `diffs: [{ name, offset, size, firstByteOffset, aHex, bHex }]`. Exits `0` if identical, `1` if differences exist.
5. **`coreflow explain`**
   - **Inputs:** `<query>` (e.g., `1106`, `#1106`, `Error(Contract, #1106)`, `ClaimAlreadyUsed`, `Error(Crypto, InvalidInput)`, `InvalidSignature`, `InvalidInput`, `IssuerMismatch`).
   - **Output:** Structured `{ matched, entries: [{ scope, code?, name, step?, meaning, nextStep }], caveat? }` matching [`apps/workbench/src/lib/errorCatalog.ts`](../apps/workbench/src/lib/errorCatalog.ts).
