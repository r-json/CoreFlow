import { REFERENCE_CONTRACT_ID } from './claims';

export type PresetId = 'kyc' | 'settlement' | 'quote';

export interface RealWorldPreset {
  id: PresetId;
  label: string;
  shortTag: string;
  heroTitle: string;
  actor: string;
  factSummary: string;
  contractAction: string;
  story: string;
  claimTypeName: string;
  subject: string;
  payload: string;
  payloadEncoding: 'raw' | 'xdr';
  replayMode: 'unique-id' | 'sequence';
  nonce: string;
  lifetime: string;
  contractId: string;
}

/** Valid Soroban contract strkeys distinct from REFERENCE_CONTRACT_ID for binding-mismatch simulations. */
export const ALTERNATE_CONTRACT_ID = 'CBWDWZ64DEYTQ4GUFIJAX73W4YSXWYC776N6N3L7M3OMHZNALI2A4I25';
export const FALLBACK_CONTRACT_ID = 'CBA7D5OGSJGEYXP6PPDJJEGIJ2YCIF52XBLZ63K6FQLYMJG4TD7TX5BZ';

export function alternateContractFor(contractId: string): string {
  return contractId.trim() === ALTERNATE_CONTRACT_ID ? FALLBACK_CONTRACT_ID : ALTERNATE_CONTRACT_ID;
}

export const REAL_WORLD_PRESETS: RealWorldPreset[] = [
  {
    id: 'kyc',
    label: 'Compliance Gate',
    shortTag: 'KYC Attestation',
    heroTitle: 'Compliance Gate · Off-Chain KYC Pass → Authorize Vault Deposit',
    actor: 'Compliance API',
    factSummary: 'Account passed SEP-12 / KYC tier-2 screening',
    contractAction: 'Authorizes access to a permissioned Soroban vault or RWA pool without storing PII on-chain',
    story:
      'Your compliance backend signs a short-lived KYC pass off-chain; the Soroban contract verifies it in one call without writing personal data to the ledger.',
    claimTypeName: 'compliance.kyc.v1',
    subject: 'account:tier2-deposit',
    payload: '{"provider":"sep12","tier":2,"jurisdiction":"PH","status":"approved"}',
    payloadEncoding: 'raw',
    replayMode: 'unique-id',
    nonce: '0',
    lifetime: '900',
    contractId: REFERENCE_CONTRACT_ID,
  },
  {
    id: 'settlement',
    label: 'Webhook Settlement',
    shortTag: 'Fiat-to-USDC Receipt',
    heroTitle: 'Webhook Settlement · Fiat Transfer Cleared → Release Held USDC',
    actor: 'Payments backend',
    factSummary: 'Off-chain bank or card webhook confirmed settlement',
    contractAction: 'Releases escrowed USDC once and rejects duplicate submissions (1106)',
    story:
      'Your payments API confirms a bank or payment-rail webhook and signs a one-time receipt; the Soroban escrow releases USDC with zero backend XLM gas.',
    claimTypeName: 'payments.settlement.v1',
    subject: 'transfer:tx_9042',
    payload: '{"rail":"instapay","reference":"tx_9042","currency":"USDC","status":"cleared"}',
    payloadEncoding: 'raw',
    replayMode: 'unique-id',
    nonce: '0',
    lifetime: '1800',
    contractId: REFERENCE_CONTRACT_ID,
  },
  {
    id: 'quote',
    label: 'Signed Quote & Limit',
    shortTag: 'Monotonic Policy',
    heroTitle: 'Signed Quote · Rate & Spend Cap Authorized → Execute Swap',
    actor: 'Risk & pricing API',
    factSummary: 'Server issued a time-bounded FX rate and spending cap',
    contractAction: 'Enforces exact expiry and monotonic sequence order so stale quotes cannot replay',
    story:
      'Your pricing or risk service signs an FX quote or credit cap with a monotonic sequence nonce; the contract enforces expiry and order atomically.',
    claimTypeName: 'risk.policy.quote.v1',
    subject: 'desk:treasury-01',
    payload: '{"pair":"USD/PHP","rate":"56.42","maxAmount":"25000.00"}',
    payloadEncoding: 'raw',
    replayMode: 'sequence',
    nonce: '0',
    lifetime: '300',
    contractId: REFERENCE_CONTRACT_ID,
  },
];

export function presetById(id: PresetId): RealWorldPreset {
  return REAL_WORLD_PRESETS.find((p) => p.id === id) ?? REAL_WORLD_PRESETS[0]!;
}
