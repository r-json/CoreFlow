import { sql } from 'drizzle-orm';
import { requirePermission } from '../auth/permissions.js';
import type { PlatformConfig } from '../config.js';
import { ensurePlatformSchema } from '../db/client.js';
import { jsonResponse } from '../http.js';
import { dailySignupLimits } from '../auth/onboarding.js';
import { sponsorPublicKey } from '../stellar/sponsor.js';
import { isSponsorshipPaused } from '../stellar/sponsorship.js';
import { refreshTreasuryStatus } from '../stellar/treasury.js';

export async function overview(request: Request, config: PlatformConfig): Promise<Response> {
  const check = await requirePermission(request, 'overview:read', config);
  if (!check.ok) return check.response;

  const db = await ensurePlatformSchema(config.databaseUrl);
  const treasuryKey = await sponsorPublicKey(config);
  const [counted, paused, treasury] = await Promise.all([
    db.execute(sql`
      SELECT
        (SELECT count(*) FROM platform_users) AS total,
        (SELECT count(*) FROM platform_users WHERE status = 'SUSPENDED') AS suspended,
        (SELECT count(*) FROM platform_users WHERE role = 'ADMIN' AND status = 'ACTIVE') AS admins,
        (SELECT count(*) FROM platform_wallets WHERE is_primary AND provisioning_status = 'CONFIRMED') AS confirmed,
        (SELECT count(*) FROM platform_wallets
          WHERE is_primary AND provisioning_status IN ('PENDING', 'SUBMITTED', 'FAILED_RETRYABLE')) AS needs_attention,
        (SELECT count(*) FROM platform_sponsored_signups
          WHERE network = ${config.stellarNetwork} AND created_at >= NOW() - INTERVAL '24 hours') AS used,
        (SELECT count(*) FROM platform_sponsored_signups
          WHERE network = ${config.stellarNetwork} AND lane = 'varial' AND created_at >= NOW() - INTERVAL '24 hours') AS used_wallet`),
    isSponsorshipPaused(config),
    refreshTreasuryStatus(treasuryKey, config),
  ]);
  const n = (name: string) => Number((counted.rows[0] as Record<string, string | number>)[name]);

  return jsonResponse({
    ok: true,
    network: config.stellarNetwork,
    accounts: {
      total: n('total'),
      confirmed: n('confirmed'),
      needsAttention: n('needs_attention'),
      suspended: n('suspended'),
      admins: n('admins'),
    },
    sponsorship: {
      paused,
      last24h: {
        used: n('used'),
        max: dailySignupLimits(config).max,
        walletUsed: n('used_wallet'),
        walletMax: dailySignupLimits(config).walletMax,
      },
    },
    treasury: treasury && { ...treasury, publicKey: treasuryKey, floorXlm: config.sponsorFloorXlm },
    // Where each secret comes from, never the secret itself.
    setup: {
      walletKey: config.walletKeySource,
      sessionSecret: config.sessionSecretSource,
      sponsorKey: config.stellarSponsorSecret ? 'dedicated' : treasuryKey ? 'stored' : 'none',
      earlierWalletKeys: config.walletPreviousKeys.length,
    },
  });
}
