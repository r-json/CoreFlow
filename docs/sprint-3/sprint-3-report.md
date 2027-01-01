# Sprint 3 engineering report: RPC inspection and property tests

**Sprint period:** 4 to 9 January 2027 · **Report written:** 1 January 2027 · **Milestone:** M3 · **Scope:** the planned Week 3 work ([release notes](release-notes-sprint3.md) cover the whole sprint)

Every Week 3 deliverable is built and tested. The seeded encoder fault (`US-13`), planned for Week 4 but
required by Milestone M3, is included.

## Deliverables

| Planned deliverable | Story | Where it is | How it is proven |
|---|---|---|---|
| Ledger keys for `CfaIssuer`, `CfaSeq`, `CfaUsed` | US-09 | `packages/sdk/src/rpc.ts` | Rust and TypeScript both match `vectors/storage-v1.json`, written by a third encoder |
| `readIssuerStatus`, `readNextNonce`, `isClaimUsed`, `simulateAct` | US-09 | `@coreflow/sdk/rpc` | `packages/sdk/test/rpc-fixtures.test.ts` |
| `coreflow state` and `coreflow simulate`, with `--json` | US-10 | `packages/cli/src/commands/` | `packages/cli/test/rpc.test.ts`, and run by hand against Testnet |
| At least 12 recorded RPC cases | US-11 | `packages/sdk/test/fixtures/rpc-recorded.json` | 16 recorded cases in the `rpc-fixtures` CI job |
| At least 10,000 generated claims per language, byte equality on a shared corpus | US-12 | `packages/attest/tests/property.rs`, `packages/sdk/test/property.test.ts` | `property-encoding` CI job |
| Malformed input is refused; a seeded encoder fault fails the suite | US-13 | Same files, and `encoder-fault-check` in both packages | 3 of 3 faults caught in each language |

## What was recorded, and what was constructed

The 16 recordings are real answers from Stellar Testnet (protocol 30) about the contract deployed on
18 October 2026. They cover archived and absent entries, errors 1101 to 1106, a contract's own error, two
host traps, a success, and a success that restores three archived entries automatically.

Three kinds of case are built from a recording, because Testnet does not produce them on demand:

- **`restorePreamble`.** Since protocol 23 a server normally restores entries automatically instead.
- **A live entry.** Every kit entry on Testnet had already been archived. See the defect below.
- **Mainnet refusal.** No request is sent to Mainnet, so there is nothing to record.

The two successes come from read functions (`is_issuer`, `decimals`), because a successful claim needs an
issuer key that was deliberately thrown away. The Week 4 Testnet runs will add a real `act` success.

## Defect found

| ID | Severity | Defect | Status |
|---|---|---|---|
| **DEF-S3-001** | Medium | New issuer, nonce and used-claim entries were archived after 7 days on Testnet, not kept for 90 days as documented. The crate only extended entries with less than 1 day of rent left, and Testnet starts new entries with 7. | Fixed in [PR #30](https://github.com/r-json/CoreFlow/pull/30) |

- **Effect.** The first transaction after a week also paid to restore the entries. No claim could be replayed,
  because an archived entry keeps its value.
- **Why tests missed it.** The test environment starts entries with less than a day of rent. The tests now use
  Testnet's settings.
- **Fix.** The threshold is 30 days in `coreflow-attest`, the marketplace example and the `coreflow create`
  template. **`coreflow-attest` 0.1.1 on crates.io still has the defect** until the next release.

## Still open

| Item | Needed for |
|---|---|
| npm `0.1.1` is not published; the Trusted Publisher must be added on npmjs.com first | Milestone M1 |
| The plan promises a *configurable* TTL threshold; it is still fixed in the crate | Decide before `v0.2.0-alpha` |
| Sprint 1 and Sprint 2 sign-offs are not signed | Closure of both sprints |
| Two Testnet runs from a scaffolded project, the guides and the `v0.2.0-alpha` release | Week 4, Milestone M4 |

## Run the checks

```bash
cd packages/cli && npm run setup && npm test
cd packages/sdk && npm test && npm run fault && npm run mutation
cd packages/attest && cargo test --all-features && bash scripts/encoder-fault-check.sh
```
