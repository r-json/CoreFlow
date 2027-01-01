# ADR-007: Wallet keys and erasure

**Status:** accepted and live since January 2027 (Testnet).

## Context

CoreFlow holds an encrypted Stellar key for each person who signs in with Google. The key that encrypts them must be replaceable, and the site must say truthfully what deletion does.

## Decision

- `WALLET_ENCRYPTION_KEY` is the current key and `WALLET_ENCRYPTION_KEYS_PREVIOUS` holds earlier ones. Every stored key records which one it uses.
- `keys:move` re-encrypts in small batches, can be stopped and repeated, and opens each new copy before it replaces the old one.
- Deleting an account overwrites and removes the stored key. The site says that the Stellar record stays, and that backups can hold an encrypted copy until they expire.

## Differences from the first design

Testnet still accepts a wallet key derived from another server secret. The Admin page shows **Set** or **Shared**, so the owner can see it. Mainnet refuses to run without separate keys.

## Alternatives

A cloud key service is stronger and belongs in the Mainnet plan. It adds cost and setup that Testnet does not need.

## Consequences

- CoreFlow's server can technically open these keys. That is custody, and the site says so.
- Before Mainnet, close the person's Stellar account before deleting its key. Otherwise the reserve paid for it is lost.

## Undo

Earlier keys stay configured until every stored key opens with the current one, so each step can be reversed.
