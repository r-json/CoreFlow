/** Integration samples shown on the Developers page. */
export const RUST_SNIPPET = `pub fn release(
    env: Env,
    hold_id: u32,
    claim: Claim,
    signature: BytesN<64>,
) -> Result<(), HoldError> {
    let mut hold = Self::load_hold(&env, hold_id)?;
    if hold.status != HoldStatus::Open {
        return Err(HoldError::HoldNotOpen);
    }
    // The approval must be for this kind of event and this order
    if claim.claim_type != Self::delivery_claim_type(&env) {
        return Err(HoldError::WrongClaimType);
    }
    if claim.subject != hold.order {
        return Err(HoldError::WrongSubject);
    }

    // Issuer, network, contract, expiry, replay and signature
    verify_claim(&env, &claim, &signature)?;

    hold.status = HoldStatus::Released;
    Self::save_hold(&env, hold_id, &hold);
    token::Client::new(&env, &hold.token).transfer(
        &env.current_contract_address(),
        &hold.seller,
        &hold.amount,
    );
    Ok(())
}`;

export const TS_SNIPPET = `import { Networks } from '@stellar/stellar-base';
import {
  claimType, issuerPublicKey, randomClaimId,
  sha256, signClaim, verifyClaim, type Claim,
} from '@coreflow/sdk';

const ctx = {
  networkPassphrase: Networks.TESTNET,
  contractId: 'CBZZ4ATLYUNXXGQHIBYRJK7ZONFWXI5RDOYMXQGDPAHR6HGHFKKL7H6K',
};

const secret = process.env.ISSUER_SECRET!;
const now = BigInt(Math.floor(Date.now() / 1000));

const claim: Claim = {
  issuer: issuerPublicKey(secret),
  claimType: claimType('marketplace.delivery.v1'),
  subject: sha256('order:42'),
  payloadHash: sha256('{"order":42,"status":"delivered"}'),
  payloadEncoding: 'raw',
  replay: { mode: 'unique-id', claimId: randomClaimId() },
  issuedAt: now,
  expiresAt: now + 900n,
};
const { signature } = signClaim(claim, ctx, secret);

// Pre-verify off-chain before paying any Soroban fee
verifyClaim(claim, ctx, signature);`;

/** The shortest honest version: your server signs, and anyone can submit the result. */
export const APPROVE_SNIPPET = `// The courier confirmed order 42
const claim = {
  issuer: issuerPublicKey(secret),
  claimType: claimType('marketplace.delivery.v1'),
  subject: sha256('order:42'),
  payloadHash: sha256(deliveryRecord),
  payloadEncoding: 'raw',
  replay: {
    mode: 'unique-id',
    claimId: randomClaimId(),
  },
  issuedAt: now,
  expiresAt: now + 900n,
};

signClaim(claim, contract, secret);`;
