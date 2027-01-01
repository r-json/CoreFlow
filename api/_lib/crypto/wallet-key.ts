import type { PlatformConfig } from '../config.js';
import { decryptSeedEnvelope, type EncryptedSeedBlob } from './envelope.js';

type WalletKeys = Pick<PlatformConfig, 'walletEncryptionKey' | 'walletPreviousKeys' | 'walletFallbackKey'>;

/**
 * Opens a stored seed with the current key, then with earlier keys that are still listed, then with
 * the derived Testnet key it may have been created under. Without the second step, setting WALLET_ENCRYPTION_KEY on a deployment that ran
 * without it would lock every existing wallet. New seeds are always written with the current key.
 */
export function openWalletSeed(blob: EncryptedSeedBlob, aadContext: string, keys: WalletKeys): Uint8Array {
  const older = [...keys.walletPreviousKeys, keys.walletFallbackKey].filter(Boolean);
  try {
    return decryptSeedEnvelope(blob, aadContext, keys.walletEncryptionKey);
  } catch (err) {
    for (const key of older) {
      try {
        return decryptSeedEnvelope(blob, aadContext, key);
      } catch {
        // Not this one.
      }
    }
    throw err;
  }
}
