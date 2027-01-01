# Getting started

Sign a claim, check it, and generate a contract that accepts it. Allow about 10 minutes, most of it compiling.

> CoreFlow is unaudited and for Stellar Testnet only.

You need Node.js 22 or later, Git, [Rust](https://rustup.rs) and [Stellar CLI](https://developers.stellar.org/docs/tools/cli/install-cli) 30 or later.

## 1. Install the command-line tool

Work in a new, empty folder. The command-line tool is not on npm yet; it arrives with `v0.2.0-alpha`. Until then, build it from source:

```bash
git clone --quiet --depth 1 https://github.com/r-json/CoreFlow.git
(cd CoreFlow/packages/sdk && npm ci && npm run build && npm pack --pack-destination ../../..)
(cd CoreFlow/packages/cli && npm ci && npm run build && npm pack --pack-destination ../../..)
npm init -y
npm install ./coreflow-sdk-*.tgz ./coreflow-cli-*.tgz
```

Always type the full name, `@coreflow/cli`. The package called `coreflow` on npm is an unrelated project.

Check your tools:

```bash
npx @coreflow/cli doctor --toolchain-file CoreFlow/packages/attest/rust-toolchain.toml
```

```text
PASS: CoreFlow toolchain is ready.
```

## 2. Sign a claim

An **issuer** is whoever vouches for a fact: a courier, a lab, your own backend. It needs an Ed25519 key, not a Stellar account. Make a key for testing:

```bash
(umask 077 && openssl rand -hex 32 > issuer.key)
```

Sign the statement "order 42 was delivered" for one contract on Testnet:

```bash
npx @coreflow/cli sign --key-file issuer.key \
  --network testnet --contract CADQOBYHA4DQOBYHA4DQOBYHA4DQOBYHA4DQOBYHA4DQOBYHA4DQP5KR \
  --claim-type marketplace.delivery.v1 --subject order:42 \
  --payload '{"status":"delivered"}' --replay unique-id --json > claim.json
```

`claim.json` holds the claim and its signature, and no secret. The claim is valid for 15 minutes. Use `--ttl <seconds>` for another lifetime.

## 3. Check it

```bash
npx @coreflow/cli verify --claim claim.json
```

```text
PASS: All off-chain verification checks succeeded.
  [PASS         ] 6. Signature
```

Three steps say `CONTRACT-ONLY`. Only the contract knows which issuers it trusts and which claims it has accepted.

## 4. Generate a contract

```bash
npx @coreflow/cli create demo --replay unique-id \
  --attest-path CoreFlow/packages/attest --sdk-path ./coreflow-sdk-*.tgz
cd demo
cargo test
stellar contract build
npm install
npm run bindings
npm test
```

The contract is in `demo/contracts/demo/src/lib.rs`. Its `act` function verifies the claim, then does the work. Replace that work with your own.

## 5. Run it on Testnet

This funds two throwaway accounts, deploys the contract, submits one claim and shows that a second use is refused. The accounts' keys stay in your Stellar CLI, under names that start with `cf-`:

<!-- testnet -->
```bash
npm run testnet
```

```text
replay refused with #1106
```

## Next

- [Commands](cli.md)
- [Stopping replays](replay.md)
- [Reading a deployed contract](rpc.md)
- [Security model](security-model.md): what CoreFlow checks and what it leaves to you
