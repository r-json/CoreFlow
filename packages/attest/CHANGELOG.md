# Changelog

All notable changes to `coreflow-attest` are documented here. The format is
based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the
project follows [Semantic Versioning](https://semver.org/) (the 0.x series may
change the API between minor versions).

## [Unreleased]

### Fixed
- A new issuer, nonce or used-claim entry is now extended to 90 days when it is first written. Before, the crate only
  extended entries with less than 1 day of rent left. Testnet starts new entries with 7 days, so the first write was never
  extended and the entry was archived after a week. Archived entries keep their value, so no claim could be replayed.

### Added
- `rent` module: the host can choose the threshold at which entries are extended, from 8 to 90 days. The default is still
  30 days, and contracts that do not use it behave as before.
- 10,000-claim property tests with `proptest`, byte equality with `@coreflow/sdk` on a shared corpus, pinned storage keys,
  and `scripts/encoder-fault-check.sh`, which proves that the suite catches seeded encoder bugs.

## [0.1.1] - 2026-12-23

### Changed
- First crates.io OIDC Trusted Publishing release (`rust-lang/crates-io-auth-action`) proving automated registry publishing and the 4-job `clean-install` matrix.
- Excluded monorepo-only `scripts/`, `test_snapshots/`, and `tests/` from the published `.crate` archive so `cargo publish --locked` builds cleanly standalone.

## [0.1.0-alpha] - 2026-10-18

### Added
- `Claim`, `ReplayMode` and `preimage`: the 256-byte, domain-separated signing
  preimage of wire format v1, bound to the network and the verifying contract.
- `verify_claim`: the seven-step verification order of the claim format spec
  (issuer registered, window, expiry, replay fields, replay, Ed25519 signature,
  consume).
- `registry` module: `register`, `revoke`, `rotate`, `is_registered`, with
  persistent storage, rent extension and contract events.
- `replay` module: sequence mode (`next_nonce`) and unique-id mode (`is_used`),
  both in persistent storage.
- `AttestError`: codes 1101-1109.
- `testutils` feature: `MockIssuer` (deterministic test keys that match the
  shared test vectors) and claim builders.
- Conformance tests against `packages/test-vectors` (all valid and invalid
  vectors), per-check behavior tests, and `scripts/mutation-check.sh`.
