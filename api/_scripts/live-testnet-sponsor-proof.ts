import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Horizon, Keypair } from '@stellar/stellar-sdk';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import { explorerAccountUrl, explorerTxUrl, getPlatformConfig } from '../_lib/config.js';
import {
  computeSignupCommitment,
  decryptSeedEnvelope,
  encryptSeedEnvelope,
  generateId,
  generateOpaqueToken,
  sha256Hex,
  signSep53Message,
  verifySep53Signature,
} from '../_lib/crypto/envelope.js';
import { keypairFromRawSeed, liveHorizonSponsorTransport } from '../_lib/stellar/sponsor.js';

/**
 * Live Stellar Testnet End-to-End Verification for BOTH Onboarding Paths:
 *   1. Google Sign-Up -> AES-256-GCM envelope wallet + atomic CAP-33 sponsored createAccount(0 XLM) + Memo.hash
 *   2. Varial Wallet Sign-Up -> SEP-53 challenge verification + server-sponsored on-chain registration tx + Memo.hash
 *   3. Protocol 30 (CAP-87) FIPS 204 ML-DSA-65 client keygen, sign, verify, tamper & context checks.
 */
async function main() {
  const sponsorKp = Keypair.random();
  const googleUserKp = Keypair.random();
  const varialUserKp = Keypair.random();
  const kekHex = randomBytes(32).toString('hex');

  console.log('1. Funding throwaway Testnet Sponsor Treasury & simulated existing Varial account via Friendbot...');
  const [fbSponsor, fbVarial] = await Promise.all([
    fetch(`https://friendbot.stellar.org/?addr=${sponsorKp.publicKey()}`),
    fetch(`https://friendbot.stellar.org/?addr=${varialUserKp.publicKey()}`),
  ]);
  if (!fbSponsor.ok) throw new Error(`Sponsor Friendbot failed: ${fbSponsor.status}`);
  if (!fbVarial.ok) throw new Error(`Varial Friendbot failed: ${fbVarial.status}`);

  const config = getPlatformConfig({
    ...process.env,
    STELLAR_NETWORK: 'testnet',
    COREFLOW_ALLOW_MAINNET: '0',
    STELLAR_SPONSOR_SECRET: sponsorKp.secret(),
    WALLET_ENCRYPTION_KEY: kekHex,
  });
  const horizon = new Horizon.Server(config.stellarHorizonUrl);

  // --- PATH A: GOOGLE SIGN-UP (CAP-33 SPONSORED RESERVES) ---
  console.log('2. Testing Google signup path (AES-256-GCM envelope + CAP-33 sponsored 0-XLM account)...');
  const googleUserId = generateId('usr');
  const googleCommitmentHex = computeSignupCommitment(googleUserId, generateOpaqueToken(24));

  const rawSeed = new Uint8Array(googleUserKp.rawSecretKey());
  const aad = `${googleUserId}:${googleUserKp.publicKey()}`;
  const envelope = encryptSeedEnvelope(rawSeed, aad, kekHex, 'v1');
  rawSeed.fill(0);

  const decrypted = decryptSeedEnvelope(envelope, aad, kekHex);
  const restoredKp = keypairFromRawSeed(decrypted);
  decrypted.fill(0);

  const googleProvision = await liveHorizonSponsorTransport.submitSponsoredCreateAccount(
    { userKeypair: restoredKp, commitmentHashHex: googleCommitmentHex },
    config,
  );
  const googleAccount = await horizon.accounts().accountId(googleUserKp.publicKey()).call();
  const googleTx = await horizon.transactions().transaction(googleProvision.txHash).call();
  const googleNativeBal = googleAccount.balances.find((b) => b.asset_type === 'native')?.balance ?? '';
  const expectedGoogleMemo = Buffer.from(googleCommitmentHex, 'hex').toString('base64');

  if (googleNativeBal !== '0.0000000' || googleAccount.sponsor !== sponsorKp.publicKey() || googleAccount.num_sponsored !== 2) {
    throw new Error('Google CAP-33 sponsored account invariant mismatch.');
  }
  if (googleTx.memo_type !== 'hash' || googleTx.memo !== expectedGoogleMemo) {
    throw new Error('Google signup Memo.hash mismatch.');
  }
  console.log(`   Google signup tx confirmed: ${googleProvision.txHash} (ledger ${googleProvision.ledger})`);

  // --- PATH B: VARIAL WALLET SIGN-UP (SEP-53 + ON-CHAIN REGISTRATION TX) ---
  console.log('3. Testing Varial wallet signup path (SEP-53 challenge + on-chain registration tx)...');
  const varialUserId = generateId('usr');
  const varialCommitmentHex = computeSignupCommitment(varialUserId, generateOpaqueToken(24));
  const sep53Challenge = `coreflow.asia requests authentication via SEP-53.\nAccount: ${varialUserKp.publicKey()}\nNonce: ${generateOpaqueToken(12)}`;
  const sep53Sig = signSep53Message(sep53Challenge, varialUserKp);
  if (!verifySep53Signature(sep53Challenge, sep53Sig, varialUserKp.publicKey())) {
    throw new Error('SEP-53 signature verification failed.');
  }

  const varialProvision = await liveHorizonSponsorTransport.submitWalletRegistrationTx(
    { userPublicKey: varialUserKp.publicKey(), commitmentHashHex: varialCommitmentHex },
    config,
  );
  const varialTx = await horizon.transactions().transaction(varialProvision.txHash).call();
  const expectedVarialMemo = Buffer.from(varialCommitmentHex, 'hex').toString('base64');
  if (varialTx.memo_type !== 'hash' || varialTx.memo !== expectedVarialMemo) {
    throw new Error('Varial registration Memo.hash mismatch.');
  }
  console.log(`   Varial signup tx confirmed: ${varialProvision.txHash} (ledger ${varialProvision.ledger})`);

  // --- PROTOCOL 30 ML-DSA-65 VERIFICATION ---
  console.log('4. Verifying Protocol 30 (CAP-87) ML-DSA-65...');
  const pqSeed = randomBytes(32);
  const pqKeys = ml_dsa65.keygen(pqSeed);
  const pqContext = new TextEncoder().encode('coreflow-pq/v1');
  const sampleAuthDigest = Buffer.from(googleCommitmentHex, 'hex');
  const pqSig = ml_dsa65.sign(sampleAuthDigest, pqKeys.secretKey, { context: pqContext });
  const pqValid = ml_dsa65.verify(pqSig, sampleAuthDigest, pqKeys.publicKey, { context: pqContext });
  const tamperedDigest = new Uint8Array(sampleAuthDigest);
  tamperedDigest[0] = tamperedDigest[0]! ^ 0x01;
  const pqTamperRejected = !ml_dsa65.verify(pqSig, tamperedDigest, pqKeys.publicKey, { context: pqContext });
  const pqWrongContextRejected = !ml_dsa65.verify(pqSig, sampleAuthDigest, pqKeys.publicKey, {
    context: new TextEncoder().encode('wrong-context'),
  });
  pqSeed.fill(0);
  pqKeys.secretKey.fill(0);

  if (!pqValid || !pqTamperRejected || !pqWrongContextRejected) {
    throw new Error('ML-DSA-65 verification invariant failed.');
  }

  const evidence = {
    verifiedAt: new Date().toISOString(),
    network: 'testnet',
    horizonUrl: config.stellarHorizonUrl,
    sponsorTreasuryPublicKey: sponsorKp.publicKey(),
    googleSignupProof: {
      authProvider: 'google',
      registrationMode: googleProvision.registrationMode,
      anonymizedUserId: `cf_${sha256Hex(googleUserId).slice(0, 12)}`,
      newStellarAccountPublicKey: googleUserKp.publicKey(),
      signupTxHash: googleProvision.txHash,
      ledger: googleProvision.ledger,
      memoType: googleTx.memo_type,
      memoHashHex: googleCommitmentHex,
      memoBase64OnChain: googleTx.memo,
      verifiedNativeBalanceXlm: googleNativeBal,
      verifiedNumSponsoredSubentries: googleAccount.num_sponsored,
      verifiedSponsorMatchesTreasury: googleAccount.sponsor === sponsorKp.publicKey(),
      stellarExpertTxUrl: explorerTxUrl('testnet', googleProvision.txHash),
      stellarExpertAccountUrl: explorerAccountUrl('testnet', googleUserKp.publicKey()),
    },
    varialSignupProof: {
      authProvider: 'varial',
      registrationMode: varialProvision.registrationMode,
      sep53AuthVerified: true,
      anonymizedUserId: `cf_${sha256Hex(varialUserId).slice(0, 12)}`,
      varialStellarPublicKey: varialUserKp.publicKey(),
      signupTxHash: varialProvision.txHash,
      ledger: varialProvision.ledger,
      memoType: varialTx.memo_type,
      memoHashHex: varialCommitmentHex,
      memoBase64OnChain: varialTx.memo,
      stellarExpertTxUrl: explorerTxUrl('testnet', varialProvision.txHash),
      stellarExpertAccountUrl: explorerAccountUrl('testnet', varialUserKp.publicKey()),
    },
    envelopeEncryption: {
      algorithm: envelope.alg,
      keyVersion: envelope.keyVersion,
      roundtripVerified: true,
    },
    postQuantumMlDsa65: {
      standard: 'FIPS 204 ML-DSA-65 (Stellar Protocol 30 / CAP-87)',
      publicKeyBytes: pqKeys.publicKey.length,
      signatureBytes: pqSig.length,
      publicKeySha256KeyData: sha256Hex(pqKeys.publicKey),
      context: 'coreflow-pq/v1',
      validSignatureAccepted: pqValid,
      tamperedPayloadRejected: pqTamperRejected,
      contextMismatchRejected: pqWrongContextRejected,
    },
  };

  const outPath = resolve(process.cwd(), '../docs/evidence/testnet-onboarding-sponsor-proof.json');
  writeFileSync(outPath, `${JSON.stringify(evidence, null, 2)}\n`, 'utf8');
  console.log(`\nLIVE DUAL-PATH TESTNET PROOF SAVED TO: ${outPath}`);
  console.log(JSON.stringify(evidence, null, 2));
}

main().catch((err) => {
  console.error('Live Testnet dual-path sponsor proof FAILED:', err);
  process.exit(1);
});
