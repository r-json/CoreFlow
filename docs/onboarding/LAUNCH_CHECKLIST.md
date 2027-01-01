# Launch checklist

For opening CoreFlow to the public **on Stellar Testnet**. Mainnet has its own list at the end, and CoreFlow stays locked to Testnet until all of it is done.

**How to decide.** Every item under "Must be done" is ticked: **Go**. Anything there still open: **No-go**.

## Must be done

Accounts and access

- [ ] Sign out of `coreflow.asia`, then sign in with Google using the email in `ADMIN_PROOF_EMAILS`. The **Admin** page appears.
- [ ] Open **Admin** and download the sign-up records once.
- [ ] Sign in once with Varial, then sign out.
- [ ] Turn on a passkey or hardware key for the Google, Vercel, Neon, GitHub and domain accounts that run CoreFlow.
- [ ] Choose a second person, have them sign in once, and make them an admin.

Keys

- [ ] In **Admin**, under **Keys and secrets**, both **Wallet encryption key** and **Session secret** say **Set**. If one says **Shared**, follow [Changing the wallet key](ARCHITECTURE_AND_SETUP.md#changing-the-wallet-key). Setting the session secret signs everyone out once.
- [ ] Keep an offline copy of the wallet key in a password manager. Without it, nobody can open the stored wallets.

Data

- [ ] Know how far back Neon can restore (the [Free plan keeps up to 6 hours](https://neon.com/docs/introduction/plans)) and decide if that is enough.
- [ ] Practise one restore into a new Neon branch.
- [ ] Replace the personal email on the privacy and terms pages with a support address.

Outside services

- [ ] Google Cloud Console: the consent screen is published, shows the CoreFlow name, and links to the home, privacy and terms pages.
- [ ] Google Cloud Console: `https://coreflow.asia` is listed under Authorized JavaScript origins, and the callback address under redirect URIs.
- [ ] The treasury shows **Enough**, and holds enough for the expected sign-ups: about 1 XLM stays reserved for each Google account.

Release

- [ ] Every check on `main` is green.
- [ ] `/api/health` answers `"ok":true`, `"network":"testnet"` and `"devAuthMode":false`.
- [ ] The Testnet and "not audited" notices are visible on the site.

## Should be done soon

- [ ] Add one rate limit rule in Vercel: **Firewall**, then a new rule. If **Request Path** starts with `/api`, then **Rate Limit**, fixed window, 60 seconds, 300 requests, key **IP address**. Use **Log** for a few days, then change it to **Too Many Requests (429)**. CoreFlow's own limits are finer, and this is an outer wall.
- [ ] Watch the two health addresses in the [runbook](ADMIN_RUNBOOK.md#automatic-watch).
- [ ] Turn on the daily backup, if Neon's history is too short.
- [ ] npm: set up trusted publishing for each package, so releases need no stored token.
- [ ] Check that every subdomain works on HTTPS. Only then add `includeSubDomains` to `Strict-Transport-Security`.
- [ ] Before a workshop, raise `new_account` in `RATE_LIMITS`. People on one Wi-Fi share a limit of 10 new accounts an hour.

## If you need to go back

1. Vercel, **Deployments**, **Instant Rollback**. Settings are not rolled back.
2. Leave the database as it is. Older versions work with it.
3. Follow the [runbook](ADMIN_RUNBOOK.md#when-something-goes-wrong).

## Before Mainnet

None of this is done yet. Real money changes what "good enough" means.

- [ ] An independent security audit of the contract crate and of this platform, with every serious finding fixed.
- [ ] Legal advice on holding keys for other people, in each country served.
- [ ] Wallet keys protected by a cloud key service, or a wallet design where CoreFlow cannot open them.
- [ ] Suspended people can still take out their key or their money.
- [ ] Closing an account first closes the Stellar account, so the reserve comes back.
- [ ] Two people must approve role changes, pauses, key moves and large treasury transfers.
- [ ] The security log is copied automatically to storage outside the database.
- [ ] The treasury is a multi-signature account with a small working balance.
- [ ] Stellar RPC with a provider and an agreement on uptime, in place of the public Horizon server.
- [ ] Tested backups with a written target for how much can be lost and how long a restore may take.
- [ ] Passkeys for admins.
- [ ] Someone on call, and a page that shows the status of the service.
- [ ] `COREFLOW_ALLOW_MAINNET=1` and separate session, wallet and sponsor keys. The server refuses Mainnet without them.
