# Encoding

What exactly gets signed, and how to find the difference when two sides disagree. The normative definition is the [claim format](claim-format.md).

A signature covers 256 bytes, always in the same order. There are no optional fields and no lengths to get wrong. The network and the contract are inside those bytes, so a claim signed for one contract is useless at another.

## Look inside

```bash
(umask 077 && openssl rand -hex 32 > issuer.key)
npx @coreflow/cli sign --key-file issuer.key --network testnet \
  --contract CADQOBYHA4DQOBYHA4DQOBYHA4DQOBYHA4DQOBYHA4DQOBYHA4DQP5KR \
  --claim-type marketplace.delivery.v1 --subject order:42 --payload delivered --json > claim.json
node -p 'JSON.parse(require("fs").readFileSync("claim.json")).preimageHex' > signed.hex
npx @coreflow/cli inspect --file signed.hex --claim-type marketplace.delivery.v1
```

```text
  0..  4 ( 4B)  magic             4346434c
  6.. 38 (32B)  network_id        cee0302d59844d32bdca915c8203dd44b33fbb7edc19051ea37abedf28ecd472  # Testnet
SHA-256("marketplace.delivery.v1")
```

Names such as `order:42` are hashed with SHA-256. Only the hash is signed and sent to the contract. A hash of something easy to guess, like an order number, can be guessed back, so keep personal data out of names and payloads.

## Find a mismatch

If a signature is valid in one place and invalid in another, the two sides built different bytes. `diff` names the field. Here, one side used the wrong network:

```bash
npx @coreflow/cli sign --key-file issuer.key --claim claim.json --network futurenet --json > wrong.json
node -p 'JSON.parse(require("fs").readFileSync("wrong.json")).preimageHex' > wrong.hex
npx @coreflow/cli diff --file-a signed.hex --file-b wrong.hex || echo "exit code $?"
```

```text
Differs in 1 field(s); first difference at byte 6 (network_id
exit code 1
```

| Field that differs | Usual cause |
|---|---|
| `network_id` | Different network passphrases |
| `contract` | Signed for another contract, or an old deployment |
| `claim_type`, `subject` | Different spelling, or one side hashed twice |
| `payload_hash` | Payload changed after signing. JSON with other spacing is another payload |
| `nonce`, `claim_id` | The two sides use different [replay modes](replay.md) |

## In code

TypeScript:

```ts
import { comparePreimages, encodeClaim } from '@coreflow/sdk';

const differences = comparePreimages(encodeClaim(claim, ctx), bytesFromTheOtherSide);
```

Rust, inside the contract:

```rust
let bytes = coreflow_attest::preimage(&env, &claim);
```

If you write an encoder in another language, test it against the shared examples in [`packages/test-vectors`](../../packages/test-vectors). They hold 6 valid and 10 invalid claims with every byte listed.
