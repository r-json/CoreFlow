import { closeDb, ensurePlatformSchema } from '../_lib/db/client.js';
import { getPlatformConfig } from '../_lib/config.js';

async function main() {
  const config = getPlatformConfig();
  if (!config.databaseUrl) {
    console.error('DATABASE_URL is required to run platform_ migrations.');
    process.exit(1);
  }
  await ensurePlatformSchema(config.databaseUrl);
  console.log('CoreFlow platform_* tables verified and up to date.');
  await closeDb();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
