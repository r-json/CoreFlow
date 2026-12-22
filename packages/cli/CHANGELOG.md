# Changelog

All notable changes to `@coreflow/cli` are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the package uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Core CLI commands with `--json` output and documented exit codes (`0`, `1`, `2`, `3`):
  - `sign`: signs wire-v1 claims using issuer keys loaded strictly from `--key-env` or `--key-file` (rejects raw secret CLI arguments and scrubs secrets from all output/error paths).
  - `verify`: runs off-chain verification in exact Soroban contract order (`1101–1109`) matching CoreFlow Kit Workbench.
  - `inspect`: decodes 256-byte preimages into all 14 layout fields with offsets, sizes, meanings, and warnings.
  - `diff`: compares two 256-byte preimages byte-for-byte and identifies the first differing field and byte offset.
  - `explain`: resolves `1101–1109`, `Error(Contract, #XXXX)`, `Error(Crypto, InvalidInput)`, and `@coreflow/sdk` error codes.
