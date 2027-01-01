# Admin runbook

How to run CoreFlow day to day, and what to do when something goes wrong. It is written for the person in charge, not only for developers.

**Three rules**

1. Never paste a key, password or secret into a chat, an issue or a screenshot.
2. Do not change `WALLET_ENCRYPTION_KEY`, `AUTH_SECRET`, `ORACLE_SECRET_KEY`, `CRON_SECRET`, or the production database address or password until you have read [Changing keys](#changing-keys). One of them may be protecting people's wallets.
3. When unsure, pause new accounts first. Nobody loses anything while they are paused, and sign-in keeps working.

## Who can do what

| | Auditor | Admin |
|---|---|---|
| See the overview, accounts (emails hidden) and security log | Yes | Yes |
| Download the sign-up records | Emails hidden | Emails only after signing in again |
| Retry a failed Stellar set-up | No | Yes |
| Reveal one email, change a role, suspend or reactivate, pause new accounts | No | Yes, after signing in again |
| Copy someone else's wallet key | Never | Never |

**Becoming the first admin.** Put your Google email in `ADMIN_PROOF_EMAILS` in Vercel, redeploy, sign out of CoreFlow and sign in with Google. This works only while there is no active admin.

**Adding a second admin.** Ask them to sign in once. Open **Admin**, then **Accounts**, find them by their full email, and change their role. Have at least two admins, so one lost account does not lock you out.

## Every week (about 10 minutes)

1. Open **Admin**. Under **Keys and secrets**, check that nothing says **Missing**.
2. Check **Treasury**. Top it up if it says **Getting low**.
3. Open **Need attention** and retry the accounts that failed.
4. Open **Security log**. It should say the log is intact. Use **Copy count and fingerprint** and save the result with the date outside CoreFlow, for example in a private note. The next count must be the same or higher.
5. Look through the log for role changes, revealed emails or exports you do not recognise.

## Automatic watch

Point a free uptime monitor at these addresses, every 15 minutes or more:

- `https://coreflow.asia/api/health` should contain `"ok":true`.
- `https://coreflow.asia/api/health?check=sponsor` should contain `"sponsorStatus":"ok"`. `low` means top up soon. `paused` means new accounts are on hold. `unknown` means it has not been read yet: open the Admin overview once.

## When something goes wrong

### The site or sign-in broke after an update

1. In Vercel, open **Deployments** and use **Instant Rollback**. On the Hobby plan it goes back one version only.
2. Database changes only add things, so the older version still works.
3. Settings are not rolled back. If you changed one, change it back and redeploy.
4. If only the Google button is missing, the content policy may be blocking it. Rename `Content-Security-Policy` to `Content-Security-Policy-Report-Only` in `vercel.json`.

### People see "too many requests"

Someone is sending a lot of requests, or many people share one Wi-Fi.

- Expected event, such as a workshop: set `RATE_LIMITS=new_account=100/3600,sign_in=100/60,challenge=100/60` and redeploy. Remove it afterwards.
- A limit is wrong and blocks real people: set `RATE_LIMIT_MODE=record` and redeploy. This counts without refusing. Remove it the same day.

### New Stellar accounts are failing

1. Open **Admin** and look at **New accounts** and **Treasury**.
2. **Too low:** send XLM to the treasury address shown there. On Testnet, make a new test account in the [Stellar Lab](https://lab.stellar.org), fund it with Friendbot, and send its XLM to the treasury.
3. **Full for now:** the limit for 24 hours is used up. Wait, or raise `MAX_DAILY_SPONSORED_SIGNUPS`.
4. Otherwise check [Stellar's status page](https://status.stellar.org) and retry later. Retrying is safe: CoreFlow checks the ledger before it sends anything again.

About four sign-ups finish every 20 seconds. In a rush, others see a message and can finish from their workspace.

### An account looks abused or taken over

1. Find it under **Accounts** and suspend it with a short reason. This ends its sessions at once.
2. Check the security log for what it did.
3. Reactivate it when the owner has secured their Google account or wallet.

A suspended person cannot copy their key. That is acceptable on Testnet only.

### An admin account was taken over

1. From another admin account, suspend it and remove its role.
2. If there is no other admin: in Vercel, pause the project, then ask a developer to remove the role in the database.
3. Compare the security log with your last saved count and fingerprint.
4. Write down what was seen or changed. Tell the people affected.

### A secret leaked

| Secret | What to do |
|---|---|
| `SESSION_SECRET` | Replace it and redeploy. Everyone is signed out and can sign in again. Nothing is lost |
| `GOOGLE_CLIENT_SECRET` | Make a new one in Google Cloud, save it in Vercel, redeploy, then delete the old one |
| `ADMIN_PROOF_SECRET` | Replace or remove it, then redeploy |
| `STELLAR_SPONSOR_SECRET` | Pause new accounts. Move the remaining XLM to a new account, save its key, redeploy, resume |
| `WALLET_ENCRYPTION_KEY` | Follow [Changing keys](#changing-keys) the same day. If the database may have leaked too, treat every Google user's wallet key as exposed and tell them |
| Database password | First check that the wallet key shows **Set** and that the keys have been moved. Then change it in Neon and Vercel, and redeploy |

### The security log says it is not intact

1. Do not edit anything. Pause new accounts.
2. Save a copy of the database in Neon (a snapshot or branch).
3. Compare with your saved counts and fingerprints to see when it changed.
4. Change the database password as described above, and review who has access to Neon and Vercel.

### Stellar reset Testnet

Stellar wipes Testnet two to four times a year and [announces it](https://developers.stellar.org/docs/networks) at least two weeks ahead. Every account and transaction disappears, and links to Stellar Expert stop working. CoreFlow does not detect this by itself.

1. **Before the reset**, download the sign-up records as JSON from the Admin page. They are the lasting copy of each transaction ID.
2. **On the day**, pause new accounts.
3. **After the reset**, fund the treasury if you set `STELLAR_SPONSOR_SECRET` yourself. A treasury made by CoreFlow is funded again automatically.
4. Save a snapshot in Neon. Then run this in Neon's SQL editor. It marks every Testnet account as not set up yet and deletes nobody:

   ```sql
   UPDATE platform_wallets
   SET provisioning_status = 'PENDING', signup_tx_hash = NULL, signup_ledger = NULL, explorer_url = NULL,
     provisioning_error = NULL, signup_attempt = NULL, signup_reservation = NULL, signup_envelope_xdr = NULL,
     updated_at = NOW()
   WHERE network = 'testnet' AND provisioning_status IN ('CONFIRMED', 'SUBMITTED', 'FAILED_RETRYABLE');
   ```

5. Resume new accounts. Each person gets the same address back at their next sign-in, or when you retry them under **Need attention**. Each one counts toward the limit for 24 hours.
6. Ask a developer to deploy the example contract again and record a new evidence run, so the links on the home page work.

## Changing keys

The exact steps are in [Architecture and setup](ARCHITECTURE_AND_SETUP.md#changing-the-wallet-key). In short: keep the old key in `WALLET_ENCRYPTION_KEYS_PREVIOUS`, set the new one, run `keys:check`, run `keys:move`, and remove the old key only when it says that everything opens with the current key alone.

The Admin overview shows **Set** when a key is its own setting, and **Shared** when it is made from another secret. Aim for **Set** on both.

## Backups

- Neon can return the database to an earlier moment. The [Free plan keeps up to 6 hours](https://neon.com/docs/introduction/plans), and paid plans keep more.
- The daily backup in GitHub Actions is **off**. It starts when the repository variable `ENABLE_DB_BACKUP` is `true` and its storage secrets are set.
- A backup holds encrypted wallet keys and personal data. Keep it private, and delete old copies, because people are told that copies expire.
- Practise a restore before launch, into a new Neon branch and never over the live one. A backup you have not restored is only a hope.

## After any incident

Write down, the same day: what happened and when, who was affected, what fixed it, and one change that would prevent it. Keep names and secrets out of it.
