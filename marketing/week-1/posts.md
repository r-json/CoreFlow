# CoreFlow — Week 1 X Posts

Artworks live in `marketing/week-1/artworks/` (`3200×1800`, 16:9).  
Verify exact X handles for Stellar / Stellar Philippines before tagging.

---

## Post 1 (Mon) — Stellar Philippines Instawards Grant *(Pin this post)*

- **Artwork:** [`artworks/01-instawards-grant-announcement.png`](artworks/01-instawards-grant-announcement.png)
- **Suggested time:** Monday, 9:30 PM PHT (`13:30 UTC`)

### Post
> CoreFlow has received a Stellar Philippines Instawards grant.
>
> Over the next four weeks, we are building v0.2.0-alpha: an open-source toolkit for verifying issuer-signed off-chain Ed25519 claims inside Soroban smart contracts.
>
> The work spans four weekly sprints: OIDC trusted publishing to npm and crates.io, a local CLI for signing and debugging claims, a contract scaffold with exact-auth tests and SEP-55 attestation, cross-language property fuzzing, and read-only Stellar RPC inspection.
>
> Apache-2.0, unaudited, Stellar Testnet only.

### Reply 1
> Repository and roadmap: https://github.com/r-json/CoreFlow
>
> Offline browser workbench (no Rust install required): https://r-json.github.io/CoreFlow/
>
> Grateful to Stellar Philippines and the Instawards reviewers for supporting open-source Soroban tooling.

### Alt Text
> Editorial graphic on warm archival cream paper titled "Backed by Stellar Philippines Instawards" for CoreFlow, with the subtitle "Building CoreFlow v0.2.0-alpha for Soroban" and a minimalist geometric seal in charcoal, muted cobalt, and ochre on the right. Footer reads "Open source · Apache-2.0 · Stellar Testnet".

---

## Post 2 (Tue) — Engineering Note: Six Ways Off-Chain Claims Break on Soroban

- **Artwork (Tweet 1):** [`artworks/02-six-soroban-attestation-traps.png`](artworks/02-six-soroban-attestation-traps.png)
- **Suggested time:** Tuesday, 9:30 PM PHT (`13:30 UTC`)

### Post 1
> When a Soroban contract needs to act on an off-chain fact—a delivery, an inspection, a sensor reading—calling `ed25519_verify` is the small part.
>
> Most failures happen in the layer around it. Six common traps we designed CoreFlow to remove:

### Post 2
> 1. Signed-byte drift. The TypeScript signer and Rust verifier serialize fields slightly differently, causing signatures to fail or fields to drop silently.
>
> 2. Cross-network replays. A valid Testnet claim is replayed on another contract or network unless both network passphrase and contract ID are bound into the signed bytes.

### Post 3
> 3. Storage TTL used as expiry. Anyone can extend a ledger entry's TTL, so it never bounds a claim's lifetime. Expiry has to live inside the signed payload (`expires_at`) and be checked against ledger time.
>
> 4. Replay markers in temporary storage. Once evicted, a previously accepted claim verifies again. Replay state belongs in persistent storage only.

### Post 4
> 5. `ed25519_verify` traps on invalid signatures instead of returning `false`, aborting the transaction. Cheap checks must run first with named errors (`1101–1109`).
>
> 6. `mock_all_auths` blindspots. Blanket auth mocking approves every call—delete an admin guard and the test suite still passes.

### Post 5
> CoreFlow encodes these into a fixed 256-byte `CFCL` v1 layout with 16 shared Rust/TypeScript vectors and 36/36 mutation-tested checks.
>
> You can inspect and verify claims locally in the browser workbench (nothing leaves the tab): https://r-json.github.io/CoreFlow/
>
> Security model: https://github.com/r-json/CoreFlow/blob/main/docs/kit/security-model.md

### Alt Text
> Editorial graphic on soft sage paper titled "Six ways off-chain claims break on Soroban" for CoreFlow. On the right, a 3 by 2 grid of minimalist geometric diagrams illustrates each failure mode: Byte drift, Replays, TTL not expiry, Temp storage, Host traps, and Auth mocks.

---

## Post 3 (Thu) — Milestone: Zero Static Publish Tokens (`coreflow-attest 0.1.1`)

- **Artwork:** [`artworks/03-oidc-trusted-publishing-v011.png`](artworks/03-oidc-trusted-publishing-v011.png)
- **Suggested time:** Thursday, 9:30 PM PHT (`13:30 UTC`)
- **Timing note:** Use **Draft A** immediately (`coreflow-attest 0.1.1` is live on crates.io now; npm `0.1.1` OIDC unlocks after the 72h recovery-code cooldown on `2026-12-25 20:14 UTC`). Use **Draft B** once the npm `0.1.1` OIDC publish and 4-job `clean-install` matrix complete.

### Draft A (Ready Now)
> `coreflow-attest 0.1.1` is now published on crates.io via GitHub OIDC trusted publishing, with zero long-lived registry tokens stored in CI.
>
> PR #17 adds a tag-triggered `release.yml` workflow with tag-to-manifest parity checks, `SHA256SUMS.txt` generation, and least-privilege `id-token: write` publishing through `rust-lang/crates-io-auth-action`. npm OIDC publishing and a 4-job clean-install matrix (Node 22/24 on Linux and macOS) are wired in the same pipeline for `@coreflow/sdk` and `@coreflow/test-vectors`.

### Draft B (After npm `0.1.1` Cooldown Unlocks)
> CoreFlow `0.1.1` is now live on both crates.io and npm via GitHub OIDC trusted publishing, with zero static publish tokens in CI.
>
> `coreflow-attest`, `@coreflow/sdk`, and `@coreflow/test-vectors` publish with cryptographic provenance (`npm audit signatures` passing), verified by a 4-job clean-install matrix across Node 22/24 on Linux and macOS.

### Reply 1
> Crate: https://crates.io/crates/coreflow-attest/0.1.1
>
> Release pipeline PR #17: https://github.com/r-json/CoreFlow/pull/17
>
> Release runbook: https://github.com/r-json/CoreFlow/blob/main/docs/kit/releasing.md

### Alt Text
> Minimalist schematic graphic on matte warm charcoal paper titled "Zero static publish tokens." for CoreFlow Release Engineering. A quiet horizontal line diagram connects three nodes: git tag v0.1.1, GitHub OIDC (id-token: write), and crates.io (coreflow-attest 0.1.1).

---

## Post 4 (Sat) — Sprint 1 Summary: `@coreflow/cli` Core

- **Artwork:** [`artworks/04-coreflow-cli-sprint1-ship.png`](artworks/04-coreflow-cli-sprint1-ship.png)
- **Suggested time:** Saturday, 9:30 PM PHT (`13:30 UTC`)

### Post
> Wrapping up Sprint 1 of CoreFlow v0.2.0-alpha.
>
> Alongside the OIDC release pipeline, we shipped the first five commands of `@coreflow/cli`:
>
> `sign` reads issuer secrets strictly from an environment variable or local file (CLI flags are rejected and secrets are scrubbed from output). `verify` runs off-chain checks in contract order (`1101–1109`). `inspect`, `diff`, and `explain` decode 256-byte `CFCL` v1 preimages, locate byte-level drift, and map contract or host errors to remediation steps.
>
> Every command outputs deterministic `--json` with zero external arg-parser dependencies. Next week: `coreflow doctor`, 16-vector Workbench parity, and `coreflow create`.

### Reply 1
> Sprint 1 release notes and verification commands: https://github.com/r-json/CoreFlow/blob/main/docs/sprint-1/release-notes-v0.1.1-sprint1.md
>
> `@coreflow/cli` distributes as a CI tarball during Sprints 1–3 and publishes to npm with `v0.2.0-alpha` in Week 4.

### Alt Text
> Editorial graphic on soft slate paper titled "Introducing @coreflow/cli" with the subtitle "Five local commands for signing, verifying, and debugging Soroban claims." On the right, a matte charcoal code plate displays sample output for coreflow verify and coreflow explain 1106 (ClaimAlreadyUsed).
