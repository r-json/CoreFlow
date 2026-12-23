import { getPlatformConfig } from './_lib/config.js';
import { jsonResponse, logApiError } from './_lib/http.js';

export async function GET(): Promise<Response> {
  try {
    const config = getPlatformConfig();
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
