import { and, asc, eq, gt, isNotNull, sql } from 'drizzle-orm';
import type { PlatformConfig } from '../config.js';
import { ensurePlatformSchema } from '../db/client.js';
import { platformSystemConfig, platformWallets } from '../db/schema.js';
import { logApiError } from '../http.js';
import {
  keypairFromRawSeed,
  TESTNET_SPONSOR_AAD,
  TESTNET_SPONSOR_CONFIG_KEY,
  type StoredSponsorRecord,
} from '../stellar/sponsor.js';
import { decryptSeedEnvelope, encryptSeedEnvelope, type EncryptedSeedBlob } from './envelope.js';
import { openWalletSeed } from './wallet-key.js';

export interface KeyMoveResult {
  alreadyCurrent: number;
  /** Counted only with `checkOnly`. */
  toMove: number;
  moved: number;
  /** No listed key opens these, or they do not match their wallet. They are left as they are. */
  failed: number;
  /** Pass as `after` to continue. Null when everything has been looked at. */
  next: string | null;
}

/**
 * Re-encrypts stored keys under the current wallet key, a few wallets at a time and the treasury
 * with the first batch. Safe to stop, repeat or run twice at once: each new copy is opened and
 * compared with the wallet's address before it replaces the old one, and only if the old one is
 * still there.
 */
export async function moveKeysToCurrent(
  config: PlatformConfig,
  { limit = 50, after = '', checkOnly = false }: { limit?: number; after?: string; checkOnly?: boolean },
): Promise<KeyMoveResult> {
  const db = await ensurePlatformSchema(config.databaseUrl);
  const result: KeyMoveResult = { alreadyCurrent: 0, toMove: 0, moved: 0, failed: 0, next: null };

  const move = async (
    label: string,
    blob: EncryptedSeedBlob,
    aad: string,
    publicKey: string,
    save: (next: EncryptedSeedBlob) => Promise<unknown[]>,
  ) => {
    const matches = (seed: Uint8Array) => keypairFromRawSeed(seed).publicKey() === publicKey;
    try {
      const seed = decryptSeedEnvelope(blob, aad, config.walletEncryptionKey);
      const ok = matches(seed);
      seed.fill(0);
      if (ok) result.alreadyCurrent += 1;
      else result.failed += 1;
      return;
    } catch {
      // Under an earlier key, or unreadable.
    }
    try {
      const seed = openWalletSeed(blob, aad, config);
      try {
        if (!matches(seed)) throw new Error('The stored key does not match its address.');
        if (checkOnly) {
          result.toMove += 1;
          return;
        }
        const next = encryptSeedEnvelope(seed, aad, config.walletEncryptionKey, config.walletEncryptionKeyVersion);
        const check = decryptSeedEnvelope(next, aad, config.walletEncryptionKey);
        const same = matches(check);
        check.fill(0);
        if (!same) throw new Error('The new copy does not match.');
        if ((await save(next)).length === 0) throw new Error('The record changed meanwhile. Run this again.');
        result.moved += 1;
      } finally {
        seed.fill(0);
      }
    } catch (err) {
      result.failed += 1;
      logApiError('wallet_key_move_failed', err, { record: label });
    }
  };

  if (!after) {
    const [row] = await db.select().from(platformSystemConfig).where(eq(platformSystemConfig.key, TESTNET_SPONSOR_CONFIG_KEY));
    const stored = row?.valueJson as unknown as StoredSponsorRecord | undefined;
    if (stored?.encryptedSeedBlob) {
      await move('treasury', stored.encryptedSeedBlob, TESTNET_SPONSOR_AAD, stored.publicKey, (next) =>
        db
          .update(platformSystemConfig)
          .set({ valueJson: { ...stored, encryptedSeedBlob: next }, updatedAt: new Date() })
          .where(
            and(
              eq(platformSystemConfig.key, TESTNET_SPONSOR_CONFIG_KEY),
              sql`${platformSystemConfig.valueJson} = ${JSON.stringify(stored)}::jsonb`,
            ),
          )
          .returning(),
      );
    }
  }

  const wallets = await db
    .select()
    .from(platformWallets)
    .where(and(isNotNull(platformWallets.encryptedSeedBlob), gt(platformWallets.id, after)))
    .orderBy(asc(platformWallets.id))
    .limit(limit);
  for (const wallet of wallets) {
    const blob = wallet.encryptedSeedBlob!;
    await move(wallet.id, blob, `${wallet.userId}:${wallet.publicKey}`, wallet.publicKey, (next) =>
      db
        .update(platformWallets)
        .set({ encryptedSeedBlob: next, keyVersion: config.walletEncryptionKeyVersion })
        .where(
          and(
            eq(platformWallets.id, wallet.id),
            sql`${platformWallets.encryptedSeedBlob} = ${JSON.stringify(blob)}::jsonb`,
          ),
        )
        .returning(),
    );
  }
  if (wallets.length === limit) result.next = wallets.at(-1)!.id;
  return result;
}
