# Reading a deployed contract

Before you pay to submit a claim, ask the contract: does it trust this issuer, which nonce comes next, and was this claim used?

`state` and `simulate` only read. They never sign or submit, and they refuse Mainnet.

The examples use a contract that CoreFlow deployed on Testnet on 1 January 2027. Its record is in [docs/evidence](../evidence/scaffold-runs). Testnet resets delete contracts, so use your own if this one is gone.

## Who is trusted, and what was used

<!-- testnet -->
```bash
npx @coreflow/cli state \
  --contract CCQ3QNEJSJWB7753YOIV5PWTXHFQLWEECOO5QZKL5GK7T7J7476QSRBB \
  --issuer 41d04cd2c261bed78d72c455c4a01883f63659d9c1017c9273f566680dd60eae \
  --claim-id bdba83ae2e51499e6169b46628afcc173c78ac9eff6187eba24c221ed836786e
```

```text
registered
already used (a replay fails with 1106)
CfaUsed, persistent storage:
```

With a claim file, pass `--claim claim.json --contract C...` and `state` looks up the right entries itself.

`live until ledger N` is how long the storage is paid for. A ledger takes about 5 seconds, so 17,280 is one day. `archived` means the rent ran out. The value is kept, and a used claim is still used. `absent` means the entry was never written.

## Try a claim without paying

This submits nothing. The claim was accepted once already, so the contract would refuse it:

<!-- testnet -->
```bash
npx @coreflow/cli simulate \
  --claim CoreFlow/docs/evidence/scaffold-runs/unique-id-20270101164332-723a.json \
  --contract CCQ3QNEJSJWB7753YOIV5PWTXHFQLWEECOO5QZKL5GK7T7J7476QSRBB || echo "exit code $?"
```

```text
The contract would refuse this claim
exit code 1
```

If your contract's function is not called `act`, add `--function <name>`. When the claim would succeed, `simulate` also shows the fee.

A dry run is a snapshot. The claim can still expire, or be used by someone else, before your transaction lands.

## Mainnet is refused

```bash
npx @coreflow/cli state --network mainnet \
  --contract CCQ3QNEJSJWB7753YOIV5PWTXHFQLWEECOO5QZKL5GK7T7J7476QSRBB \
  --issuer 41d04cd2c261bed78d72c455c4a01883f63659d9c1017c9273f566680dd60eae || echo "exit code $?"
```

```text
Refusing the Stellar Mainnet passphrase.
exit code 2
```

## In code

```ts
import { isClaimUsed, readIssuerStatus, readNextNonce, simulateAct } from '@coreflow/sdk/rpc';

const { registered } = await readIssuerStatus(contractId, claim.issuer);
const { nextNonce } = await readNextNonce(contractId, claim);
const result = await simulateAct(contractId, claim, signature);
if (result.status === 'coreflow-error') console.log(result.error.nextStep);
```

Use `--rpc-url`, or `rpcUrl` in code, for another Testnet server. If the public one is busy, the error is `RpcUnavailable`: wait a moment and try again.

The full list of results is in the [SDK guide](../../packages/sdk/README.md#read-a-deployed-contract).
