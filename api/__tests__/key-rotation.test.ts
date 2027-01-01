import { randomBytes } from 'node:crypto';
import { Keypair } from '@stellar/stellar-sdk';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { getPlatformConfig, type PlatformConfig } from '../_lib/config.js';
import { encryptSeedEnvelope } from '../_lib/crypto/envelope.js';
import { moveKeysToCurrent } from '../_lib/crypto/rewrap.js';
import { openWalletSeed } from '../_lib/crypto/wallet-key.js';
import type { PlatformDb } from '../_lib/db/client.js';
import { platformSystemConfig, platformUsers, platformWallets } from '../_lib/db/schema.js';
import { resolveEffectiveSponsorSecret } from '../_lib/stellar/sponsor.js';
import { signUp, startPlatform } from './_harness.js';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

const key = () => randomBytes(32).toString('hex');

describe('Changing the wallet key', () => {
  let db: PlatformDb;
  let stop: () => Promise<void>;
  let oldKey: string;
  let newKey: string;

  const useNewKey = (previous = oldKey): PlatformConfig => {
    vi.stubEnv('WALLET_ENCRYPTION_KEY', newKey);
    vi.stubEnv('WALLET_ENCRYPTION_KEYS_PREVIOUS', previous);
    return getPlatformConfig();
  };
  const wallets = () => db.select().from(platformWallets).orderBy(platformWallets.id);
  const opens = (w: typeof platformWallets.$inferSelect, config: PlatformConfig) =>
    Keypair.fromRawEd25519Seed(
      Buffer.from(openWalletSeed(w.encryptedSeedBlob!, `${w.userId}:${w.publicKey}`, config)),
    ).publicKey() === w.publicKey;

  beforeAll(async () => {
    ({ db, stop } = await startPlatform());
  });
  beforeEach(async () => {
    vi.spyOn(console, 'info').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await db.delete(platformUsers);
    await db.delete(platformSystemConfig);
    [oldKey, newKey] = [key(), key()];
    vi.stubEnv('WALLET_ENCRYPTION_KEY', oldKey);
    vi.stubEnv('WALLET_ENCRYPTION_KEYS_PREVIOUS', '');
  });
  afterAll(() => stop());

  it('opens wallets made under an earlier key that is still listed', async () => {
    await signUp('a@example.com');
    const [wallet] = await wallets();
    expect(opens(wallet!, useNewKey(`${key()}, ${oldKey}`))).toBe(true);
    expect(() => opens(wallet!, useNewKey(''))).toThrow();
  });

  it('moves every wallet and the treasury to the current key, a few at a time', async () => {
    for (const email of ['a@example.com', 'b@example.com', 'c@example.com']) await signUp(email);
    vi.stubEnv('STELLAR_SPONSOR_SECRET', '');
    const treasury = { fundTestnetAccount: async () => {}, checkTestnetAccountExists: async () => true };
    const secret = await resolveEffectiveSponsorSecret(getPlatformConfig(), treasury);

    const config = useNewKey();
    const first = await moveKeysToCurrent(config, { limit: 2 });
    expect(first).toMatchObject({ moved: 3, alreadyCurrent: 0, failed: 0 });
    expect(first.next).toBeTruthy();
    const rest = await moveKeysToCurrent(config, { limit: 2, after: first.next! });
    expect(rest).toMatchObject({ moved: 1, failed: 0, next: null });

    // The old key is no longer needed by anything.
    const alone = useNewKey('');
    for (const wallet of await wallets()) expect(opens(wallet, alone)).toBe(true);
    expect(await resolveEffectiveSponsorSecret(alone, treasury)).toBe(secret);
    expect(await moveKeysToCurrent(alone, {})).toMatchObject({ moved: 0, alreadyCurrent: 4, failed: 0, next: null });
  });

  it('only counts when asked to check', async () => {
    await signUp('a@example.com');
    const before = await wallets();
    expect(await moveKeysToCurrent(useNewKey(), { checkOnly: true })).toMatchObject({ moved: 0, toMove: 1 });
    expect(await wallets()).toEqual(before);
  });

  it('reports a wallet no key opens, leaves it as it was, and carries on', async () => {
    const lost = await signUp('a@example.com');
    await signUp('b@example.com');
    const blob = encryptSeedEnvelope(new Uint8Array(32), `${lost.user.id}:x`, key());
    await db.update(platformWallets).set({ encryptedSeedBlob: blob }).where(eq(platformWallets.userId, lost.user.id));
    expect(await moveKeysToCurrent(useNewKey(), {})).toMatchObject({ moved: 1, failed: 1 });
    const [kept] = await db.select().from(platformWallets).where(eq(platformWallets.userId, lost.user.id));
    expect(kept!.encryptedSeedBlob).toEqual(blob);
  });

  it('moves each wallet once when run twice at the same moment', async () => {
    for (const email of ['a@example.com', 'b@example.com']) await signUp(email);
    const config = useNewKey();
    const runs = await Promise.all([moveKeysToCurrent(config, {}), moveKeysToCurrent(config, {})]);
    expect(runs[0]!.moved + runs[1]!.moved).toBe(2);
    for (const wallet of await wallets()) expect(opens(wallet, useNewKey(''))).toBe(true);
  });

  it('refuses to save a key that does not match its wallet', async () => {
    const { user, wallet } = await signUp('a@example.com');
    const blob = encryptSeedEnvelope(new Uint8Array(randomBytes(32)), `${user.id}:${wallet.publicKey}`, oldKey);
    await db.update(platformWallets).set({ encryptedSeedBlob: blob });
    expect(await moveKeysToCurrent(useNewKey(), {})).toMatchObject({ moved: 0, failed: 1 });
    expect((await wallets())[0]!.encryptedSeedBlob).toEqual(blob);
  });

  it('says whether the key was set on purpose or derived', () => {
    const base = { AUTH_SECRET: 'seed', DATABASE_URL: 'postgresql://x@localhost/y' };
    expect(getPlatformConfig(base).walletKeySource).toBe('derived');
    expect(getPlatformConfig({ ...base, WALLET_ENCRYPTION_KEY: newKey }).walletKeySource).toBe('dedicated');
    expect(getPlatformConfig({}).walletKeySource).toBe('none');
  });

  it('ignores an earlier key it cannot read, without printing it', () => {
    vi.stubEnv('WALLET_ENCRYPTION_KEYS_PREVIOUS', `nonsense,${oldKey}`);
    expect(getPlatformConfig().walletPreviousKeys).toEqual([oldKey]);
  });
});
