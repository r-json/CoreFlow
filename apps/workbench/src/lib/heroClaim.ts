import {
  ClaimError,
  claimType,
  issuerPublicKey,
  randomClaimId,
  sha256,
  signClaim,
  toHex,
  verifyClaim,
  type Claim,
  type ClaimContext,
} from '@coreflow/sdk';
import { EVIDENCE_RUNS } from './data';
import { contractOf } from './evidence';
import { REFERENCE_CONTRACT_ID, passphraseFor } from './claims';

export type Attempt = 'first' | 'again' | 'changed' | 'elsewhere' | 'late';

export interface Answer {
  accepted: boolean;
  /** What the contract would answer: an error code with its name, or the host's own error. */
  code?: string;
}

export interface SignedFact {
  issuerHex: string;
  signatureHex: string;
  ask: (attempt: Attempt) => Answer;
}

const CONTEXT: ClaimContext = {
  networkPassphrase: passphraseFor('testnet', ''),
  contractId: REFERENCE_CONTRACT_ID,
};
/** Any other real contract will do. This one is from a different recorded run. */
const OTHER_CONTRACT_ID = EVIDENCE_RUNS.map(contractOf).find((id) => id && id !== REFERENCE_CONTRACT_ID)!;
export const LIFETIME_MINUTES = 15;

/**
 * Signs "order 42 arrived" with a throwaway key and answers for the contract. The signature and
 * the times are checked by the SDK. Single use is the contract's own record, so here a set in
 * memory stands in for it.
 */
export function signFact(now = Date.now()): SignedFact {
  const key = crypto.getRandomValues(new Uint8Array(32));
  const issuedAt = BigInt(Math.floor(now / 1000));
  const claimId = randomClaimId();
  const claim: Claim = {
    issuer: issuerPublicKey(key),
    claimType: claimType('marketplace.delivery.v1'),
    subject: sha256('order:42'),
    payloadHash: sha256('{"order":42,"status":"arrived"}'),
    payloadEncoding: 'raw',
    replay: { mode: 'unique-id', claimId },
    issuedAt,
    expiresAt: issuedAt + BigInt(LIFETIME_MINUTES * 60),
  };
  const { signature } = signClaim(claim, CONTEXT, key);
  key.fill(0);

  const ask = (attempt: Attempt): Answer => {
    const used = new Set(attempt === 'again' ? [toHex(claimId)] : []);
    try {
      verifyClaim(
        attempt === 'changed' ? { ...claim, subject: sha256('order:43') } : claim,
        attempt === 'elsewhere' ? { ...CONTEXT, contractId: OTHER_CONTRACT_ID } : CONTEXT,
        signature,
        { now: attempt === 'late' ? claim.expiresAt + 1n : issuedAt },
      );
    } catch (e) {
      if (!(e instanceof ClaimError)) throw e;
      if (e.code === 'InvalidSignature') return { accepted: false, code: 'Error(Crypto, InvalidInput)' };
      if (e.code === 'ClaimExpired') return { accepted: false, code: '1103 ClaimExpired' };
      return { accepted: false, code: e.code };
    }
    return used.has(toHex(claimId)) ? { accepted: false, code: '1106 ClaimAlreadyUsed' } : { accepted: true };
  };
  return { issuerHex: toHex(claim.issuer), signatureHex: toHex(signature), ask };
}
