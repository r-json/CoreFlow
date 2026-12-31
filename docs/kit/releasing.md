# Releasing CoreFlow (OIDC Trusted Publishing Runbook)

> **Status:** CoreFlow is unaudited and Stellar Testnet only. All regular releases publish exclusively from GitHub Actions ([`.github/workflows/release.yml`](../../.github/workflows/release.yml)) using short-lived OIDC tokens — **zero long-lived npm or crates.io tokens stored in GitHub Secrets**.

---

## 1. One-Time Registry Bootstrap (`0.1.0`)

Neither **npm Trusted Publishing** nor **crates.io Trusted Publishing** can create a brand-new package or crate via OIDC on its very first upload — the package/crate must already exist on the registry so you can bind `release.yml` in its settings.

Execute this bootstrap **once** from your local workstation before tagging `v0.1.1`:

### 1.1 Bootstrap npm Packages (`@coreflow/test-vectors` & `@coreflow/sdk`)

1. Ensure you own the `@coreflow` npm organization (or account) and keep the current `0.1.0-alpha` version (or temporary `0.1.0`) for the one-time bootstrap. Passing `--tag alpha` on `0.1.0-alpha` keeps the `latest` dist-tag clean until the OIDC `v0.1.1` release sets `latest`.
2. Authenticate interactively with 2FA (`npm login`) and publish each package once:
   ```bash
   (cd packages/test-vectors && npm ci && npm publish --access public --tag alpha)
   (cd packages/sdk && npm ci && npm run build && npm publish --access public --tag alpha)
   ```
3. Immediately log out (`npm logout`) and on **npmjs.com** open **Settings → Trusted Publisher** for **both** `@coreflow/test-vectors` and `@coreflow/sdk`:
   - **Provider:** GitHub Actions
   - **Repository owner:** `r-json`
   - **Repository name:** `CoreFlow` (exact casing)
   - **Workflow filename:** `release.yml` *(filename only — NOT `.github/workflows/release.yml`)*
   - **Publishing access:** Lock to **"Require two-factor authentication and disallow tokens"** once linked.
   - *(Note: unvalidated npm trusted publisher bindings expire in 2 days — push `v0.1.1` within 48 hours to validate.)*

### 1.2 Bootstrap `coreflow-attest` on crates.io

1. Use the current `0.1.0-alpha` version in `packages/attest/Cargo.toml` (with `Cargo.lock` synced via `cd packages/attest && cargo check --offline`).
2. Mint a single-use, minimal-scope (`publish-new`, short expiry) crates.io token, run `cargo publish --locked` once in `packages/attest/`, and **immediately revoke that token** on crates.io.
3. On **crates.io → `coreflow-attest` → Settings → Trusted Publishing**, add:
   - **Publisher:** GitHub
   - **Repository owner:** `r-json`
   - **Repository name:** `CoreFlow`
   - **Workflow filename:** `release.yml`

---

## 2. Cutting the OIDC Proof Release (`v0.1.1`)

Once Trusted Publishing is linked on both registries and temporary tokens are revoked:

1. Bump version to **`0.1.1`** in:
   - `packages/test-vectors/package.json` (`"version": "0.1.1"`)
   - `packages/sdk/package.json` (`"version": "0.1.1"`)
   - `packages/attest/Cargo.toml` (`version = "0.1.1"`)
2. Sync `packages/attest/Cargo.lock` so `cargo publish --locked` passes:
   ```bash
   (cd packages/attest && cargo check)
   ```
3. Add `## [0.1.1] - YYYY-MM-DD` entries to `packages/sdk/CHANGELOG.md`, `packages/test-vectors/CHANGELOG.md`, and `packages/attest/CHANGELOG.md`.
4. Run local preflight validation:
   ```bash
   node scripts/verify-release-versions.mjs --tag v0.1.1
   (cd packages/attest && cargo publish --dry-run --locked)
   (cd packages/sdk && npm pack --dry-run)
   (cd packages/test-vectors && npm pack --dry-run)
   ```
5. Commit, merge into `main` via PR, then push the tag:
   ```bash
   git tag -a v0.1.1 -m "CoreFlow v0.1.1 (OIDC release pipeline proof)"
   git push origin v0.1.1
   ```
6. Verify the automated workflow run:
   - `verify` → `publish-npm` (OIDC + auto provenance) + `publish-crates` (`crates-io-auth-action`) → 4-job `clean-install` matrix (Node 22/24 × Linux/macOS) → `github-release` (`SHA256SUMS.txt`, `release-metadata.json`, `RELEASE_NOTES.md`).
   - Confirm locally:
     ```bash
     npm audit signatures
     cargo search coreflow-attest
     ```

---

## 3. Week 4 Heads-Up: Bootstrapping `@coreflow/cli` Before `v0.2.0-alpha`

The same first-publish rule applies to `@coreflow/cli` because it does not exist on npm until Week 4:

1. Ensure `packages/cli/package.json` uses a publishable semver specifier for `@coreflow/sdk` (never `file:../sdk` — `scripts/verify-release-versions.mjs` fails fast if a `file:` dependency is present).
2. Manually bootstrap `@coreflow/cli@0.2.0-alpha.0` once with `--tag alpha --access public` via interactive 2FA `npm login`, immediately bind Trusted Publishing (`r-json/CoreFlow`, workflow `release.yml`), and lock to 2FA / disallow tokens.
3. Bump all four packages (`@coreflow/test-vectors`, `@coreflow/sdk`, `@coreflow/cli`, `coreflow-attest`) to `0.2.0-alpha`, sync `Cargo.lock`, verify with `node scripts/verify-release-versions.mjs --tag v0.2.0-alpha`, merge to `main`, and push tag `v0.2.0-alpha`.
4. Once `npm view @coreflow/cli version` resolves, remove the "not on npm yet" notices: `apps/workbench/src/components/CliNpmNote.tsx` and its uses, the two "CLI command copied" toasts, `README.md`, and `packages/cli/README.md`.
