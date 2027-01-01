# ADR-003: Sign-in boundaries and fresh sign-in

**Status:** accepted and live since January 2027 (Testnet).

## Context

CoreFlow accepts Google and a Stellar wallet (Varial). A stolen or forgotten open session should not be enough to copy a key or delete an account.

## Decision

- Each account keeps the sign-in method it was created with.
- Adding another wallet address needs a message signed by that address.
- Exporting a key, deleting an account, revealing an email, changing a role or status, and pausing or resuming sponsorship need a sign-in from the last 10 minutes. A key export uses it up.
- Google's one-time code and the wallet message each work once. The wallet message is tied to the browser that asked for it.
- The session token is replaced after a fresh sign-in. Sessions end after 14 days, or 7 days without use. Admin sessions end after 12 hours.

## Alternatives

- **Emailed codes:** need an email provider.
- **Passkeys:** stronger, and a good next step, but more than the launch needed.

## Consequences

A fresh Google sign-in shows that the person completed Google's step just now. Google may not ask for the password again.

## Undo

Redeploy the previous version. Keep the first rule in any case.
