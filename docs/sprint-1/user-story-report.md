# CoreFlow Kit — Sprint 1 User Story Report

- **Sprint:** Sprint 1 / Week 1 (Deliverable 1 part 1 & Deliverable 2 part 1 · Milestone M1 part 1)
- **Sprint Goal:** Prove registry trusted publishing (`v0.1.1` + 4-job `clean-install` matrix) and ship `@coreflow/cli` core commands (`sign`, `verify`, `inspect`, `diff`, `explain`) with `--json`, documented exit codes, and unit tests.
- **Branch:** `kit/v0.2.0-alpha` (off `main`)
- **Planned Scope:** 4 User Stories (`US-01` – `US-04`) · **20 Story Points** · **40 Hours** (30h Dev / 10h QA)

---

| Story ID | Story Title | Priority | Planned SP | Linked FR / NFR | Acceptance Criteria Summary | PR / Commit Ref | Execution Status | Completed SP |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **US-01** | Tag-Triggered `release.yml` (npm OIDC + crates.io Auth) & Packaging Hygiene | Must | 5 | FR-01, NFR-04, NFR-10 | `publishConfig.access = "public"` set on npm packages; `cargo publish --dry-run` passes; `.github/workflows/release.yml` enforces tag-to-manifest parity, runs full gates, and uses OIDC trusted publishing with auto provenance + `rust-lang/crates-io-auth-action`. | `[PENDING PR #]` | `[PENDING EXECUTION]` | `[0 / 5]` |
| **US-02** | `v0.1.1` Pipeline Proof Publish & 4-Job `clean-install` Matrix | Must | 5 | FR-01, FR-02, NFR-04, NFR-06 | `0.1.1` published for `@coreflow/sdk`, `@coreflow/test-vectors`, and `coreflow-attest`; `npm audit signatures` passes; `cargo search coreflow-attest` lists `0.1.1`; Node 22/24 × Linux/macOS matrix passes all 16 vectors in TS & Rust. | `[PENDING PR #]` | `[PENDING EXECUTION]` | `[0 / 5]` |
| **US-03** | `@coreflow/cli` Scaffolding + `sign` & `verify` Commands | Must | 5 | FR-03, FR-04, NFR-03, NFR-08 | `sign` reads issuer secret ONLY from env var or file (rejects CLI-arg secrets, never prints secrets); `verify` runs checks in exact Soroban verifier order, reports `1101–1109` & contract-only steps, supports `--json`, and exits non-zero on failure. | `[PENDING PR #]` | `[PENDING EXECUTION]` | `[0 / 5]` |
| **US-04** | `@coreflow/cli` `inspect`, `diff`, and `explain` Commands + `--json` | Must | 5 | FR-05, NFR-08 | `inspect` outputs all 14 fields with offsets, lengths, hex, and meanings; `diff` identifies every differing field and first byte offset; `explain` resolves `1101–1109`, `Error(Contract, #XXXX)`, `Error(Crypto, InvalidInput)`, and SDK errors. | `[PENDING PR #]` | `[PENDING EXECUTION]` | `[0 / 5]` |
| **TOTAL** | **Sprint 1 Backlog (`kit/v0.2.0-alpha` Week 1)** | **4 Must** | **20 SP** | **FR-01–05, NFR-01–10** | **All 4 Stories Verified Against Definition of Done (0 Payroll App Touches)** | — | `[X / 4 Done]` | `[X / 20 SP]` |
