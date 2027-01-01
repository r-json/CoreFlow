# CoreFlow — Onboarding Platform Architecture & Setup Guide

> **Phase 1 Technical Blueprint** for evolving `coreflow.asia` (`apps/workbench` + Vercel Node.js Functions + Neon/Postgres Drizzle ORM) into a user-onboarding-ready Stellar platform while keeping frozen `src/`, `prisma/`, `contracts/core-flow/`, and `packages/*` 100% untouched.

---

Related documents:

- [Decision records](../adr/README.md): what was decided, why, and how to undo it
- [Threat model](THREAT_MODEL.md): what could go wrong and what stops it
- [Admin runbook](ADMIN_RUNBOOK.md): weekly checks and what to do in an incident
- [Launch checklist](LAUNCH_CHECKLIST.md): what must be done before opening to the public, and before Mainnet

## 1. Repository Isolation Map

| Path | Role | Scope Rule |
|---|---|---|
| `api/` | Self-contained Vercel Node.js Fluid Compute Functions (`api/package.json` + 9 Web API route handlers + `api/_lib/` shared modules) | New onboarding platform backend; zero collision with frozen `src/` or `prisma/`. |
| `api/_lib/db/` | Drizzle ORM PostgreSQL schema (`platform_*` tables incl. `platform_auth_challenges`), numbered SQL changes applied once each (`platform_schema_migrations`), dual Neon Serverless (`@neondatabase/serverless`) + local `pg` driver | Uses `platform_*` table prefix to isolate completely from legacy Prisma tables. |
| `api/_lib/crypto/` | Envelope encryption (`AES-256-GCM` per-user DEK wrapped by versioned KEK), SEP-53 Ed25519 signature verifier, session token hashing, privacy-preserving signup commitment hashing | Never logs or returns plaintext secrets except on explicit confirmed user key export. |
| `api/_lib/stellar/` | CAP-33 Sponsored Reserves account creator (Google) + Varial on-chain registration relayer (`submitWalletRegistrationTx`) + `Memo.hash` proof commitment, Horizon client, treasury lock, recovery of lost replies, balance floor, Mainnet safety guards | Defaults strictly to Stellar Testnet; Mainnet requires `COREFLOW_ALLOW_MAINNET=1`, its own explicit keys and the daily cap. |
| `apps/workbench/` | Upgraded Vite + React 19 platform: dual Google + Varial (`@stellar/varial-sdk@7.0.0`) Sign-In Modal, Guided/Pro Compose UX, `#/workspace`, `#/account` (CRUD + Key Export + PQ ML-DSA-65 Lab + Account Erasure), Interactive 5-Step Walkthrough & Setup Checklist | Preserves zero-external-request Offline Mode on `/#/evidence` and all existing Vitest + Playwright gates. |
| `src/`, `prisma/`, `contracts/core-flow/`, `packages/*`, `docs/kit/claim-format.md` | Frozen Instawards `v0.2.0-alpha` & legacy payroll reference app | **ZERO MODIFICATIONS.** |

---

## 2. Vercel API Route Map (9 Functions — Safely Under Vercel Hobby 12-Function Limit)

| Endpoint | Methods | Purpose |
|---|---|---|
| `/api/health` | `GET` | Platform status, active Stellar network (`testnet`/`mainnet`), Google OAuth, Varial SEP-53 & Sponsor readiness flags, `pqReady: true`. `?check=sponsor` returns only the treasury's state (`ok`, `low`, `paused`) when it was last read, kept for 15 minutes. |
| `/api/auth/google/start` | `GET` | Starts Google OAuth 2.0 Authorization Code + PKCE flow (`state` + `code_verifier` signed in `HttpOnly` cookie). Supports demo sign-in on a developer's own computer only, when `COREFLOW_DEV_AUTH_MODE=1`. |
| `/api/auth/google/callback` | `GET` | Validates PKCE + exchanges Google code → verifies email → idempotently creates user, AES-256-GCM encrypted Stellar `G...` keypair, and submits CAP-33 sponsored account + signup commitment tx → sets `HttpOnly; Secure; SameSite=Lax` cookie → redirects to `/#/workspace?welcome=1` (new) or `/#/workspace` (returning). |
| `/api/auth/varial` | `POST` | Self-custodial Varial Wallet (`@stellar/varial-sdk`) authentication: `{ action: "challenge", address, purpose? }` issues a single-use, domain-bound, 5-minute expiring SEP-53 message challenge that works only in the browser that asked for it; `{ action: "verify", challengeId, address, signedMessage }` consumes the challenge atomically and verifies the Ed25519 SEP-53 signature. `purpose` is `login` (default), `step_up` (confirm a sensitive action) or `link_address` (add a second address to the signed-in account). Sign-in logs a Stellar registration tx (`Memo.hash`) on first signup, and sets an `HttpOnly` session cookie. |
| `/api/auth/session` | `GET`, `POST` | `GET`: returns authenticated user profile, wallets, signup proof receipt, active sessions, and draft count. `POST`: `{ action: "logout" }` revokes current session and clears cookie. `GET` also returns `role` and `permissions`, which only decide what the site shows. |
| `/api/account` | `GET`, `PATCH`, `DELETE` | `GET ?export=1`: full JSON data portability export. `PATCH`: update display name, handle, bio, `experienceMode` (`guided`/`pro`), `preferredPreset`, tutorial/checklist progress, or remove a linked wallet. `DELETE`: requires `{ confirmation: "DELETE" }` and a fresh sign-in, hard-deletes user/sessions/drafts/activity history and **cryptographically shreds** encrypted wallet keys & signup salt. |
| `/api/account/wallet` | `POST` | Authenticated wallet & security actions: `export_secret` (explicit confirmation and a fresh sign-in required → returns decrypted `S...` seed for Varial/Freighter import + logs audit event), `retry_sponsor` (idempotently retries CAP-33 provisioning if pending/failed), `register_pq_preview` (persists client-generated Protocol 30 ML-DSA-65 public key hash + context + lifecycle stage without touching server custody), `revoke_other_sessions`. |
| `/api/drafts` | `GET`, `POST`, `PATCH`, `DELETE` | Full CRUD for saved claim drafts scoped strictly to `session.userId`. |
| `/api/admin/onboarding-proof` | `GET` | Founder/auditor proof export (`?format=json\|csv`, optional `?includeEmail=1` for private internal audit, signed-in admins only; default exports anonymized user ID, email domain, Stellar `G...` address, confirmed `signupTxHash`, ledger, network, and Stellar Expert URL). Gated by `Authorization: Bearer $ADMIN_PROOF_SECRET` or a signed-in `AUDITOR` or `ADMIN`. Every export is recorded in the security log. |
| `/api/admin/overview` | `GET` | Account counts, sponsored sign-ups in the last 24 hours, treasury balance and state, whether sponsorship is paused, and where each secret comes from (`dedicated`, `derived`, `stored` or `none`), never a secret itself. |
| `/api/admin/users` | `GET`, `POST` | `GET`: accounts with masked emails, newest first, 25 at a time (`role`, `status`, `setup=needs_attention`, `cursor`). `POST`: `search` for a full email, Stellar address or account ID (`q`, in the body so that emails stay out of request logs), or `reveal`, `retry`, `set_role` or `set_status` for one `userId`. Suspending needs a `reason`, which only admins can read. |
| `/api/admin/audit` | `GET` | The security log, newest first (`action`, `cursor`, `limit`). The first page also says whether the log is intact, with the count and hash to keep a copy of. |
| `/api/admin/sponsorship` | `POST` | `{ action: "pause" }` or `{ action: "resume" }` for new sponsored accounts. |

All `/api/admin/*` addresses are one function, `api/admin/[resource].ts`.

### Workspace and Settings

- `#/workspace` shows the person's Stellar account, first steps and saved drafts. `#/account`, `#/account/stellar`, `#/account/data` and `#/account/lab` are the four Settings pages.
- After sign-in, new accounts open `#/programs?welcome=1`. Others return to the page they asked for, if it is a page of this site. Old `#/payments` links still work.
- A person whose Stellar set-up did not finish sees a plain reason and a "Finish set-up" button. Messages that CoreFlow did not write for them are shown to admins only.
- The home page links the newest recorded run in `EVIDENCE_RUNS` to Stellar Expert. Testnet resets remove old transactions, so record a new run after each reset.

### Admin Console

`#/admin`, `#/admin/accounts` and `#/admin/audit` show what these addresses return. The link appears in the sidebar, in Settings and in ⌘K for auditors and admins. Hiding it is a courtesy: the server checks the role on every request. Auditors see the same pages marked "Read-only", without any action.

- Changing a role or status and pausing ask for a confirmation that names the person and the effect, then for a fresh sign-in if the last one is too old.
- The page is a separate file that loads when someone opens it. If a release has replaced that file, the page asks for a reload.

**Rules for every route that changes something:**

- The request must come from CoreFlow's own pages (`Sec-Fetch-Site: same-origin`, or a matching `Origin` in older browsers). Anything else gets `403 CROSS_SITE_REQUEST`. Scripts that call these routes directly must send a matching `Origin`.
- Bodies must be `application/json` (`415`), at most 8 KB, or 64 KB for drafts (`413`), with no unknown fields (`400`).
- Each account keeps the sign-in method it was created with. Varial sign-in with an address that belongs to a Google account gets `409 ADDRESS_USES_GOOGLE_SIGN_IN`.

**Browser security headers** (`vercel.json`, sent with every page and API reply):

- `Content-Security-Policy` lists what a page may load: CoreFlow's own files and Google's sign-in button. The browser blocks everything else. If it ever blocks something it should not, rename the key to `Content-Security-Policy-Report-Only`: the browser then only reports, and blocks nothing.
- `X-Frame-Options: DENY` stops other sites from showing CoreFlow inside their pages.
- `Strict-Transport-Security` keeps browsers on HTTPS for two years. It does not cover subdomains.
- `Cross-Origin-Opener-Policy: same-origin-allow-popups` is what Google's sign-in window needs.
- `Permissions-Policy` turns off camera, microphone, location, payment and USB access.

`vite preview` reads the same file and always enforces the policy, so the browser tests (`e2e/headers.spec.ts`) fail if a page needs something it does not allow. Inline styles are allowed because the animations and Google's button use them. Inline scripts are not. The copy on GitHub Pages does not read `vercel.json` and has no sign-in service.

**Roles and account status** (`api/_lib/auth/permissions.ts`, `api/_lib/auth/access.ts`):

| | User | Auditor | Admin |
|---|---|---|---|
| Own workspace, drafts and account | Yes | Yes | Yes |
| View the overview, masked accounts, masked proof export and security log | No | Yes | Yes |
| Reveal emails, retry wallet setup, change roles or status, pause sponsorship | No | No | Yes |

- The server reads role and status from the database on every request. Not signed in gets `401`; signed in without permission gets `403`.
- **First admin:** while there is no active admin, the first verified Google sign-in from `ADMIN_PROOF_EMAILS` becomes one.
- Admins cannot change their own role or status, and the only active admin cannot delete their account (`409 LAST_ADMIN`).
- Suspending an account ends its sessions and refuses new sign-ins (`403 ACCOUNT_SUSPENDED`).
- Nobody, admins included, can export another person's key.
- **Safe to repeat:** asking for a role, status or pause that is already set changes nothing, adds no log entry and answers `{ "ok": true, "changed": false }`.

**Sessions and fresh sign-in** (`api/_lib/auth/session.ts`):

- Sessions end after 14 days, or after 7 days without use. Admin sessions end after 12 hours.
- Exporting a key, deleting an account, revealing emails, changing roles or status and pausing sponsorship need a sign-in from the last 10 minutes. Otherwise the answer is `403 FRESH_SIGN_IN_REQUIRED` and the site asks the person to sign in again.
- Signing in again must be the same Google account or wallet. It replaces the session token and does not extend the session. Each key export uses up the fresh sign-in.
- Google shows that the person completed its sign-in just now. It does not promise that they typed their password again, because they may still be signed in to Google in that browser.

**Rate limits** (`api/_lib/rate-limit.ts`, defaults in `LIMITS` in `api/_lib/config.ts`):

| Limit name | Default | Counted per |
|---|---|---|
| `challenge` (start a sign-in) | 10 per minute | Network |
| `sign_in` (finish a sign-in) | 10 per minute | Network |
| `new_account` | 10 per hour | Network |
| `retry_sponsorship` | 3 per 10 minutes | Account |
| `export_key` | 3 per hour | Account |
| `save_draft` | 60 per hour, 100 stored | Account |
| `reveal_email` | 20 per hour | Account |
| `admin_change` (role, status, retry, pause) | 30 per 10 minutes | Admin |
| `refused_sign_in_log` | 1 log entry per hour | Account |

- Over the limit gets `429 RATE_LIMITED` with `Retry-After`. Counts are kept in the database under a keyed hash, never an IP address or user ID.
- Periods are fixed, so up to twice the limit can pass around the moment one period ends and the next begins.
- **Before a workshop or a class**, raise `new_account`: people on one Wi-Fi share a network. For example `RATE_LIMITS=new_account=100/3600,sign_in=100/60,challenge=100/60`.

**Security log** (`platform_security_events`, written through `api/_lib/audit.ts`):

- It records the first admin, role and status changes, revealed emails, retried set-ups, pausing and resuming sponsorship, key exports, account erasures, proof exports and refused sign-ins of suspended accounts.
- It holds a random reference for each account, never an email, name, Stellar address or IP address. Erasing an account erases the link and keeps the record.
- The database refuses to edit or delete records, and each one includes the hash of the one before. `verifySecurityLog` finds edited or missing records. Someone with full control of the database could still rebuild the whole chain or cut off its end, so keep a copy of the latest count and hash somewhere else.
- A sensitive action does not go ahead if its record cannot be written.

**Sponsor treasury** (`api/_lib/stellar/treasury.ts`):

- **Daily limit.** A place is taken in the same database step that counts it, so simultaneous sign-ups cannot pass the limit. Wallet sign-ups (Varial) may use at most half, because new wallets cost nothing to make. A place is given back only when its transaction certainly did not land.
- **One at a time.** Stellar accepts one transaction per account per ledger. A lock in the database (`platform_locks`) lets one server send at a time and expires after 60 seconds if that server stops. A sign-up waits up to 20 seconds, then asks the person to try again.
- **Lost replies.** The signed transaction is saved before it is sent. If the reply is lost, the next attempt follows [Stellar's guide](https://developers.stellar.org/docs/data/apis/horizon/api-reference/errors/error-handling): it asks the ledger what happened, sends the same transaction again while it could still land, and builds a new one only when the first never will.
- **Balance floor.** New accounts pause when the spendable balance reaches `SPONSOR_BALANCE_FLOOR_XLM`, and the status turns `low` at twice that. Spendable means after the reserves the treasury must keep: each sponsored account holds 1 XLM. Sign-in still works while sign-ups are paused, and the account is set up on a later retry.
- **Pause switch.** An admin can also pause new sponsored accounts by hand. Transactions that were already sent are still followed up, and a sign-up that took its place just before the pause still finishes. `/api/health?check=sponsor` reports `paused` for both kinds of pause, and may be up to 15 minutes behind.

### Changing the wallet key

1. Move the current `WALLET_ENCRYPTION_KEY` value to `WALLET_ENCRYPTION_KEYS_PREVIOUS`. Set a new `WALLET_ENCRYPTION_KEY`, then redeploy. If no key was set before, leave the previous list empty and keep the older secret it was derived from unchanged.
2. Run `npm --prefix api run keys:check` with the production settings. It prints counts, never keys.
3. Run `npm --prefix api run keys:move`. It can be stopped and repeated. Each new copy is opened and compared with its address before it replaces the old one.
4. Only when it reports that everything opens with the current key alone, remove the previous key. Database backups made before the move still need it, so keep an offline copy for as long as you keep those backups.

---

## 3. Environment Variables (`.env.workbench.example`)

Never commit real values. Copy `.env.workbench.example` to `.env.local` for local dev or configure in Vercel Project Settings:

- `DATABASE_URL` — Neon Postgres pooled URL (via `vercel integration add neon`) or local Postgres URL (`postgresql://...`).
- `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET` — Google Cloud OAuth 2.0 Web Client credentials (Authorized redirect URI: `https://coreflow.asia/api/auth/google/callback` and `http://localhost:5173/api/auth/google/callback`; Authorized JavaScript origins: `https://coreflow.asia` and `http://localhost:5173`). Both sign-in modes need the origins: with a client secret, sign-in uses the redirect, but confirming a sensitive action always uses Google's popup button.
- `APP_BASE_URL` — Public origin (`https://coreflow.asia` in production; `http://localhost:5173` locally).
- `SESSION_SECRET` — 32+ byte hex secret for signing OAuth state cookies and session integrity.
- `WALLET_ENCRYPTION_KEY` — 64 hex chars (32-byte AES-256-GCM KEK) for envelope-encrypting embedded Stellar seeds (`WALLET_ENCRYPTION_KEY_VERSION=v1`). If it is unset on Testnet, the key is derived from another server secret (`AUTH_SECRET`, `ORACLE_SECRET_KEY`, `CRON_SECRET` or `DATABASE_URL`, in that order). Setting it later is safe: older wallets are still opened with the derived key, so keep that older secret unchanged until `keys:move` has finished.
- `WALLET_ENCRYPTION_KEYS_PREVIOUS` — Optional. Earlier wallet keys, separated by commas, kept while wallets move to the current one. See "Changing the wallet key".
- `STELLAR_NETWORK` — `testnet` (default) or `mainnet`.
- `STELLAR_SPONSOR_SECRET` — Funded Stellar `S...` Sponsor Treasury key paying CAP-33 reserves & fees (on Testnet, fund free via Friendbot).
- `COREFLOW_ALLOW_MAINNET` — Must explicitly be set to `1` alongside `STELLAR_NETWORK=mainnet` to unlock Mainnet. `SESSION_SECRET`, `WALLET_ENCRYPTION_KEY` and `STELLAR_SPONSOR_SECRET` must be set too: nothing is derived there, and sign-in is refused if one is missing.
- `MAX_DAILY_SPONSORED_SIGNUPS` — Daily sponsor budget guardrail (default `200`). Counted in `platform_sponsored_signups`, which keeps no user data and is not reduced by account deletion. Wallet sign-ups may use at most half.
- `SPONSOR_BALANCE_FLOOR_XLM` — Spendable XLM at which new sponsored accounts pause (default `25`).
- `ADMIN_PROOF_EMAILS` — Comma-separated Google accounts that may become the first admin. There is no default. Once an active admin exists, roles in the database decide and this list does nothing.
- `ADMIN_PROOF_SECRET` — Optional bearer secret for the same export without email addresses. No other secret is accepted in its place.
- `RATE_LIMITS` — Optional. Replaces single limits as `name=count/seconds`, separated by commas (periods up to 86400 seconds). Entries it cannot read are ignored and the default stays.
- `RATE_LIMIT_MODE` — Optional. `record` counts and logs but refuses nobody. Use it only to get people back in if a limit is wrong.
- `COREFLOW_DEV_AUTH_MODE` — Optional `1` for local development/E2E testing without Google Cloud credentials (works only when `APP_BASE_URL` is `localhost`, `127.0.0.1` or `[::1]`; refused on every Vercel deployment, previews included, and when `NODE_ENV === 'production'`).

---

## 4. Database Setup & Local Development

```bash
# 1. Install dependencies
npm --prefix packages/sdk ci && npm --prefix packages/sdk run build
npm --prefix api ci
npm --prefix apps/workbench ci

# 2. Apply any platform_* changes this database has not had yet (servers also do this at start)
npm --prefix api run db:migrate

# 3. Run local API server (port 8787) + Workbench Vite dev server (port 5173, proxies /api -> 8787)
npm --prefix api run dev
npm --prefix apps/workbench run dev

# 4. Run live Stellar Testnet CAP-33 sponsored account proof smoke test
npm --prefix api run test:live-sponsor
```
