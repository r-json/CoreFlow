import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Keypair, Networks, TransactionBuilder, type Transaction } from '@stellar/stellar-sdk';
import { eq, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { onboardOrLoginGoogleUser, onboardOrLoginVarialUser } from '../_lib/auth/onboarding.js';
import { assertNetworkSponsorAllowed, getPlatformConfig } from '../_lib/config.js';
import { ensurePlatformSchema, type PlatformDb } from '../_lib/db/client.js';
import { platformLocks, platformSponsoredSignups, platformUsers, platformWallets } from '../_lib/db/schema.js';
import type { SponsorProvisionResult, SponsorTransport } from '../_lib/stellar/sponsor.js';
import * as health from '../health.js';
import { ORIGIN, startPlatform } from './_harness.js';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

const sponsor = Keypair.random();
const XLM = 10_000_000n;

/** Enough of Horizon to sign people up, with a ledger the test controls. */
class FakeHorizon {
  sequence = 100n;
  balance = 1000n * XLM;
  numSponsoring = 0;
  /** When the newest ledger closed, as Horizon reports it. */
  closedAt = new Date();
  ledger = new Map<string, boolean>();
  /** How many lookups of a transaction come from a server that is still a ledger behind. */
  staleLookups = 0;
  received: string[] = [];
  /** What happens to the next submissions. Once empty, they succeed. */
  next: Array<'lost-but-landed' | 'lost' | 'landed-but-failed' | 'bad-seq'> = [];
  onSubmit: (xdr: string) => Promise<void> = async () => {};
  private server!: Server;
  url = '';

  async start() {
    this.server = createServer((req, res) => {
      let raw = '';
      req.on('data', (c) => (raw += c));
      req.on('end', () => void this.answer(req.method!, req.url!, raw).then(([status, body]) => {
        res.writeHead(status, { 'content-type': 'application/json' });
        res.end(JSON.stringify(body));
      }));
    });
    await new Promise<void>((ok) => this.server.listen(0, '127.0.0.1', ok));
    this.url = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
  }
  stop = () => new Promise((ok) => this.server.close(ok));

  land(tx: Transaction, successful: boolean) {
    this.sequence = BigInt(tx.sequence);
    this.ledger.set(tx.hash().toString('hex'), successful);
  }

  private async answer(method: string, url: string, raw: string): Promise<[number, unknown]> {
    const path = url.split('?')[0]!;
    if (method === 'POST') {
      const xdr = new URLSearchParams(raw).get('tx')!;
      this.received.push(xdr);
      await this.onSubmit(xdr);
      const tx = TransactionBuilder.fromXDR(xdr, Networks.TESTNET) as Transaction;
      const outcome = this.next.shift();
      const failed = (code: string): [number, unknown] => [
        400,
        { status: 400, title: 'Transaction Failed', extras: { result_codes: { transaction: code } } },
      ];
      if (outcome === 'bad-seq') return failed('tx_bad_seq');
      if (outcome === 'lost') return [504, { status: 504, title: 'Timeout' }];
      if (outcome === 'landed-but-failed') {
        this.land(tx, false);
        return [504, { status: 504, title: 'Timeout' }];
      }
      if (BigInt(tx.sequence) !== this.sequence + 1n) return failed('tx_bad_seq');
      this.land(tx, true);
      if (outcome === 'lost-but-landed') return [504, { status: 504, title: 'Timeout' }];
      return [200, { hash: tx.hash().toString('hex'), ledger: 4242, successful: true }];
    }
    if (path.startsWith('/ledgers')) {
      const record = {
        sequence: 4242,
        closed_at: this.closedAt.toISOString(),
        base_fee_in_stroops: 100,
        base_reserve_in_stroops: 5_000_000,
      };
      return [200, { _embedded: { records: [record] }, _links: {} }];
    }
    if (path === `/accounts/${sponsor.publicKey()}`) {
      const [whole, part] = [this.balance / XLM, this.balance % XLM];
      return [
        200,
        {
          id: sponsor.publicKey(),
          account_id: sponsor.publicKey(),
          sequence: String(this.sequence),
          subentry_count: 0,
          num_sponsoring: this.numSponsoring,
          num_sponsored: 0,
          balances: [
            { asset_type: 'native', balance: `${whole}.${String(part).padStart(7, '0')}`, selling_liabilities: '0.0000000' },
          ],
        },
      ];
    }
    const hash = /^\/transactions\/([0-9a-f]{64})$/.exec(path)?.[1];
    if (hash && this.staleLookups > 0) this.staleLookups -= 1;
    else if (hash && this.ledger.has(hash)) {
      return [200, { hash, ledger: 4242, ledger_attr: 4242, successful: this.ledger.get(hash) }];
    }
    return [404, { status: 404, title: 'Resource Missing' }];
  }
}

describe('Sponsor treasury', () => {
  let db: PlatformDb;
  let stop: () => Promise<void>;
  const horizon = new FakeHorizon();
  let n = 0;

  const google = (who = `t${++n}@example.com`, transport?: SponsorTransport) =>
    onboardOrLoginGoogleUser(
      { googleSub: `sub:${who}`, email: who, emailVerified: true, displayName: 'T' },
      getPlatformConfig(),
      transport,
    );
  const varial = (transport?: SponsorTransport) =>
    onboardOrLoginVarialUser(Keypair.random().publicKey(), getPlatformConfig(), transport);
  const places = () => db.select().from(platformSponsoredSignups);
  const hashOf = (xdr: string) => TransactionBuilder.fromXDR(xdr, Networks.TESTNET).hash().toString('hex');

  /** A transport without a network, for the limits. */
  const counting = (submit?: (i: number) => Promise<void>) => {
    const seen = { submitted: 0, now: 0, most: 0 };
    const run = async (input: { commitmentHashHex: string }): Promise<SponsorProvisionResult> => {
      seen.submitted += 1;
      seen.now += 1;
      seen.most = Math.max(seen.most, seen.now);
      try {
        await new Promise((r) => setTimeout(r, 15));
        await submit?.(seen.submitted);
        return {
          txHash: input.commitmentHashHex,
          ledger: 1,
          explorerUrl: 'https://stellar.expert',
          sponsorPublicKey: sponsor.publicKey(),
          network: 'testnet',
          registrationMode: 'CAP33_SPONSORED_CREATE',
        };
      } finally {
        seen.now -= 1;
      }
    };
    return { seen, transport: { submitSponsoredCreateAccount: run, submitWalletRegistrationTx: run } as SponsorTransport };
  };

  beforeAll(async () => {
    await horizon.start();
    ({ db, stop } = await startPlatform());
  });
  beforeEach(async () => {
    vi.stubEnv('STELLAR_HORIZON_URL', horizon.url);
    vi.stubEnv('STELLAR_SPONSOR_SECRET', sponsor.secret());
    vi.stubEnv('MAX_DAILY_SPONSORED_SIGNUPS', '200');
    vi.stubEnv('SPONSOR_BALANCE_FLOOR_XLM', '');
    vi.spyOn(console, 'info').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    horizon.balance = 1000n * XLM;
    horizon.numSponsoring = 0;
    horizon.closedAt = new Date();
    horizon.next = [];
    horizon.received = [];
    horizon.staleLookups = 0;
    horizon.onSubmit = async () => {};
    await db.delete(platformUsers);
    await db.delete(platformSponsoredSignups);
  });
  afterEach(() => vi.restoreAllMocks());
  afterAll(async () => {
    await stop();
    await horizon.stop();
  });

  describe('daily limit', () => {
    it('holds when many people sign up at the same moment', async () => {
      vi.stubEnv('MAX_DAILY_SPONSORED_SIGNUPS', '3');
      const { seen, transport } = counting();
      const all = await Promise.all(Array.from({ length: 8 }, () => google(undefined, transport)));
      expect(all.filter((r) => r.primaryWallet.provisioningStatus === 'CONFIRMED')).toHaveLength(3);
      expect(seen.submitted).toBe(3);
      expect(await places()).toHaveLength(3);
    });

    it('lets throwaway wallets use half of it at most, so Google sign-ups still work', async () => {
      vi.stubEnv('MAX_DAILY_SPONSORED_SIGNUPS', '4');
      const { transport } = counting();
      const wallets = [];
      for (let i = 0; i < 3; i++) wallets.push((await varial(transport)).primaryWallet.provisioningStatus);
      expect(wallets).toEqual(['CONFIRMED', 'CONFIRMED', 'FAILED_RETRYABLE']);
      expect((await google(undefined, transport)).primaryWallet.provisioningStatus).toBe('CONFIRMED');
    });

    it('gives the place back when a sign-up transaction certainly failed', async () => {
      const { transport } = counting(async () => {
        throw new Error('op_low_reserve');
      });
      expect((await google(undefined, transport)).primaryWallet.provisioningStatus).toBe('FAILED_RETRYABLE');
      expect(await places()).toHaveLength(0);
    });

    it('keeps nothing in the count that points to a person', async () => {
      const { user } = await google(undefined, counting().transport);
      await db.delete(platformUsers).where(eq(platformUsers.id, user.id));
      const [row] = await places();
      expect(Object.keys(row!).sort()).toEqual(['createdAt', 'id', 'lane', 'network']);
    });
  });

  describe('one transaction at a time', () => {
    it('never sends two at once', async () => {
      const { seen, transport } = counting();
      await Promise.all(Array.from({ length: 5 }, () => google(undefined, transport)));
      expect(seen.submitted).toBe(5);
      expect(seen.most).toBe(1);
      expect(await db.select().from(platformLocks)).toHaveLength(0);
    });

    it('takes over from a server that stopped while holding the lock', async () => {
      await db.insert(platformLocks).values({ name: 'sponsor:testnet', holder: 'gone', expiresAt: new Date(Date.now() - 1) });
      expect((await google(undefined, counting().transport)).primaryWallet.provisioningStatus).toBe('CONFIRMED');
    });
  });

  describe('what reaches the ledger', () => {
    it('is a salted hash, never a name or an email', async () => {
      const email = `private-person${++n}@example.com`;
      const { primaryWallet } = await google(email);
      const tx = TransactionBuilder.fromXDR(horizon.received[0]!, Networks.TESTNET) as Transaction;
      expect(tx.memo.type).toBe('hash');
      expect(Buffer.from(tx.memo.value as Buffer).toString('hex')).toBe(primaryWallet.commitmentHash);
      expect(Buffer.from(horizon.received[0]!, 'base64').toString('latin1')).not.toMatch(/private-person|example\.com/);
    });
  });

  describe('after Stellar resets Testnet', () => {
    it('gives people their address back with the command in the runbook', async () => {
      const email = `reset${++n}@example.com`;
      const before = (await google(email)).primaryWallet;
      const external = (await google()).primaryWallet;
      await db.update(platformWallets).set({ provisioningStatus: 'EXTERNAL' }).where(eq(platformWallets.id, external.id));

      const runbook = readFileSync(new URL('../../docs/onboarding/ADMIN_RUNBOOK.md', import.meta.url), 'utf8');
      const command = /```sql\n([\s\S]+?)```/.exec(runbook)![1]!;
      await db.execute(sql.raw(command));
      horizon.ledger.clear();

      const after = (await google(email)).primaryWallet;
      expect(after.provisioningStatus).toBe('CONFIRMED');
      expect(after.publicKey).toBe(before.publicKey);
      expect(after.signupTxHash).not.toBe(before.signupTxHash);
      const [untouched] = await db.select().from(platformWallets).where(eq(platformWallets.id, external.id));
      expect(untouched!.provisioningStatus).toBe('EXTERNAL');
    });
  });

  describe('lost replies', () => {
    const who = () => `lost${++n}@example.com`;
    const wallet = async (id: string) => (await db.select().from(platformWallets).where(eq(platformWallets.id, id)))[0]!;

    it('saves the signed transaction before sending it, and clears it once confirmed', async () => {
      let savedAtSend: string | null | undefined;
      horizon.onSubmit = async () => {
        savedAtSend = (await db.select().from(platformWallets))[0]?.signupEnvelopeXdr;
      };
      const { primaryWallet } = await google();
      expect(primaryWallet.provisioningStatus).toBe('CONFIRMED');
      expect(savedAtSend).toBe(horizon.received[0]);
      expect((await wallet(primaryWallet.id)).signupEnvelopeXdr).toBeNull();
    });

    it('finds a transaction that landed although the reply was lost', async () => {
      horizon.next = ['lost-but-landed'];
      const { primaryWallet } = await google();
      expect(primaryWallet.provisioningStatus).toBe('CONFIRMED');
      expect(primaryWallet.signupTxHash).toBe(hashOf(horizon.received[0]!));
      expect(horizon.received).toHaveLength(1);
      expect(await places()).toHaveLength(1);
    });

    it('is not fooled by a Horizon server that is a ledger behind', async () => {
      horizon.next = ['lost-but-landed'];
      horizon.staleLookups = 1;
      const { primaryWallet } = await google();
      expect(primaryWallet.provisioningStatus).toBe('CONFIRMED');
      expect(horizon.received).toHaveLength(1);
    });

    it('does not call a transaction expired in the first seconds after its time', async () => {
      const email = who();
      horizon.next = ['lost', 'lost'];
      await google(email);
      const later = Date.now() + 65_000;
      horizon.closedAt = new Date(later);
      vi.spyOn(Date, 'now').mockReturnValue(later);
      await google(email);
      expect(horizon.received[1]).toBe(horizon.received[0]);
    });

    it('sends the exact same transaction again while the first could still land', async () => {
      const email = who();
      horizon.next = ['lost'];
      const first = await google(email);
      expect(first.primaryWallet.provisioningStatus).toBe('FAILED_RETRYABLE');
      expect(first.primaryWallet.provisioningError).toMatch(/not confirmed/i);
      expect(await places()).toHaveLength(1);

      const second = await google(email);
      expect(second.primaryWallet.provisioningStatus).toBe('CONFIRMED');
      expect(horizon.received[1]).toBe(horizon.received[0]);
      expect(await places()).toHaveLength(1);
    });

    it('trusts the ledger’s time, not ours, before giving up on a transaction', async () => {
      const email = who();
      horizon.next = ['lost', 'lost'];
      await google(email);
      // Our clock says it expired, but the newest ledger Horizon knows is older than that.
      vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 10 * 60_000);
      await google(email);
      expect(horizon.received[1]).toBe(horizon.received[0]);
    });

    it.each([
      [
        'expired without landing',
        'lost',
        () => {
          const later = Date.now() + 5 * 60_000;
          horizon.closedAt = new Date(later);
          vi.spyOn(Date, 'now').mockReturnValue(later);
        },
      ],
      ['lost its place to another transaction', 'lost', () => (horizon.sequence += 5n)],
    ] as const)('builds a new one when the first %s', async (_, outcome, then) => {
      const email = who();
      horizon.next = [outcome];
      await google(email);
      then();
      const { primaryWallet } = await google(email);
      expect(primaryWallet.provisioningStatus).toBe('CONFIRMED');
      expect(horizon.received[1]).not.toBe(horizon.received[0]);
      expect(await places()).toHaveLength(1);
    });

    it.each(['landed-but-failed', 'bad-seq'] as const)('tries again within the same request after %s', async (outcome) => {
      horizon.next = [outcome];
      if (outcome === 'bad-seq') horizon.onSubmit = async () => void (horizon.received.length === 1 && (horizon.sequence += 3n));
      const { primaryWallet } = await google();
      expect(primaryWallet.provisioningStatus).toBe('CONFIRMED');
      expect(horizon.received).toHaveLength(2);
      expect(await places()).toHaveLength(1);
    });
  });

  describe('balance floor', () => {
    const status = async () =>
      ((await (await health.GET(new Request(`${ORIGIN}/api/health?check=sponsor`))).json()) as { sponsorStatus: string })
        .sponsorStatus;

    it.each([
      // 1 XLM is the treasury's own reserve, and each account it sponsors locks another 1 XLM.
      ['ok', 60n, 0, 'CONFIRMED'],
      ['low', 50n, 0, 'CONFIRMED'],
      ['paused', 26n, 0, 'FAILED_RETRYABLE'],
      ['paused', 60n, 80, 'FAILED_RETRYABLE'],
    ] as const)('is %s with %s XLM and %s reserves sponsored', async (state, balance, sponsoring, expected) => {
      vi.stubEnv('SPONSOR_BALANCE_FLOOR_XLM', '25');
      horizon.balance = balance * XLM;
      horizon.numSponsoring = sponsoring;
      const { user, primaryWallet } = await google();
      expect(user.id).toBeTruthy();
      expect(primaryWallet.provisioningStatus).toBe(expected);
      expect(horizon.received).toHaveLength(expected === 'CONFIRMED' ? 1 : 0);
      expect(await places()).toHaveLength(expected === 'CONFIRMED' ? 1 : 0);
      expect(await status()).toBe(state);
    });
  });

  it('refuses Mainnet until every key is set on purpose', () => {
    const full = {
      STELLAR_NETWORK: 'mainnet',
      COREFLOW_ALLOW_MAINNET: '1',
      SESSION_SECRET: 'a'.repeat(64),
      WALLET_ENCRYPTION_KEY: 'b'.repeat(64),
      STELLAR_SPONSOR_SECRET: sponsor.secret(),
      // Enough to derive keys on Testnet, which must not count here.
      AUTH_SECRET: 'something',
      DATABASE_URL: 'postgresql://x@localhost/y',
    };
    expect(() => assertNetworkSponsorAllowed(getPlatformConfig(full))).not.toThrow();
    for (const name of ['COREFLOW_ALLOW_MAINNET', 'SESSION_SECRET', 'WALLET_ENCRYPTION_KEY', 'STELLAR_SPONSOR_SECRET']) {
      expect(() => assertNetworkSponsorAllowed(getPlatformConfig({ ...full, [name]: '' })), name).toThrow(name);
    }
  });

  it('creates no account on a locked Mainnet', async () => {
    vi.stubEnv('STELLAR_NETWORK', 'mainnet');
    await expect(google(undefined, counting().transport)).rejects.toThrow(/COREFLOW_ALLOW_MAINNET/);
    vi.stubEnv('STELLAR_NETWORK', 'testnet');
    await ensurePlatformSchema(process.env.DATABASE_URL!);
    expect(await db.select().from(platformUsers)).toHaveLength(0);
  });
});
