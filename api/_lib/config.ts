import { Networks } from '@stellar/stellar-sdk';

export type StellarNetwork = 'testnet' | 'mainnet';

export interface PlatformConfig {
  databaseUrl: string;
  appBaseUrl: string;
  googleClientId: string;
  googleClientSecret: string;
  sessionSecret: string;
  walletEncryptionKey: string;
  walletEncryptionKeyVersion: string;
  stellarNetwork: StellarNetwork;
  allowMainnet: boolean;
  stellarSponsorSecret: string;
  stellarHorizonUrl: string;
  stellarNetworkPassphrase: string;
  maxDailySponsoredSignups: number;
  adminProofSecret: string;
  adminProofEmails: string[];
  devAuthMode: boolean;
  isProduction: boolean;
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

  const adminProofEmails = (env.ADMIN_PROOF_EMAILS ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  // Dev auth mode is strictly forbidden in production deployments.
  const devAuthMode = !isProduction && env.COREFLOW_DEV_AUTH_MODE === '1';

  const derivedVercelBaseUrl =
    env.VERCEL_ENV === 'production' && env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL.trim()}`
      : env.VERCEL_URL
        ? `https://${env.VERCEL_URL.trim()}`
        : '';

  return {
    databaseUrl:
      env.DATABASE_URL?.trim() || env.DATABASE_URL_POOLED?.trim() || env.POSTGRES_URL?.trim() || '',
    appBaseUrl: (env.APP_BASE_URL?.trim() || derivedVercelBaseUrl || 'http://localhost:5173').replace(/\/+$/, ''),
    googleClientId: env.GOOGLE_CLIENT_ID?.trim() ?? '',
    googleClientSecret: env.GOOGLE_CLIENT_SECRET?.trim() ?? '',
    sessionSecret: env.SESSION_SECRET?.trim() ?? '',
    walletEncryptionKey: env.WALLET_ENCRYPTION_KEY?.trim() ?? '',
    walletEncryptionKeyVersion: env.WALLET_ENCRYPTION_KEY_VERSION?.trim() || 'v1',
    stellarNetwork,
    allowMainnet,
    stellarSponsorSecret: env.STELLAR_SPONSOR_SECRET?.trim() ?? '',
    stellarHorizonUrl,
    stellarNetworkPassphrase,
    maxDailySponsoredSignups,
    adminProofSecret: env.ADMIN_PROOF_SECRET?.trim() ?? '',
    adminProofEmails,
    devAuthMode,
    isProduction,
  };
}

export function assertNetworkSponsorAllowed(config: PlatformConfig): void {
  if (config.stellarNetwork === 'mainnet' && !config.allowMainnet) {
    throw new Error(
      'Mainnet sponsoring refused: set COREFLOW_ALLOW_MAINNET=1 explicitly alongside STELLAR_NETWORK=mainnet.',
    );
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
