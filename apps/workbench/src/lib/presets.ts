import { REFERENCE_CONTRACT_ID } from './claims';

export type PresetId = 'delivery' | 'typhoon' | 'milestone';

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
    id: 'delivery',
    label: 'Order #42 Delivery',
    shortTag: 'Delivery Claim',
    heroTitle: 'Delivery Claim · Order #42 Delivered → Release Marketplace Hold',
    actor: 'Courier backend',
    factSummary: 'Order #42 delivered',
    contractAction: "Releases the buyer's payment hold to the seller",
    story: 'Courier backend signs "Order #42 delivered" → Soroban contract releases the buyer\'s payment hold.',
    claimTypeName: 'marketplace.delivery.v1',
    subject: 'order:42',
    payload: '{"order":42,"status":"delivered"}',
    payloadEncoding: 'raw',
    replayMode: 'unique-id',
    nonce: '0',
    lifetime: '900',
    contractId: REFERENCE_CONTRACT_ID,
  },
  {
    id: 'typhoon',
    label: 'PAGASA Signal #3 Relief',
    shortTag: 'Parametric Relief',
    heroTitle: 'Parametric Relief · PAGASA Signal #3 Raised → Unlock Farmer Payout',
    actor: 'Relief operator',
    factSummary: 'PAGASA Signal No. 3 raised over municipality',
    contractAction: 'Unlocks pre-funded relief payouts to registered farmers',
    story:
      'Relief operator signs "Signal No. 3 raised over municipality" → Soroban contract unlocks pre-funded payouts to registered farmers.',
    claimTypeName: 'relief.pagasa.signal.v1',
    subject: 'municipality:PH-0517-naga',
    payload: '{"agency":"PAGASA","signal":3,"region":"Bicol","status":"raised"}',
    payloadEncoding: 'raw',
    replayMode: 'unique-id',
    nonce: '0',
    lifetime: '3600',
    contractId: REFERENCE_CONTRACT_ID,
  },
  {
    id: 'milestone',
    label: 'Milestone Approval',
    shortTag: 'Milestone Claim',
    heroTitle: 'Milestone Claim · Milestone #2 Approved → Release Escrow',
    actor: 'Reviewer backend',
    factSummary: 'Milestone 2 passed review',
    contractAction: 'Records milestone completion and unlocks escrow tranche',
    story: 'Reviewer backend signs "Milestone 2 passed" → Soroban contract records completion or unlocks funds.',
    claimTypeName: 'grant.milestone.approved.v1',
    subject: 'grant:scf:milestone:2',
    payload: '{"milestone":2,"verdict":"passed","reviewer":"committee-a"}',
    payloadEncoding: 'raw',
    replayMode: 'sequence',
    nonce: '0',
    lifetime: '1800',
    contractId: REFERENCE_CONTRACT_ID,
  },
];

export function presetById(id: PresetId): RealWorldPreset {
  return REAL_WORLD_PRESETS.find((p) => p.id === id) ?? REAL_WORLD_PRESETS[0]!;
}
