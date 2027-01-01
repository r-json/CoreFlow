import { getPlatformConfig } from '../_lib/config.js';
import { moveKeysToCurrent } from '../_lib/crypto/rewrap.js';
import { closeDb } from '../_lib/db/client.js';

/**
 * Moves every stored key to the current WALLET_ENCRYPTION_KEY. Prints counts, never keys.
 *   npm run keys:check   only counts
 *   npm run keys:move    moves them
 */
async function main() {
  const checkOnly = !process.argv.includes('--move');
  const config = getPlatformConfig();
  if (!config.databaseUrl || !config.walletEncryptionKey) {
    throw new Error('DATABASE_URL and a wallet key are required.');
  }
  if (config.walletKeySource !== 'dedicated') {
    console.log('WALLET_ENCRYPTION_KEY is not set here, so the "current" key is the one derived from another secret.');
    if (!checkOnly) throw new Error('Set a dedicated WALLET_ENCRYPTION_KEY before moving keys.');
  }
  const total = { alreadyCurrent: 0, toMove: 0, moved: 0, failed: 0 };
  let after: string | null = '';
  while (after !== null) {
    const batch = await moveKeysToCurrent(config, { after, checkOnly });
    for (const k of Object.keys(total) as Array<keyof typeof total>) total[k] += batch[k];
    after = batch.next;
  }
  console.table(total);
  if (total.failed > 0) console.log('Keep every earlier key: some records could not be moved.');
  else if (!checkOnly || total.toMove === 0) console.log('Everything opens with the current key alone.');
  await closeDb();
  if (total.failed > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : 'Failed.');
  process.exit(1);
});
