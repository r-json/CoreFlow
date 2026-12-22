# CoreFlow Kit Workbench

The flagship landing page and offline browser Workbench for **CoreFlow Kit** (`https://coreflow.asia`). Build, sign, X-ray, diff, and verify the 256-byte Ed25519 claims that [`coreflow-attest`](../../packages/attest) checks inside Soroban contracts — without installing Rust, deploying anything, or sending a single network request.

> **Status: 0.x Alpha · Unaudited · Stellar Testnet Only.** Everything runs locally in this browser tab. The Workbench makes zero network requests and never asks for a real secret key.

## Run locally

Requires Node.js 20 or later.

```bash
cd apps/workbench
npm run setup   # builds packages/sdk, then installs the Workbench
npm run dev     # http://localhost:5173
```

`npm run setup` builds `packages/sdk` first because the Workbench consumes the local SDK directly from this repository.

To serve the production build instead:

```bash
npm run build
npm run preview   # http://localhost:4173
```

The static bundle in `dist/` uses relative paths and locally bundled fonts (`Inter` + `JetBrains Mono`), so it runs cleanly from any static file host with zero external CDN requests.

## Guided Workbench Modes

| Mode / Route                                           | What you can do                                                                                                                                                                                                                                                                                                                             | Runs                               |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| Overview (`#/`)                                        | Plain-English Soroban storytelling, 3 clickable real-world presets (`Order #42 Delivery`, `PAGASA Signal #3 Relief`, `Milestone Approval`), `npx @coreflow/cli create my-app` copy pill, 4-step spring stage, and pure-black DX showcase.                                                                                                   | Locally                            |
| 1. Sign & Verify (`#/compose`)                         | Edit a real-world fact, sign off-chain with a throwaway or public test key, watch the live 5-check pipeline, trigger **Break It on Purpose** attacks (`Simulate Replay (1106)`, `Tamper 1 Byte`, `Wrong Contract Binding`, `Expire Window`), and copy the matching `@coreflow/cli` command or `--json` output from the OLED Live Inspector. | Locally                            |
| 2. 256-Byte X-Ray & 3. Byte-by-Byte Diff (`#/inspect`) | Hover any byte or field pill to inspect exact offsets (`0..255`) synchronized with the 14-field table, verify an Ed25519 signature against those exact bytes, and jump straight to the first differing field between two preimages.                                                                                                         | Locally                            |
| 4. 16 Canonical Vectors (`#/vectors`)                  | Run all 16 shared cross-language vectors (6 valid, 10 invalid) live through `@coreflow/sdk`, and test another implementation's preimage and signature byte-for-byte.                                                                                                                                                                        | Locally                            |
| Verify (`#/verify`)                                    | Paste any Claim JSON + 64-byte signature and run the full 7-step contract verification order (`1101–1109`) at a chosen Unix timestamp.                                                                                                                                                                                                      | Locally                            |
| Error codes (`#/errors`)                               | Paste `stellar-cli` or RPC output to map `1101–1109`, Soroban host signature aborts (`Error(Crypto, InvalidInput)`), or `marketplace-hold` errors (`1–7`) with a copyable `coreflow explain` command.                                                                                                                                       | Locally                            |
| Testnet evidence (`#/evidence`)                        | Re-verify the committed `examples/marketplace-hold` Testnet runs (including `1106 ClaimAlreadyUsed` replay refusal) offline.                                                                                                                                                                                                                | Recorded data, re-verified locally |

## What it does not do

- **Zero network requests.** It does not contact Stellar RPC or Horizon, so on-chain registry (`1101`) and replay storage (`1105`, `1106`) checks are explicitly marked contract-only (with offline simulation available in the **Break It on Purpose** lab).
- **No wallet signing or transaction submission.** Generated `stellar contract invoke` and `@coreflow/cli` commands are for you to run locally.
- **No real secret keys.** Throwaway keys live only in browser memory and disappear when the tab closes. To verify a backend-signed claim, enter only the issuer's public key and paste the signature.

## Data sources

The Workbench reads committed repository sources directly at build time so it cannot drift:

- `packages/test-vectors/vectors/claim-v1.json`
- `examples/marketplace-hold/evidence/testnet-e2e-*.json`

## Tests

```bash
npm run typecheck
npm run format:check
npm test          # 55 tests: 36 logic tests in Node + 19 page tests in happy-dom
npm run e2e       # 14 Playwright browser tests (desktop 1280/1366/1440 + mobile 390)
```

`npm run e2e` uses an installed Google Chrome by default. Without Chrome, run `npx playwright install chromium` and set `PW_CHANNEL=chromium`.

## License

Apache-2.0
