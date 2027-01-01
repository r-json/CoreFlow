# `@coreflow/cli`

> **Unaudited, Stellar Testnet only.** Do not use to protect real value.

Command-line toolkit for [CoreFlow](https://github.com/r-json/CoreFlow): sign, verify, inspect, diff, explain, validate toolchains, and scaffold claim-gated Soroban workspaces (`docs/kit/claim-format.md`, wire version 1).

## Run from the repository

`@coreflow/cli` is not on npm yet; its first release is planned with `v0.2.0-alpha`. Until then, build it from a clone (Node.js 22+):

```bash
git clone https://github.com/r-json/CoreFlow.git
cd CoreFlow/packages/cli
npm run setup && npm run build   # builds packages/sdk, then the CLI (Node.js 22+)
node dist/bin.js create ../../../my-app --replay unique-id --sdk-path ../sdk
node dist/bin.js explain 1106 --json
```

`--sdk-path` points the new project at the SDK you just built, because the matching `@coreflow/sdk` version is not on npm yet either. Keep the clone while you use the project.

## Run from npm (after `v0.2.0-alpha`)

```bash
npx @coreflow/cli <command>
```

Always use the scoped name. The unscoped `coreflow` package on npm is an unrelated project with its own `coreflow` binary.

## Commands

Run any command with `--help` to see its options. The [command-line guide](../../docs/kit/cli.md) has worked examples.

| Command | Purpose |
| --- | --- |
| `coreflow sign` | Build and sign a 256-byte wire-v1 claim using an issuer key loaded strictly from `--key-env` or `--key-file` (never CLI arguments). |
| `coreflow verify` | Pre-verify a claim off-chain in exact Soroban verifier order (`1101–1109`) and exit non-zero on failure. |
| `coreflow inspect` | Decode a 256-byte claim preimage into all 14 fields with byte offsets, sizes, hex values, and meanings. |
| `coreflow diff` | Compare two 256-byte preimages byte-for-byte, identifying every differing field and first differing byte offset. |
| `coreflow explain` | Map contract error codes (`1101–1109`), `Error(Contract, #XXXX)`, `Error(Crypto, InvalidInput)`, and SDK errors to causes and next steps. |
| `coreflow doctor` | Validate local Node.js (`>=22`), Rust toolchain pinned in `rust-toolchain.toml`, `wasm32v1-none` target on that pinned toolchain, and Stellar CLI `30.0+`. |
| `coreflow create` | Scaffold a complete claim-gated Soroban Cargo workspace + TypeScript package (`--replay sequence` or `--replay unique-id`), exact-auth tests (no `mock_all_auths`), mutation check, typed bindings script, Testnet runner, and SEP-55 attested WASM workflow. |
| `coreflow state` | Read a Testnet contract: is this issuer registered, what nonce comes next, was this claim used, and until which ledger each entry stays live. |
| `coreflow simulate` | Dry-run `act(claim, signature)` on Testnet and see the outcome and its fee before you submit. Signs and submits nothing. |

`state` and `simulate` only read, and only from Testnet. They refuse Mainnet passphrases and endpoints, and any server that reports another network:

```bash
node dist/bin.js state --claim claim.json --contract C...
node dist/bin.js simulate --claim claim.json --contract C... --json
```

`claim.json` can be the file that `coreflow sign --json` or the Workbench writes, which already holds the signature. For a contract whose entry point has another name, add `--function <name>`. Use `--rpc-url` for another Testnet provider.

Every command supports `--json` and emits valid JSON on `stdout` across all exit codes:

- `0` — Success (`verify` passed all off-chain checks, `diff` identical, `doctor` all checks pass, `sign`/`inspect`/`explain`/`create` succeeded)
- `1` — Verification, diff, or toolchain check failure (`1102`/`1103`/`1104`/`InvalidSignature`/`IssuerMismatch`/preimage differences/`doctor` failure, or a simulation that would not succeed)
- `2` — Usage, flag, or malformed input error (including Mainnet, rejected raw secret CLI arguments or non-empty target directory without `--force`)
- `3` — Missing/unreadable file, unset secret environment variable, or an RPC server that cannot be used

## License

Apache-2.0
