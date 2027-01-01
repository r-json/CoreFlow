import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { Keypair } from '@stellar/stellar-sdk';
import { eq } from 'drizzle-orm';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const google = vi.hoisted(() => ({
  identity: { googleSub: '', email: '', emailVerified: true, displayName: 'Test Builder' },
  tokenError: null as Error | null,
}));

// Only Google's network-bound token check is replaced; the route, nonce and database code are real.
vi.mock('../_lib/auth/google.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../_lib/auth/google.js')>()),
  verifyGoogleIdToken: async () => {
    if (google.tokenError) throw google.tokenError;
    return google.identity;
  },
}));

import * as accountRoute from '../account/index.js';
import * as googleCallback from '../auth/google/callback.js';
import * as varialRoute from '../auth/varial.js';
import { createGisNonceChallenge } from '../_lib/auth/google.js';
import {
  onboardOrLoginGoogleUser,
  onboardOrLoginVarialUser,
  provisionSponsoredAccountForWallet,
} from '../_lib/auth/onboarding.js';
import { createUserSession } from '../_lib/auth/session.js';
import { getPlatformConfig, type PlatformConfig } from '../_lib/config.js';
import { encryptSeedEnvelope, sha256Hex } from '../_lib/crypto/envelope.js';
import { openWalletSeed } from '../_lib/crypto/wallet-key.js';
import { closeDb, ensurePlatformSchema, setTestDbOverride, type PlatformDb } from '../_lib/db/client.js';
import * as schema from '../_lib/db/schema.js';
import {
  findRegistrationInHistory,
  type SponsorProvisionResult,
  type SponsorTransport,
} from '../_lib/stellar/sponsor.js';

const ORIGIN = 'http://localhost:5173';
const sponsorPub = Keypair.random().publicKey();

function confirmed(seed: string): SponsorProvisionResult {
  const txHash = sha256Hex(seed);
  return {
    txHash,
    ledger: 777,
    explorerUrl: `https://stellar.expert/explorer/testnet/tx/${txHash}`,
    sponsorPublicKey: sponsorPub,
    network: 'testnet',
    registrationMode: 'CAP33_SPONSORED_CREATE',
  };
}

/** A transport whose submissions run `submit`, counting every on-chain attempt. */
function transportOf(
  submit: (commitment: string, attempt: number) => Promise<SponsorProvisionResult>,
  findExistingRegistration?: SponsorTransport['findExistingRegistration'],
) {
  const calls = { submitted: 0 };
  const run = (commitment: string) => submit(commitment, ++calls.submitted);
  const transport: SponsorTransport = {
    submitSponsoredCreateAccount: (input) => run(input.commitmentHashHex),
    submitWalletRegistrationTx: (input) => run(input.commitmentHashHex),
    ...(findExistingRegistration ? { findExistingRegistration } : {}),
  };
  return { transport, calls };
}

describe('Onboarding resilience: retries, races, partial signups and error hygiene', () => {
  let pglite: PGlite;
  let db: PlatformDb;
  let config: PlatformConfig;
  let n = 0;

  const identity = () => {
    n += 1;
    return { googleSub: `sub-${n}`, email: `user${n}@example.com`, emailVerified: true, displayName: `User ${n}` };
  };
  const walletsOf = (userId: string) =>
    db.select().from(schema.platformWallets).where(eq(schema.platformWallets.userId, userId));

  beforeAll(async () => {
    vi.stubEnv('DATABASE_URL', 'postgresql://pglite@localhost/coreflow_test');
    vi.stubEnv('APP_BASE_URL', ORIGIN);
    vi.stubEnv('SESSION_SECRET', randomBytes(32).toString('hex'));
    vi.stubEnv('WALLET_ENCRYPTION_KEY', randomBytes(32).toString('hex'));
    vi.stubEnv('STELLAR_NETWORK', 'testnet');
    // Production shape: no sponsor secret, the treasury is auto-funded from Postgres.
    vi.stubEnv('STELLAR_SPONSOR_SECRET', '');
    pglite = new PGlite();
    setTestDbOverride(drizzlePglite(pglite, { schema }) as unknown as PlatformDb);
    db = await ensurePlatformSchema(process.env.DATABASE_URL!);
  });

  beforeEach(() => {
    google.tokenError = null;
    config = getPlatformConfig();
    vi.spyOn(console, 'info').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    setTestDbOverride(null);
    await closeDb();
    await pglite.close();
  });

  it('retries a failed signup transaction at the next sign-in when the sponsor is auto-funded', async () => {
    const who = identity();
    const { transport } = transportOf(async (commitment, attempt) => {
      if (attempt === 1) throw new Error('Horizon unavailable');
      return confirmed(commitment);
    });
    const first = await onboardOrLoginGoogleUser(who, config, transport);
    expect(first.primaryWallet.provisioningStatus).toBe('FAILED_RETRYABLE');

    const second = await onboardOrLoginGoogleUser(who, config, transport);
    expect(second.primaryWallet.provisioningStatus).toBe('CONFIRMED');
    expect(second.primaryWallet.publicKey).toBe(first.primaryWallet.publicKey);
  });

  it('keeps counting sponsored signups whose accounts were deleted against the daily ceiling', async () => {
    const { transport, calls } = transportOf(async (commitment) => confirmed(commitment));
    await db.delete(schema.platformSponsoredSignups);
    const capped = { ...config, maxDailySponsoredSignups: 1 };

    const first = await onboardOrLoginGoogleUser(identity(), capped, transport);
    expect(first.primaryWallet.provisioningStatus).toBe('CONFIRMED');
    await db.delete(schema.platformUsers).where(eq(schema.platformUsers.id, first.user.id));

    const second = await onboardOrLoginGoogleUser(identity(), capped, transport);
    expect(second.primaryWallet.provisioningStatus).toBe('FAILED_RETRYABLE');
    expect(second.primaryWallet.provisioningError).toMatch(/ceiling \(1\)/);
    expect(calls.submitted).toBe(1);

    // The record that outlives the account must not identify its owner.
    const [row] = await db.select().from(schema.platformSponsoredSignups);
    expect(Object.keys(row!).sort()).toEqual(['createdAt', 'id', 'network']);
  });

  it('still opens wallets created under the derived key after WALLET_ENCRYPTION_KEY is set', () => {
    const base = { DATABASE_URL: 'postgresql://x@localhost/y', AUTH_SECRET: 'seed-material' };
    const before = getPlatformConfig(base as unknown as NodeJS.ProcessEnv);
    const after = getPlatformConfig({
      ...base,
      WALLET_ENCRYPTION_KEY: randomBytes(32).toString('hex'),
    } as unknown as NodeJS.ProcessEnv);
    expect(after.walletEncryptionKey).not.toBe(before.walletEncryptionKey);

    const seed = randomBytes(32);
    const blob = encryptSeedEnvelope(new Uint8Array(seed), 'usr:G', before.walletEncryptionKey);
    expect(Buffer.from(openWalletSeed(blob, 'usr:G', after))).toEqual(seed);
    expect(() => openWalletSeed(blob, 'other:G', after)).toThrow();

    const mainnet = getPlatformConfig({
      ...base,
      STELLAR_NETWORK: 'mainnet',
      WALLET_ENCRYPTION_KEY: randomBytes(32).toString('hex'),
    } as unknown as NodeJS.ProcessEnv);
    expect(mainnet.walletFallbackKey).toBe('');
  });

  it('adopts a transaction that landed although its response was lost, without submitting again', async () => {
    const landed = new Map<string, SponsorProvisionResult>();
    const { transport, calls } = transportOf(
      async (commitment) => {
        landed.set(commitment, confirmed(commitment));
        throw new Error('Timeout of 60000ms exceeded');
      },
      async (input) => landed.get(input.commitmentHashHex) ?? null,
    );
    const who = identity();
    await onboardOrLoginGoogleUser(who, config, transport);
    const { primaryWallet } = await onboardOrLoginGoogleUser(who, config, transport);

    expect(primaryWallet.provisioningStatus).toBe('CONFIRMED');
    expect(primaryWallet.signupTxHash).toBe(sha256Hex(primaryWallet.commitmentHash!));
    expect(calls.submitted).toBe(1);
  });

  it('submits once for parallel provisioning and never downgrades a confirmed wallet', async () => {
    const failing = transportOf(async () => {
      throw new Error('Horizon unavailable');
    });
    const { user, primaryWallet } = await onboardOrLoginGoogleUser(identity(), config, failing.transport);

    const { transport, calls } = transportOf(async (commitment, attempt) => {
      await new Promise((r) => setTimeout(r, 20 * attempt));
      if (attempt > 1) throw new Error('op_already_exists');
      return confirmed(commitment);
    });
    await Promise.all([
      provisionSponsoredAccountForWallet(primaryWallet, config, transport),
      provisionSponsoredAccountForWallet(primaryWallet, config, transport),
    ]);

    expect(calls.submitted).toBe(1);
    expect((await walletsOf(user.id))[0]?.provisioningStatus).toBe('CONFIRMED');
  });

  it.each(['google', 'varial'] as const)('repairs a %s account whose wallet row was never written', async (kind) => {
    const { transport } = transportOf(async (commitment) => confirmed(commitment));
    const who = identity();
    const address = Keypair.random().publicKey();
    const signIn = () =>
      kind === 'google'
        ? onboardOrLoginGoogleUser(who, config, transport)
        : onboardOrLoginVarialUser(address, config, transport);

    const { user } = await signIn();
    await db.delete(schema.platformWallets).where(eq(schema.platformWallets.userId, user.id));

    const again = await signIn();
    expect(again.user.id).toBe(user.id);
    expect(again.user.primaryStellarAddress).toBe(again.primaryWallet.publicKey);
    expect(again.primaryWallet.provisioningStatus).toBe('CONFIRMED');
    if (kind === 'varial') expect(again.primaryWallet.publicKey).toBe(address);
  });

  it.each(['google', 'varial'] as const)('creates one %s account for simultaneous first sign-ins', async (kind) => {
    const { transport, calls } = transportOf(async (commitment) => confirmed(commitment));
    const who = identity();
    const address = Keypair.random().publicKey();
    const signIn = () =>
      kind === 'google'
        ? onboardOrLoginGoogleUser(who, config, transport)
        : onboardOrLoginVarialUser(address, config, transport);

    const results = await Promise.all([signIn(), signIn(), signIn()]);
    expect(new Set(results.map((r) => r.user.id)).size).toBe(1);
    expect(await walletsOf(results[0]!.user.id)).toHaveLength(1);
    expect(calls.submitted).toBe(1);
  });

  describe('Google callback errors', () => {
    const post = () => {
      const { signedNonceCookie } = createGisNonceChallenge(config);
      return googleCallback.POST(
        new Request(`${ORIGIN}/api/auth/google/callback`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin', cookie: `cf_gis_nonce=${signedNonceCookie}` },
          body: JSON.stringify({ credential: 'x'.repeat(40) }),
        }),
      );
    };

    it('explains an email conflict without exposing SQL, parameters or personal data', async () => {
      const { transport } = transportOf(async (commitment) => confirmed(commitment));
      const who = identity();
      await onboardOrLoginGoogleUser(who, config, transport);
      google.identity = { ...who, googleSub: 'a-different-google-account' };

      const res = await post();
      const body = await res.text();
      expect(res.status).toBe(409);
      expect(JSON.parse(body).error.code).toBe('EMAIL_ALREADY_REGISTERED');
      expect(body).not.toMatch(/insert into|platform_users|params/i);
      expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(who.email);
    });

    it('reports a server fault as 500, not as a rejected Google token', async () => {
      google.identity = identity();
      vi.stubEnv('STELLAR_NETWORK', 'mainnet');
      vi.stubEnv('WALLET_ENCRYPTION_KEY', '');
      const res = await post();
      vi.stubEnv('STELLAR_NETWORK', 'testnet');
      vi.stubEnv('WALLET_ENCRYPTION_KEY', config.walletEncryptionKey);
      expect(res.status).toBe(500);
      expect(await res.text()).not.toContain('WALLET_ENCRYPTION_KEY');
    });

    it('still answers 401 for a token Google did not sign', async () => {
      google.tokenError = new Error('signature verification failed');
      const res = await post();
      expect(res.status).toBe(401);
      expect((await res.json()).error.code).toBe('GOOGLE_SIGNIN_FAILED');
    });
  });

  it('purges expired Varial challenges when issuing a new one', async () => {
    const address = Keypair.random().publicKey();
    await db.insert(schema.platformAuthChallenges).values({
      id: 'chg_expired',
      stellarAddress: address,
      nonce: 'n',
      message: 'm',
      expiresAt: new Date(Date.now() - 60_000),
    });
    const res = await varialRoute.POST(
      new Request(`${ORIGIN}/api/auth/varial`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' },
        body: JSON.stringify({ action: 'challenge', address }),
      }),
    );
    expect(res.status).toBe(200);
    const left = await db.select().from(schema.platformAuthChallenges);
    expect(left.map((c) => c.id)).not.toContain('chg_expired');
    expect(left).toHaveLength(1);
  });

  it('does not claim a linked contract has a post-quantum signer nobody checked', async () => {
    const { transport } = transportOf(async (commitment) => confirmed(commitment));
    const { user } = await onboardOrLoginGoogleUser(identity(), config, transport);
    const { cookieHeader } = await createUserSession(user.id, new Request(ORIGIN), config);
    const contract = 'CBZZ4ATLYUNXXGQHIBYRJK7ZONFWXI5RDOYMXQGDPAHR6HGHFKKL7H6K';
    const res = await accountRoute.PATCH(
      new Request(`${ORIGIN}/api/account`, {
        method: 'PATCH',
        headers: {
          cookie: cookieHeader.split(';')[0]!,
          'content-type': 'application/json',
          'sec-fetch-site': 'same-origin',
        },
        body: JSON.stringify({ linkExternalAddress: contract }),
      }),
    );
    const { wallets } = (await res.json()) as { wallets: Array<Record<string, unknown>> };
    expect(wallets.find((w) => w.publicKey === contract)).toMatchObject({
      accountType: 'SOROBAN_SMART_C',
      pqLifecycleState: 'CLASSIC_ONLY',
    });
  });

  it('recognises only a sponsor-sourced transaction carrying the exact commitment', () => {
    const commitment = sha256Hex('commitment');
    const memo = Buffer.from(commitment, 'hex').toString('base64');
    const tx = { hash: 'aa', ledger_attr: 5, source_account: sponsorPub, memo_type: 'hash', memo };
    const find = (over: object) => findRegistrationInHistory([{ ...tx, ...over }], commitment, sponsorPub);
    expect(find({})?.hash).toBe('aa');
    expect(find({ source_account: Keypair.random().publicKey() })).toBeUndefined();
    expect(find({ memo: Buffer.alloc(32).toString('base64') })).toBeUndefined();
    expect(find({ memo_type: 'text' })).toBeUndefined();
  });
});
