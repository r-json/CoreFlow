# ADR-002: A security log that outlives accounts

**Status:** accepted and live since January 2027 (Testnet).

## Context

Records of sensitive actions must survive account deletion, while deletion must still remove the person. The host keeps its own logs only for a short time.

## Decision

- `platform_security_events` has no link that deletes with the user. Each record holds a random reference for the account, never an email, name, Stellar address or IP address.
- Deleting an account deletes the only place that connects the reference to a person. The record stays.
- The database refuses to edit, delete or empty the table. Each record includes the hash of the one before, and the Admin page shows whether the chain is intact.
- A sensitive action does not go ahead if its record cannot be written.

## Alternatives

- **Delete records with the user:** loses evidence.
- **Use a hash of the email as the reference:** emails can be guessed, so the hash can be reversed.
- **An outside log service:** costs money and gives another company the data. Worth doing before Mainnet.

## Consequences

- Someone with full control of the database could rebuild the chain or cut off its end. The runbook says to keep a weekly copy of the latest count and hash elsewhere.
- A database backup can still connect a reference to a person until that backup expires.

## Undo

Stop writing records and keep the table.
