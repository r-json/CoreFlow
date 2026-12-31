# CoreFlow Workbench

The site at [coreflow.asia](https://coreflow.asia): the home page, an example app that pays people once a school confirms them, and the claim tools for developers who use [`coreflow-attest`](../../packages/attest) and `@coreflow/sdk`.

> **Status: 0.x Alpha · Unaudited · Stellar Testnet Only.** Programs are practice only: no money moves and entries stay in the browser. The site never asks for a real secret key.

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

The static bundle in `dist/` uses relative paths and locally bundled fonts (`Inter` + `JetBrains Mono`, after the system font on Apple devices), so it runs cleanly from any static file host with zero external CDN requests.

## Pages

| Page                                                 | What it is for                                                                                                     |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Home (`#/`)                                          | What the toolkit does, with an example app and what does not work yet                                              |
| Programs (`#/programs`)                              | Paste a list of people and set money aside for them, with a return date                                            |
| Confirm (`#/confirm`)                                | What the school, clinic or trainer sees. Each confirmation is a real claim signed and checked with `@coreflow/sdk` |
| Report (`#/report`)                                  | Who was paid, with the proof for each payment and a CSV download                                                   |
| Research (`#/research`)                              | A working paper on repeat payments and on who releases money in existing projects                                  |
| Brand (`#/brand`)                                    | The logo in every version, colours, type and rules. Files are in `public/brand`                                    |
| Developers (`#/developers`)                          | Code samples, CLI commands and links to the tools below                                                            |
| Compose, Verify, Inspect (`#/compose` and so on)     | Sign a claim and try to break it; see which check fails; read or compare the 256 signed bytes                      |
| Test vectors, Error codes, Testnet evidence          | Run the 16 shared vectors, look up an error, and re-verify recorded Testnet runs                                   |
| Workspace (`#/workspace`) and Settings (`#/account`) | Saved claim drafts, profile, Testnet wallet, data export and account deletion                                      |

`src/lib/programs.ts` holds the payment rules, `src/lib/logo.ts` the shapes of the logo, `src/components/AppShell.tsx` the navigation, and `src/styles.css` the colours and type scale for both themes.

## What it does not do

- **It moves no money.** Practice programs do not touch Stellar. The Testnet contract that does hold tokens is [`examples/marketplace-hold`](../../examples/marketplace-hold). It releases one payment to one person, not a whole program.
- **The claim tools make no network requests**, so the registry (`1101`) and replay (`1105`, `1106`) checks are marked contract-only. Sign-in and saved drafts use the CoreFlow API.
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
npm test          # 89 unit and page tests
npm run e2e       # 19 Playwright browser tests (desktop 1280/1366/1440 + mobile 390)
```

`npm run e2e` uses an installed Google Chrome by default. Without Chrome, run `npx playwright install chromium` and set `PW_CHANNEL=chromium`.

## License

Apache-2.0
