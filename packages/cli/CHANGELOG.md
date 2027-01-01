# Changelog

All notable changes to `@coreflow/cli` are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the package uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Core CLI commands with `--json` output and documented exit codes (`0`, `1`, `2`, `3`):
  - `sign`: signs wire-v1 claims using issuer keys loaded strictly from `--key-env` or `--key-file` (rejects raw secret CLI arguments and scrubs secrets from all output/error paths).
  - `verify`: runs off-chain verification in exact Soroban contract order (`1101–1109`) matching the CoreFlow Workbench.
  - `inspect`: decodes 256-byte preimages into all 14 layout fields with offsets, sizes, meanings, and warnings.
  - `diff`: compares two 256-byte preimages byte-for-byte and identifies the first differing field and byte offset.
  - `explain`: resolves `1101–1109`, `Error(Contract, #XXXX)`, `Error(Crypto, InvalidInput)`, and `@coreflow/sdk` error codes.
  - `doctor`: validates Node.js (`>=22`), Rust toolchain pinned in `rust-toolchain.toml` (`rustc +<pinned>`), `wasm32v1-none` on that pinned toolchain, and Stellar CLI `30.0+`.
  - `state`: reads a Testnet contract's issuer, next-nonce and used-claim entries with their storage status and `liveUntilLedgerSeq`. Read-only; refuses Mainnet.
  - `simulate`: dry-runs `act(claim, signature)` on Testnet and reports success, a CoreFlow error, the contract's own error, a host trap or a required restore. Signs and submits nothing; refuses Mainnet.
  - `<command> --help`: lists every option of a command.
  - `create`: scaffolds a claim-gated Soroban Cargo workspace + TypeScript package (`--replay sequence` and `--replay unique-id`) with `__constructor(admin)`, admin-gated `add_issuer`/`remove_issuer`/`rotate_issuer`/`set_subject`, exact-auth tests (zero `mock_all_auths`), 6-mutant mutation check, offline `@stellar/stellar-sdk generate` bindings script, Testnet-only runner refusing Mainnet passphrases & RPC endpoints, and a SEP-55 Sigstore attested WASM release workflow.
- Golden-file Workbench parity test suite (`test/golden-parity.test.ts` + `test/fixtures/golden-vectors.json`) covering all 16 canonical vectors (`verify`, `inspect`) and 14 `explain` queries.
