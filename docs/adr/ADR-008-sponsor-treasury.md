# ADR-008: Protecting the sponsor treasury

**Status:** accepted and live since January 2027 (Testnet).

## Context

CoreFlow pays the reserve for each new Stellar account from one treasury. Many sign-ups at once, lost replies or an empty treasury must not overspend it or create duplicates.

## Decision

- A place in the daily limit is taken in the same database step that counts it. Deleting an account does not give it back.
- Wallet sign-ups may use at most half the limit, because new wallets cost nothing to make.
- One transaction is sent at a time, because Stellar accepts one per source account per ledger.
- The signed transaction is saved before it is sent. After a lost reply, CoreFlow asks the ledger what happened and resends the same one while it can still land.
- New accounts pause when the spendable balance reaches a floor. Admins can also pause them. Sign-in keeps working.
- Mainnet needs `COREFLOW_ALLOW_MAINNET=1` and separate session, wallet and sponsor keys.

## Differences from the first design

- The lock is a row with an expiry time, because the database connection used in production has no session to hold a lock in.
- A reservation is one row, and a place is given back by removing it. It needs no status column.
- **Not built:** automatic detection of a Testnet reset and re-registration of accounts. The runbook has the manual steps.

## Alternatives

Several sending accounts would allow more sign-ups a minute. A limit of 200 a day does not need them.

## Consequences

About four sign-ups finish every 20 seconds. Others are asked to try again in a minute, and nothing is lost.

## Undo

Redeploy the previous version. It counts reservations too, which is the safe side.
