# Stopping replays

A signed claim can be copied. Replay protection makes sure the contract accepts it once.

## Choose a mode

| | `sequence` | `unique-id` |
|---|---|---|
| The claim carries | The next number: 0, 1, 2… | A random 32-byte id |
| Accepted | Only in order, with no gaps | In any order |
| Choose it when | One sender submits claims about a subject in order | Several senders work at once, or order does not matter |
| Storage | One counter per issuer, claim type and subject | One entry per accepted claim |
| A second use fails with | `1105 NonceMismatch` | `1106 ClaimAlreadyUsed` |

If unsure, choose `unique-id`. In `sequence` mode, one claim that never arrives blocks the ones after it.

The issuer picks the mode for each claim, so your contract should insist on the mode it expects. Projects from `coreflow create` do:

```bash
npx @coreflow/cli create orders --replay sequence
grep "REQUIRED_REPLAY_MODE: ReplayMode" orders/contracts/orders/src/lib.rs
```

```text
ReplayMode::Sequence
```

## Sign in each mode

```bash
(umask 077 && openssl rand -hex 32 > issuer.key)
TO="--network testnet --contract CADQOBYHA4DQOBYHA4DQOBYHA4DQOBYHA4DQOBYHA4DQOBYHA4DQP5KR"
WHAT="--claim-type marketplace.delivery.v1 --subject order:42 --payload delivered"
npx @coreflow/cli sign --key-file issuer.key $TO $WHAT --replay sequence --nonce 0 --json > first.json
npx @coreflow/cli sign --key-file issuer.key $TO $WHAT --replay sequence --nonce 1 --json > second.json
npx @coreflow/cli sign --key-file issuer.key $TO $WHAT --replay unique-id --json > any-order.json
npx @coreflow/cli verify --claim second.json
```

```text
[CONTRACT-ONLY] 5. Not replayed
```

The command line cannot tell whether a claim was used. Ask the contract with [`state`](rpc.md).

## Expiry and storage are separate

A claim expires at its signed `expires_at`. After that it is refused with `1103`, used or not.

Storage rent is different. Used-claim entries are kept in persistent storage and extended to 90 days on each write. If the rent runs out, the entry is archived with its value. Archived is not the same as absent: the network restores the entry before the contract can read it, so an old claim cannot become usable again.

To have entries extended earlier or later than the default of 30 days left, call `rent::set_threshold` from a function that checks your admin. See [Storage and rent](../../packages/attest/README.md#storage-and-rent).
