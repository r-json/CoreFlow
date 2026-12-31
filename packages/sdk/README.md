# @coreflow/sdk

Encode, sign and verify signed claims for Soroban contracts.

A claim is a statement an **issuer** makes about a **subject** ("order 42 was delivered"), signed with the issuer's Ed25519 key so a contract can act on it. This package builds the 256-byte preimage, signs it on the issuer's backend, and pre-verifies it on the client before anything is submitted. It does not deploy, fund or release anything.

> **Status: 0.1.0-alpha — unaudited, testnet only.** The API may change between 0.x releases.

Wire format and error codes: [claim-format.md](../../docs/kit/claim-format.md) (normative).

## Install

The package is not on the npm registry yet. Build it from the tagged
repository and install the tarball:

```sh
git clone --branch v0.1.0-alpha https://github.com/r-json/CoreFlow.git
cd CoreFlow/packages/sdk && npm ci && npm run build && npm pack
# then, in your project:
npm install /path/to/CoreFlow/packages/sdk/coreflow-sdk-0.1.0-alpha.tgz
```

ESM only. Works in Node 20+ and in browsers (the package source uses no Node built-ins).

## Build a delivery claim

```ts
import { Networks } from '@stellar/stellar-base';
import { claimType, issuerPublicKey, randomClaimId, sha256, type Claim, type ClaimContext } from '@coreflow/sdk';

// Binds the claim to one network and one verifying contract.
const ctx: ClaimContext = {
  networkPassphrase: Networks.TESTNET,
  contractId: 'C...', // the contract that will verify the claim
};

const payload = new TextEncoder().encode(JSON.stringify({ orderId: 42, status: 'delivered' }));
const now = BigInt(Math.floor(Date.now() / 1000));

const claim: Claim = {
  issuer: issuerPublicKey(process.env.ISSUER_SECRET!), // 32-byte public key
  claimType: claimType('marketplace.delivery.v1'),
  subject: sha256('order:42'),
  payloadHash: sha256(payload), // the payload itself stays off-chain
  payloadEncoding: 'raw', // or 'xdr' for an XDR-encoded ScVal
  replay: { mode: 'unique-id', claimId: randomClaimId() }, // or { mode: 'sequence', nonce: 0n }
  issuedAt: now,
  expiresAt: now + 3600n, // must be later than issuedAt
};
```

Replay modes: `sequence` claims are ordered per (issuer, claim type, subject) and carry a `nonce`; `unique-id` claims carry a random `claimId` and may arrive in any order.

## Sign on the issuer backend

```ts
import { signClaim, toHex } from '@coreflow/sdk';

// issuerSecret: an S... secret key, a 32-byte seed, or a stellar-base Keypair.
const { preimage, signature } = signClaim(claim, ctx, process.env.ISSUER_SECRET!);

// Send these to whoever submits the claim.
console.log(toHex(preimage).length / 2); // 256
console.log(toHex(signature).length / 2); // 64
```

`signClaim` throws `ClaimError('IssuerMismatch')` if the secret does not belong to `claim.issuer`. Keep the secret on the server.

## Pre-verify on the client

```ts
import { ClaimError, verifyClaim } from '@coreflow/sdk';

try {
  verifyClaim(claim, ctx, signature); // optional: { now: 1790000060n }
} catch (e) {
  if (e instanceof ClaimError) {
    console.error(e.code, '-', e.nextStep); // e.g. ClaimExpired - Ask the issuer for a fresh claim.
  }
  throw e;
}
```

`verifyClaim` returns nothing on success and throws `ClaimError` on failure, checking in this order: `InvalidWindow`, `ClaimExpired`, `InvalidReplayFields`, `InvalidSignature`. A claim is valid while `now <= expiresAt`.

It cannot see chain state, so it does not check that the issuer is registered or that the nonce or claim id is unused. The contract enforces both.

## Map a contract error code

When a transaction fails with a contract error between 1101 and 1109, turn the number into a typed error:

```ts
import { fromContractErrorCode } from '@coreflow/sdk';

const err = fromContractErrorCode(1103);
if (err) {
  console.log(err.code); // 'ClaimExpired'
  console.log(err.nextStep); // 'Ask the issuer for a fresh claim.'
}
```

It returns `undefined` for any other number.

## Pass a claim around as JSON

`claimToJSON` and `claimFromJSON` use the field names of the on-chain `Claim`
struct, so the same object travels from the issuer to a relayer, into a log, or
into `stellar contract invoke`. u64 values are decimal strings; `claimFromJSON`
also accepts safe-integer numbers and rejects unknown keys.

```ts
import { claimFromJSON, claimToJSON } from '@coreflow/sdk';

const json = JSON.stringify(claimToJSON(claim)); // send to the relayer
const received = claimFromJSON(json); // back to a typed Claim
```

## Debug the signed bytes

When a signature verifies in one language but not the other, compare the bytes
each side signed:

```ts
import { comparePreimages, decodePreimage, fromHex, identifyNetwork, verifyPreimage } from '@coreflow/sdk';

const fromSigner = fromHex(signerPreimageHex);
const fromContract = fromHex(contractTestPreimageHex);

comparePreimages(fromSigner, fromContract).map((d) => d.name); // e.g. ['contract']
identifyNetwork(decodePreimage(fromContract).networkId)?.name; // 'testnet'
verifyPreimage(fromSigner, signature); // throws InvalidSignature unless these bytes were signed
```

`verifyPreimage` only checks that the signature belongs to these exact bytes
and the issuer inside them. It does not check the network, contract, window,
expiry or replay fields; `verifyClaim` does.

## Read a deployed contract

`@coreflow/sdk/rpc` answers the questions a claim check cannot answer off-chain:
does the contract trust this issuer, which nonce comes next, was this claim used?

```ts
import { isClaimUsed, readIssuerStatus, readNextNonce, simulateAct } from '@coreflow/sdk/rpc';

const { registered } = await readIssuerStatus(contractId, claim.issuer);
const { nextNonce } = await readNextNonce(contractId, claim); // sequence claims
const { used, entry } = await isClaimUsed(contractId, { issuer: claim.issuer, claimId }); // unique-id claims

const result = await simulateAct(contractId, claim, signature);
if (result.status === 'coreflow-error') console.log(result.error.code, result.error.nextStep);
```

- **Read-only.** It calls `getNetwork`, `getLedgerEntries` and `simulateTransaction`. It never signs or submits.
- **Testnet-only.** Mainnet passphrases and endpoints are refused before any request, and a server that reports another
  network is refused before anything is read. Pass `rpcUrl` to use another Testnet provider.
- **`entry.status`** is `live`, `archived` or `absent`. An archived entry has run out of rent but keeps its value, so an
  archived claim is still used. `entry.liveUntilLedgerSeq` is 0 once an entry is archived.
- **`simulateAct`** calls `act(claim, signature)`. Use `functionName` and `leadingArgs` for a contract with another entry
  point, such as `release(hold_id, claim, signature)`. Its `status` is `success`, `restore-required`, `coreflow-error`
  (1101-1109), `contract-error` or `host-trap`. On success, `restoredEntries` counts the archived entries that the call
  restores by itself.
- **Errors.** An unusable server throws `RpcError` with a `code` and a `nextStep`; bad arguments throw `ClaimError`.

## API

| Export | Purpose |
|---|---|
| `encodeClaim(claim, ctx)` | The 256-byte preimage. |
| `signClaim(claim, ctx, issuerSecret)` | `{ preimage, signature }`. |
| `verifyClaim(claim, ctx, signature, opts?)` | Throws `ClaimError` on failure. |
| `ClaimError`, `fromContractErrorCode(code)` | Typed errors with a `code` and a `nextStep`. |
| `sha256`, `claimType`, `networkId`, `contractDigest` | Digests used in the preimage. |
| `claimToJSON(claim)`, `claimFromJSON(json)` | Portable JSON with the on-chain field names. |
| `decodePreimage(bytes)`, `PREIMAGE_LAYOUT` | Read a preimage back into its fields; the byte layout table. |
| `comparePreimages(a, b)` | The fields that differ between two preimages. |
| `verifyPreimage(bytes, signature)` | Is this the embedded issuer's signature over exactly these bytes? |
| `identifyNetwork(networkId)`, `KNOWN_NETWORKS` | Name the public network a `network_id` belongs to. |
| `issuerFromStrkey(G...)`, `issuerToStrkey(bytes)` | Convert an issuer key to and from its `G...` form. |
| `issuerPublicKey`, `randomClaimId`, `toHex`, `fromHex` | Helpers. |
| `Claim`, `ClaimContext`, `ClaimJSON`, `DecodedPreimage`, `ClaimErrorCode`, `IssuerSecret` | Types. |

Malformed arguments (wrong byte length, integers outside the u64 range, invalid strkeys) throw `ClaimError('InvalidInput')`.

## License

Apache-2.0
