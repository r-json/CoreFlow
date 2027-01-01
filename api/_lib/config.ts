import crypto from 'node:crypto';
import { Networks } from '@stellar/stellar-sdk';

export type StellarNetwork = 'testnet' | 'mainnet';
export type GoogleAuthMode = 'pkce' | 'gis' | 'disabled';

/**
 * Public Google OAuth 2.0 Web Client ID for https://coreflow.asia.
 * By OIDC / Google Identity Services specification, client_id is public and bound to
 * Authorized JavaScript Origins in Google Cloud Console; no client_secret is required
 * for server-verified RS256 Google ID Token authentication.
 */
export const DEFAULT_PUBLIC_GOOGLE_CLIENT_ID =
  '573775814914-gjgeov29itc7dm1773bov72tni5oouq7.apps.googleusercontent.com';

export interface RateLimit {
  max: number;
  seconds: number;
}

/** How often each thing may be done. RATE_LIMITS overrides single entries, e.g. `new_account=50/3600`. */
export const LIMITS = {
  // Per network. People behind one office, school or mobile carrier can share a network.
  challenge: { max: 10, seconds: 60 },
  sign_in: { max: 10, seconds: 60 },
  new_account: { max: 10, seconds: 3600 },
  // Per account.
  retry_sponsorship: { max: 3, seconds: 600 },
  export_key: { max: 3, seconds: 3600 },
  save_draft: { max: 60, seconds: 3600 },
  reveal_email: { max: 20, seconds: 3600 },
  admin_change: { max: 30, seconds: 600 },
  refused_sign_in_log: { max: 1, seconds: 3600 },
} as const satisfies Record<string, RateLimit>;

export type LimitName = keyof typeof LIMITS;

/** Entries that cannot be read are left out, so the built-in limit stays in force. */
function parseRateLimits(raw: string): Partial<Record<LimitName, RateLimit>> {
  const out: Partial<Record<LimitName, RateLimit>> = {};
  for (const entry of raw.split(',')) {
    const [, name = '', max, seconds] = /^\s*(\w+)=(\d{1,6})\/(\d{1,5})\s*$/.exec(entry) ?? [];
    const limit = { max: Number(max), seconds: Number(seconds) };
    if (Object.hasOwn(LIMITS, name) && limit.max > 0 && limit.seconds > 0 && limit.seconds <= 86_400) {
      out[name as LimitName] = limit;
    }
  }
  return out;
}

/** True only when the site itself is served from this computer. */
function isLoopbackUrl(url: string): boolean {
  try {
    return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname);
  } catch {
    return false;
  }
}

function deriveTestnetHex32(seedMaterial: string, info: string): string {
  const derived = crypto.hkdfSync(
    'sha256',
    Buffer.from(seedMaterial, 'utf8'),
    Buffer.from('coreflow:testnet:hkdf:v1', 'utf8'),
    Buffer.from(info, 'utf8'),
    32,
  );
  return Buffer.from(derived).toString('hex');
}

const DEFAULT_SPONSOR_FLOOR_XLM = 25;

/** Keys that cannot be read are left out. The key check then reports the wallets nothing opens. */
function parseKeys(raw: string): string[] {
  const entries = raw.split(',').map((k) => k.trim()).filter(Boolean);
  const keys = entries.filter((k) => /^[0-9a-fA-F]{64}$/.test(k));
  if (keys.length < entries.length) {
    console.error(`[CoreFlow] WALLET_ENCRYPTION_KEYS_PREVIOUS: ${entries.length - keys.length} unreadable entries ignored`);
  }
  return keys;
}

export interface PlatformConfig {
  databaseUrl: string;
  appBaseUrl: string;
  googleClientId: string;
  googleClientSecret: string;
  googleAuthMode: GoogleAuthMode;
  sessionSecret: string;
  sessionSecretSource: 'dedicated' | 'derived' | 'none';
  walletEncryptionKey: string;
  /** Derived Testnet key that older wallets may be encrypted under; empty when it is not needed. */
  walletFallbackKey: string;
  /** Earlier dedicated keys, kept until every wallet has moved to the current one. */
  walletPreviousKeys: string[];
  walletKeySource: 'dedicated' | 'derived' | 'none';
  walletEncryptionKeyVersion: string;
  stellarNetwork: StellarNetwork;
  allowMainnet: boolean;
  stellarSponsorSecret: string;
  autoTestnetSponsorEnabled: boolean;
  stellarHorizonUrl: string;
  stellarNetworkPassphrase: string;
  maxDailySponsoredSignups: number;
  /** Spendable XLM at which new sponsored accounts pause. Alerts start at twice this. */
  sponsorFloorXlm: number;
  adminProofSecret: string;
  adminProofEmails: string[];
  devAuthMode: boolean;
  isProduction: boolean;
  rateLimits: Partial<Record<LimitName, RateLimit>>;
  /** False when RATE_LIMIT_MODE=record: limits are counted and logged, but nobody is refused. */
  enforceRateLimits: boolean;
}

export function getPlatformConfig(env: NodeJS.ProcessEnv = process.env): PlatformConfig {
  const isProduction = env.VERCEL_ENV === 'production' || env.NODE_ENV === 'production';
  const rawNetwork = (env.STELLAR_NETWORK ?? 'testnet').trim().toLowerCase();
  const stellarNetwork: StellarNetwork = rawNetwork === 'mainnet' || rawNetwork === 'public' ? 'mainnet' : 'testnet';
  const allowMainnet = env.COREFLOW_ALLOW_MAINNET === '1';

  const stellarHorizonUrl =
    env.STELLAR_HORIZON_URL?.trim() ||
    (stellarNetwork === 'mainnet' ? 'https://horizon.stellar.org' : 'https://horizon-testnet.stellar.org');

  const stellarNetworkPassphrase = stellarNetwork === 'mainnet' ? Networks.PUBLIC : Networks.TESTNET;

  const maxDailyRaw = Number.parseInt(env.MAX_DAILY_SPONSORED_SIGNUPS ?? '200', 10);
  const maxDailySponsoredSignups = Number.isFinite(maxDailyRaw) && maxDailyRaw > 0 ? maxDailyRaw : 200;

  const floorRaw = env.SPONSOR_BALANCE_FLOOR_XLM?.trim() ?? '';

  const adminProofEmails = (env.ADMIN_PROOF_EMAILS ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  const derivedVercelBaseUrl =
    env.VERCEL_ENV === 'production' && env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL.trim()}`
      : env.VERCEL_URL
        ? `https://${env.VERCEL_URL.trim()}`
        : '';

  const appBaseUrl = (env.APP_BASE_URL?.trim() || derivedVercelBaseUrl || 'http://localhost:5173').replace(/\/+$/, '');

  // Developer sign-in skips Google, so it exists only on a developer's own computer: never in
  // production, never on any Vercel deployment (previews included), never on a public address.
  const devAuthMode =
    env.COREFLOW_DEV_AUTH_MODE === '1' &&
    !isProduction &&
    !env.VERCEL &&
    !env.VERCEL_ENV &&
    isLoopbackUrl(appBaseUrl);

  const databaseUrl =
    env.DATABASE_URL?.trim() || env.DATABASE_URL_POOLED?.trim() || env.POSTGRES_URL?.trim() || '';

  // On Testnet only, derive strong domain-separated 256-bit keys via HKDF-SHA256 from existing
  // server-side Vercel secrets if dedicated SESSION_SECRET / WALLET_ENCRYPTION_KEY are not yet set.
  // Mainnet strictly requires explicit environment variables.
  const testnetFallbackSeed =
    stellarNetwork === 'testnet'
      ? env.AUTH_SECRET?.trim() || env.ORACLE_SECRET_KEY?.trim() || env.CRON_SECRET?.trim() || databaseUrl
      : '';

  const sessionSecret =
    env.SESSION_SECRET?.trim() ||
    (testnetFallbackSeed ? deriveTestnetHex32(testnetFallbackSeed, 'coreflow:session:v1') : '');

  const derivedWalletKey = testnetFallbackSeed
    ? deriveTestnetHex32(testnetFallbackSeed, 'coreflow:wallet-kek:v1')
    : '';
  const explicitWalletKey = env.WALLET_ENCRYPTION_KEY?.trim() ?? '';
  const walletEncryptionKey = explicitWalletKey || derivedWalletKey;
  const walletFallbackKey = explicitWalletKey ? derivedWalletKey : '';
  const walletPreviousKeys = parseKeys(env.WALLET_ENCRYPTION_KEYS_PREVIOUS ?? '');

  const googleClientId = env.GOOGLE_CLIENT_ID?.trim() || DEFAULT_PUBLIC_GOOGLE_CLIENT_ID;
  const googleClientSecret = env.GOOGLE_CLIENT_SECRET?.trim() ?? '';
  const googleAuthMode: GoogleAuthMode =
    googleClientId && googleClientSecret && sessionSecret
      ? 'pkce'
      : googleClientId && sessionSecret
        ? 'gis'
        : 'disabled';

  const stellarSponsorSecret = env.STELLAR_SPONSOR_SECRET?.trim() ?? '';
  const autoTestnetSponsorEnabled = Boolean(stellarNetwork === 'testnet' && databaseUrl && walletEncryptionKey);

  return {
    databaseUrl,
    appBaseUrl,
    googleClientId,
    googleClientSecret,
    googleAuthMode,
    sessionSecret,
    sessionSecretSource: env.SESSION_SECRET?.trim() ? 'dedicated' : sessionSecret ? 'derived' : 'none',
    walletEncryptionKey,
    walletFallbackKey,
    walletPreviousKeys,
    walletKeySource: explicitWalletKey ? 'dedicated' : derivedWalletKey ? 'derived' : 'none',
    walletEncryptionKeyVersion: env.WALLET_ENCRYPTION_KEY_VERSION?.trim() || 'v1',
    stellarNetwork,
    allowMainnet,
    stellarSponsorSecret,
    autoTestnetSponsorEnabled,
    stellarHorizonUrl,
    stellarNetworkPassphrase,
    maxDailySponsoredSignups,
    sponsorFloorXlm: /^\d{1,7}$/.test(floorRaw) ? Number(floorRaw) : DEFAULT_SPONSOR_FLOOR_XLM,
    adminProofSecret: env.ADMIN_PROOF_SECRET?.trim() ?? '',
    adminProofEmails,
    devAuthMode,
    isProduction,
    rateLimits: parseRateLimits(env.RATE_LIMITS ?? ''),
    enforceRateLimits: env.RATE_LIMIT_MODE?.trim() !== 'record',
  };
}

/** Mainnet needs a deliberate switch and its own keys. Nothing is derived there, so each must be set. */
export function assertNetworkSponsorAllowed(config: PlatformConfig): void {
  if (config.stellarNetwork !== 'mainnet') return;
  const missing = [
    !config.allowMainnet && 'COREFLOW_ALLOW_MAINNET=1',
    !config.sessionSecret && 'SESSION_SECRET',
    !config.walletEncryptionKey && 'WALLET_ENCRYPTION_KEY',
    !config.stellarSponsorSecret && 'STELLAR_SPONSOR_SECRET',
  ].filter(Boolean);
  if (missing.length > 0) {
    throw new Error(`Mainnet refused: set ${missing.join(', ')} explicitly alongside STELLAR_NETWORK=mainnet.`);
  }
}

export function explorerTxUrl(network: StellarNetwork, txHash: string): string {
  const segment = network === 'mainnet' ? 'public' : 'testnet';
  return `https://stellar.expert/explorer/${segment}/tx/${txHash}`;
}

export function explorerAccountUrl(network: StellarNetwork, address: string): string {
  const segment = network === 'mainnet' ? 'public' : 'testnet';
  return `https://stellar.expert/explorer/${segment}/account/${address}`;
}
