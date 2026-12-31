# Changelog

All notable changes to this package are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the package uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- `vectors/corpus-v1.json`: digests of 10,000 generated claims that both implementations must reproduce.
- `vectors/storage-v1.json`: the storage keys and `Claim` argument of `coreflow-attest` as XDR.

## [0.1.1] - 2026-12-23

### Changed
- First GitHub OIDC Trusted Publishing release proving automated npm provenance (`npm audit signatures`) and the 4-job cross-OS/Node `clean-install` matrix.
- Added `"publishConfig": { "access": "public" }` for scoped registry publication.

## [0.1.0-alpha] - 2026-10-18

### Added
- `vectors/claim-v1.json`: 6 valid and 10 invalid vectors for claim wire version 1.
- Independent reference encoder, strkey codec and `mockIssuer(index)` in `src/index.mjs`.
- `scripts/generate.mjs` with a `--check` mode that fails when the committed vectors are stale.
- Self-tests asserting each invalid vector isolates the check it targets.
