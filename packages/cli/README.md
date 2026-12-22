# `@coreflow/cli`

> **Unaudited, Stellar Testnet only.** Do not use to protect real value.

Command-line toolkit for [CoreFlow Kit](https://github.com/r-json/CoreFlow): sign, verify, inspect, diff, and explain Soroban off-chain Ed25519 claims (`docs/kit/claim-format.md`, wire version 1).

## Commands

| Command | Purpose |
| --- | --- |
| `coreflow sign` | Build and sign a 256-byte wire-v1 claim using an issuer key loaded strictly from `--key-env` or `--key-file` (never CLI arguments). |
| `coreflow verify` | Pre-verify a claim off-chain in exact Soroban verifier order (`1101–1109`) and exit non-zero on failure. |
| `coreflow inspect` | Decode a 256-byte claim preimage into all 14 fields with byte offsets, sizes, hex values, and meanings. |
| `coreflow diff` | Compare two 256-byte preimages byte-for-byte, identifying every differing field and first differing byte offset. |
| `coreflow explain` | Map contract error codes (`1101–1109`), `Error(Contract, #XXXX)`, `Error(Crypto, InvalidInput)`, and SDK errors to causes and next steps. |

Every command supports `--json` and emits valid JSON on `stdout` across all exit codes:

- `0` — Success (`verify` passed all off-chain checks, `diff` identical, `sign`/`inspect`/`explain` succeeded)
- `1` — Verification, diff, or domain check failure (`1102`/`1103`/`1104`/`InvalidSignature`/`IssuerMismatch`/preimage differences)
- `2` — Usage, flag, or malformed input error (including rejected raw secret CLI arguments)
- `3` — Missing/unreadable file or unset secret environment variable

## License

Apache-2.0
