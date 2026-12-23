# CoreFlow — X Content Plan (Sprints 1–4 · `v0.2.0-alpha`)

A 4-week editorial and engineering content plan for **CoreFlow `v0.2.0-alpha`** — an open-source toolkit for verifying issuer-signed off-chain Ed25519 claims in Soroban smart contracts (`coreflow-attest`, `@coreflow/sdk`, `@coreflow/test-vectors`, `@coreflow/cli`, `apps/workbench`).

All public technical posts maintain clear status labeling: **Apache-2.0, unaudited, Stellar Testnet only**.

---

## 1. Voice & Presentation Principles

Modeled on calm, research-grade engineering communication rather than hype-driven Web3 marketing:

- **Plain, direct prose.** Lead with what shipped or what broke. No exclamation marks, no arrow-emoji lists (`→`), no thread emojis (`🧵👇`), no filler slogans.
- **Receipts over claims.** Link directly to commits, pull requests, crates.io packages, Testnet transactions, and archived evidence.
- **One idea per visual.** Graphics act like editorial book covers or engineering essay headers — one serif headline, one minimalist geometric or schematic motif, generous negative space. Let the post copy carry the detail.
- **Honest scope.** Never overstate Mainnet readiness or audit status. The legacy payroll reference app stays out of scope.

---

## 2. Visual System (Editorial Print & Bauhaus Restraint)

Inspired by warm, paper-like editorial minimalism adapted to CoreFlow's own grounded palette:

- **Canvas:** `1600 × 900` (16:9, rendered at 2× HiDPI = `3200 × 1800` PNG).
- **Matte Surface Rotation (zero gradients, zero neon glows, zero dashboard chrome):**
  - Warm Archival Cream `#F3EFE6` (announcements & releases)
  - Soft Sage Paper `#E3E8DF` (security & engineering essays)
  - Warm Matte Charcoal `#191918` (infrastructure & release engineering)
  - Soft Slate Paper `#E4E8EC` (CLI & developer tooling)
- **Ink & Restrained Accents:**
  - Primary Ink `#191918` · Secondary Stone `#57554E` · Hairlines `rgba(25, 25, 24, 0.14)`
  - Archival Cobalt `#1E3A5F` · Muted Pine `#3B6250` · Restrained Ochre `#C99432`
- **Typography:**
  - Headlines: `Noto Serif` / `C059` (regular/medium weight, sentence case, editorial line-height `1.08–1.14`)
  - Body / Labels: `HarmonyOS Sans` / `Noto Sans` (quiet, understated)
  - Code / Technical: `Source Code Pro` (clean, unboxed or flat monograph plates)

---

## 3. Full 4-Sprint Content Calendar (16 Updates)

**Cadence:** 4 posts per week (Mon, Tue, Thu, Sat) around **9:30 PM PHT (`13:30 UTC`)** to overlap Philippines evening, European afternoon, and US East morning developer timelines.

### Sprint 1 (Week 1) — Grant, Provenance & CLI Core
*Ready to publish in [`week-1/posts.md`](week-1/posts.md) with artworks in [`week-1/artworks/`](week-1/artworks/).*

| # | Day | Focus | Verified Updates | Artwork |
|---|---|---|---|---|
| **W1-1** | Mon | Announcement *(Pin)* | CoreFlow receives a Stellar Philippines Instawards grant to ship `v0.2.0-alpha` over four weekly sprints. | `01-instawards-grant-announcement.png` |
| **W1-2** | Tue | Engineering | Six ways off-chain claims break on Soroban (signed-byte drift, replays, TTL ≠ expiry, temporary replay markers, `ed25519_verify` traps, `mock_all_auths`) + Browser Workbench. | `02-six-soroban-attestation-traps.png` |
| **W1-3** | Thu | Release Proof | Zero static publish tokens: `.github/workflows/release.yml` OIDC pipeline (PR #17), `coreflow-attest 0.1.1` live on crates.io, npm OIDC & 4-job `clean-install` matrix wired. | `03-oidc-trusted-publishing-v011.png` |
| **W1-4** | Sat | Sprint 1 Ship | `@coreflow/cli` core 5 commands (`sign`, `verify`, `inspect`, `diff`, `explain`) with env/file secret isolation, exact `1101–1109` check order, and `--json` output. | `04-coreflow-cli-sprint1-ship.png` |

### Sprint 2 (Week 2) — Doctor, Parity & Contract Scaffold
*Source: `docs/sprint-2/release-notes-sprint2-cli-scaffold.md` & PR #18 (19/19 GitHub Actions checks green).*

| # | Day | Focus | Verified Updates | Planned Visual |
|---|---|---|---|---|
| **W2-1** | Mon | Tooling | `coreflow doctor` (read-only checks for Node `>=22`, pinned Rust `1.97.1`, `wasm32v1-none`, Stellar CLI `30.0+`) and 16-vector Workbench golden-file parity. | `05-coreflow-doctor-parity.png` |
| **W2-2** | Tue | Feature | `coreflow create`: one command to scaffold a claim-gated Soroban contract (`soroban-sdk 29`) + TypeScript workspace supporting `--replay sequence` and `--replay unique-id`. | `06-coreflow-create-scaffold.png` |
| **W2-3** | Thu | Security | Why our generated scaffold bans `mock_all_auths`: exact `MockAuth` tests, negative non-admin tests, 6/6 mutation checks, and SEP-55 Sigstore WASM attestation. | `07-exact-auth-and-sep55.png` |
| **W2-4** | Sat | Sprint 2 Ship | Sprint 2 summary: PR #18 merged, 19/19 GitHub Actions checks green, `scaffold-e2e` matrix passing for both replay modes. | `08-sprint2-summary.png` |

### Sprint 3 (Week 3) — Read-Only RPC & Property Testing
*Source: `docs/kit/roadmap.md` & `docs/02-requirements-and-project-planning.md` (`US-09`–`US-12`).*

| # | Day | Focus | Verified Updates | Planned Visual |
|---|---|---|---|---|
| **W3-1** | Mon | Feature | `@coreflow/sdk/rpc` and `coreflow state`: inspect `CfaIssuer`, `CfaSeq`, `CfaUsed`, durability, and `liveUntilLedgerSeq` before paying a fee. Read-only; refuses Mainnet. | `09-coreflow-state-rpc.png` |
| **W3-2** | Tue | Protocol | `coreflow simulate`: dry-run `act(claim, signature)` to inspect `1101–1109` errors, host traps, Protocol 23+ auto-restore, and `restorePreamble`, tested against ≥12 recorded RPC fixtures. | `10-coreflow-simulate-p23.png` |
| **W3-3** | Thu | Verification | Cross-language property testing: `proptest` (Rust) and `fast-check` (TypeScript) verifying 10,000+ generated claims per language per CI run for byte-identical 256-byte `CFCL` v1 preimages. | `11-property-testing-10k.png` |
| **W3-4** | Sat | Sprint 3 Ship | Sprint 3 summary: read-only RPC inspection (`state`, `simulate`, ≥12 fixtures) and 10k+ cross-language property suites green in CI. | `12-sprint3-summary.png` |

### Sprint 4 (Week 4) — Evidence, Docs & `v0.2.0-alpha` Release
*Source: `docs/kit/roadmap.md` & `docs/02-requirements-and-project-planning.md` (`US-13`–`US-16`).*

| # | Day | Focus | Verified Updates | Planned Visual |
|---|---|---|---|---|
| **W4-1** | Mon | Verification | Testing the fuzzers: malformed-input generators and a seeded encoder-fault toggle that proves CI fails when encoding breaks. | `13-seeded-encoder-fault.png` |
| **W4-2** | Tue | Evidence | Two reproducible Testnet runs from a scaffolded project (including a fresh clone): SEP-55 `gh attestation verify`, `1106 ClaimAlreadyUsed` replay refusal, `coreflow state` TTL, and archived Horizon JSON with SHA-256 manifests. | `14-testnet-evidence.png` |
| **W4-3** | Thu | Documentation | Six developer guides (Getting Started, CLI, RPC, Encoding, Replay Protection, Troubleshooting) whose commands execute in CI on every push. | `15-executable-guides.png` |
| **W4-4** | Sat | Release *(Pin)* | CoreFlow `v0.2.0-alpha` live across all four packages on npm and crates.io (`@coreflow/sdk`, `@coreflow/test-vectors`, `@coreflow/cli`, `coreflow-attest`) with a `< 5 min` terminal walkthrough. | `16-v020-alpha-release.png` |

---

## 4. Publishing Checklist

1. Verify exact Stellar / Stellar Philippines X handles before tagging any account.
2. Attach the alt text from each week's `posts.md` to every image.
3. Keep external links either cleanly at the end of a short post or in Reply #1 depending on whether link-card preview or artwork focus is preferred (for image posts, put links in Reply #1).
4. Pin **W1-1** during Sprints 1–3; replace with **W4-4** once `v0.2.0-alpha` ships.
