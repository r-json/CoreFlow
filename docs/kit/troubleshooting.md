# Troubleshooting

Start with the error itself. `explain` accepts a code, a name, or the text of a failed transaction:

```bash
npx @coreflow/cli explain "HostError: Error(Contract, #1106)"
```

```text
ClaimAlreadyUsed (#1106
Next step: This claim was already accepted; it cannot be submitted twice.
```

## The contract refused the claim

| Error | Likely cause | What to do |
|---|---|---|
| `1101 IssuerNotRegistered` | The admin never registered this key, or revoked it | Check with [`state`](rpc.md), then register the public key |
| `1102 InvalidWindow` | `expires_at` is not after `issued_at` | Sign again with a later expiry |
| `1103 ClaimExpired` | The claim is too old | Sign a new one. Allow more time with `--ttl` |
| `1104 InvalidReplayFields` | A sequence claim has a claim id, or a unique-id claim has a nonce | Sign again with one [mode](replay.md) |
| `1105 NonceMismatch` | Another claim came first, or one is missing | Read the next nonce with `state`, then sign with it |
| `1106 ClaimAlreadyUsed` | It was already accepted | Nothing to fix. Check the earlier transaction |
| `Error(Crypto, InvalidInput)` | The signature does not match the bytes | Follow [Invalid signature](#invalid-signature) |
| A code below 1101 | Your own contract refused it | Look in its error list. In generated projects: 1 wrong claim type, 2 wrong subject, 3 wrong replay mode, 4 no subject set |

## Invalid signature

The contract builds the signed bytes again with its own network and address. A wrong network or contract therefore looks like a bad signature. Check the claim against the contract you are calling:

```bash
(umask 077 && openssl rand -hex 32 > issuer.key)
npx @coreflow/cli sign --key-file issuer.key --network futurenet \
  --contract CADQOBYHA4DQOBYHA4DQOBYHA4DQOBYHA4DQOBYHA4DQOBYHA4DQP5KR \
  --claim-type marketplace.delivery.v1 --subject order:42 --payload delivered --json > claim.json
npx @coreflow/cli verify --claim claim.json --network testnet || echo "exit code $?"
```

```text
[FAIL         ] 6. Signature
exit code 1
```

If it still fails, compare the bytes from both sides with [`diff`](encoding.md#find-a-mismatch).

## Setup problems

| Message | What to do |
|---|---|
| `doctor` reports Rust or `wasm32v1-none` | Run `rustup toolchain install 1.97.1 --target wasm32v1-none` |
| `doctor` reports Stellar CLI | Update it to 30 or later. The old `soroban` command does not work |
| `soroban-sdk requires stellar-cli` during a build | Build with `stellar contract build`, not `cargo build` |
| `MissingSecretEnv` | Set `COREFLOW_ISSUER_SECRET`, or pass `--key-file` |
| A command refuses Mainnet | CoreFlow is for Testnet only |
| `insufficient_refundable_fee` | Rent was due between the dry run and the transaction. Simulate again and resend |

## Something that worked last month fails now

Stellar resets Testnet from time to time. A reset deletes every account and contract. Deploy again, register the issuer again, and sign new claims, because the contract address has changed.

## Still stuck

Open an issue at [github.com/r-json/CoreFlow](https://github.com/r-json/CoreFlow/issues) with the output of `doctor` and `verify --json`. Neither contains your secret. For a security problem, do not open an issue: see [SECURITY.md](../../SECURITY.md).
