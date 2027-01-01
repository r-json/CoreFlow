import { Keypair } from '@stellar/stellar-sdk';
import { describe, expect, it } from 'vitest';
import { assertNetworkSponsorAllowed, explorerTxUrl, getPlatformConfig } from '../_lib/config.js';
import { validateStellarAddress } from '../_lib/stellar/sponsor.js';

describe('Stellar sponsor network guardrails & address validation', () => {
  it('defaults strictly to Stellar Testnet and refuses Mainnet without explicit opt-in', () => {
    const defaultCfg = getPlatformConfig({});
    expect(defaultCfg.stellarNetwork).toBe('testnet');
    expect(() => assertNetworkSponsorAllowed(defaultCfg)).not.toThrow();

    const blockedMainnet = getPlatformConfig({ STELLAR_NETWORK: 'mainnet' });
    expect(blockedMainnet.stellarNetwork).toBe('mainnet');
    expect(() => assertNetworkSponsorAllowed(blockedMainnet)).toThrow(/COREFLOW_ALLOW_MAINNET=1/);

    const allowedMainnet = getPlatformConfig({
      STELLAR_NETWORK: 'mainnet',
      COREFLOW_ALLOW_MAINNET: '1',
      SESSION_SECRET: 'a'.repeat(64),
      WALLET_ENCRYPTION_KEY: 'b'.repeat(64),
      STELLAR_SPONSOR_SECRET: Keypair.random().secret(),
    });
    expect(() => assertNetworkSponsorAllowed(allowedMainnet)).not.toThrow();
  });

  it('strictly refuses devAuthMode in production', () => {
    const prodCfg = getPlatformConfig({ VERCEL_ENV: 'production', COREFLOW_DEV_AUTH_MODE: '1' });
    expect(prodCfg.devAuthMode).toBe(false);

    const localCfg = getPlatformConfig({ NODE_ENV: 'development', COREFLOW_DEV_AUTH_MODE: '1' });
    expect(localCfg.devAuthMode).toBe(true);
  });

  it('builds correct Stellar Expert explorer links for Testnet and Mainnet', () => {
    expect(explorerTxUrl('testnet', 'abc123')).toBe('https://stellar.expert/explorer/testnet/tx/abc123');
    expect(explorerTxUrl('mainnet', 'abc123')).toBe('https://stellar.expert/explorer/public/tx/abc123');
  });

  it('validates both classic G... and Soroban smart contract C... addresses', () => {
    const gAddr = Keypair.random().publicKey();
    expect(validateStellarAddress(gAddr)).toEqual({ valid: true, accountType: 'CLASSIC_G' });
    expect(
      validateStellarAddress('CBZZ4ATLYUNXXGQHIBYRJK7ZONFWXI5RDOYMXQGDPAHR6HGHFKKL7H6K'),
    ).toEqual({ valid: true, accountType: 'SOROBAN_SMART_C' });
    expect(validateStellarAddress('GNOTAVALIDSTELLARKEY')).toEqual({ valid: false });
    expect(validateStellarAddress('')).toEqual({ valid: false });
  });
});
