import { getPlatformConfig } from './_lib/config.js';
import { jsonResponse, logApiError } from './_lib/http.js';
import { isSponsorshipPaused } from './_lib/stellar/sponsorship.js';
import { readTreasuryStatus } from './_lib/stellar/treasury.js';

/**
 * `?check=sponsor` adds the treasury's state when it was last read, or `paused` if an admin paused
 * sign-ups, for an uptime monitor to watch. The reply is kept at Vercel's edge for 15 minutes, so a
 * busy monitor does not keep the database awake.
 */
export async function GET(request?: Request): Promise<Response> {
  try {
    const config = getPlatformConfig();
    if (request && new URL(request.url).searchParams.get('check') === 'sponsor') {
      const [status, paused] = config.databaseUrl
        ? await Promise.all([readTreasuryStatus(config), isSponsorshipPaused(config)])
        : [null, false];
      return jsonResponse(
        { ok: true, network: config.stellarNetwork, sponsorStatus: paused ? 'paused' : (status?.state ?? 'unknown'), checkedAt: status?.checkedAt ?? null },
        { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=900' } },
      );
    }
    return jsonResponse({
      ok: true,
      service: 'coreflow-platform-api',
      network: config.stellarNetwork,
      appBaseUrl: config.appBaseUrl,
      googleAuthConfigured: config.googleAuthMode !== 'disabled',
      googleAuthMode: config.googleAuthMode,
      googleClientId: config.googleClientId || null,
      varialAuthConfigured: Boolean(config.databaseUrl),
      devAuthMode: config.devAuthMode,
      sponsorConfigured: Boolean(config.stellarSponsorSecret || config.autoTestnetSponsorEnabled),
      databaseConfigured: Boolean(config.databaseUrl),
      postQuantumReady: {
        protocol: 30,
        cap: 'CAP-87',
        schemes: ['ML_DSA_65', 'ML_DSA_87'],
        stage1SmartAccountsLive: true,
        stage2ClassicAccountsPlanned: 'Q1 2027',
      },
    });
  } catch (err) {
    logApiError('health_check_error', err);
    return jsonResponse({ ok: false, error: 'Health check failed' }, { status: 500 });
  }
}
