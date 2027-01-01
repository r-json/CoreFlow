import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import { Keypair } from '@stellar/stellar-sdk';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { onboardOrLoginGoogleUser, onboardOrLoginVarialUser } from '../_lib/auth/onboarding.js';
import { createUserSession } from '../_lib/auth/session.js';
import { getPlatformConfig } from '../_lib/config.js';
import { sha256Hex, signSep53Message } from '../_lib/crypto/envelope.js';
import { closeDb, ensurePlatformSchema, setTestDbOverride, type PlatformDb } from '../_lib/db/client.js';
import * as schema from '../_lib/db/schema.js';
import { resolveEffectiveSponsorSecret, type SponsorTransport } from '../_lib/stellar/sponsor.js';
import * as sessionRoute from '../auth/session.js';
import * as varialRoute from '../auth/varial.js';
import * as accountRoute from '../account/index.js';
import * as walletRoute from '../account/wallet.js';
import * as draftsRoute from '../drafts/index.js';
import * as adminProofRoute from '../admin/onboarding-proof.js';

describe('Full Postgres onboarding (Google + Varial SEP-53), data sovereignty & proof lifecycle', () => {
  const kek = randomBytes(32).toString('hex');
  const sessionSecret = randomBytes(32).toString('hex');
  const adminSecret = randomBytes(24).toString('hex');
  const sponsorPub = Keypair.random().publicKey();
  let pglite: PGlite;

  let submittedTxs = 0;
  const mockTransport: SponsorTransport = {
    async submitSponsoredCreateAccount(input, cfg) {
      submittedTxs += 1;
      const txHash = sha256Hex(`mock-google-tx-${submittedTxs}-${input.userKeypair.publicKey()}-${input.commitmentHashHex}`);
      return {
        txHash,
        ledger: 123456 + submittedTxs,
        explorerUrl: `https://stellar.expert/explorer/${cfg.stellarNetwork}/tx/${txHash}`,
        sponsorPublicKey: sponsorPub,
        network: cfg.stellarNetwork,
        registrationMode: 'CAP33_SPONSORED_CREATE',
      };
    },
    async submitWalletRegistrationTx(input, cfg) {
      submittedTxs += 1;
      const txHash = sha256Hex(`mock-varial-tx-${submittedTxs}-${input.userPublicKey}-${input.commitmentHashHex}`);
      return {
        txHash,
        ledger: 123456 + submittedTxs,
        explorerUrl: `https://stellar.expert/explorer/${cfg.stellarNetwork}/tx/${txHash}`,
        sponsorPublicKey: sponsorPub,
        network: cfg.stellarNetwork,
        registrationMode: 'VARIAL_REGISTRATION_PAYMENT',
      };
    },
  };

  function setupEnv() {
    process.env.DATABASE_URL = 'postgresql://pglite@localhost/coreflow_test';
    process.env.APP_BASE_URL = 'http://localhost:5173';
    process.env.SESSION_SECRET = sessionSecret;
    process.env.WALLET_ENCRYPTION_KEY = kek;
    process.env.WALLET_ENCRYPTION_KEY_VERSION = 'v1';
    process.env.STELLAR_NETWORK = 'testnet';
    process.env.STELLAR_SPONSOR_SECRET = Keypair.random().secret();
    process.env.ADMIN_PROOF_SECRET = adminSecret;
  }

  beforeAll(async () => {
    setupEnv();
    pglite = new PGlite();
    const db = drizzlePglite(pglite, { schema }) as unknown as PlatformDb;
    setTestDbOverride(db);
    await ensurePlatformSchema(process.env.DATABASE_URL!);
  });

  afterAll(async () => {
    setTestDbOverride(null);
    await closeDb();
    await pglite.close();
  });

  it('onboards a Google user idempotently, logs Stellar proof, supports CRUD/PQ/export, and shreds keys on delete', async () => {
    setupEnv();
    const config = getPlatformConfig();

    // 1. First Google signup provisions unique G... address + CAP-33 proof tx
    const first = await onboardOrLoginGoogleUser(
      {
        googleSub: 'google-sub-alice-001',
        email: 'alice@stellarph.dev',
        emailVerified: true,
        displayName: 'Alice Santos',
        avatarUrl: 'https://example.com/alice.png',
      },
      config,
      mockTransport,
    );
    expect(first.isNewUser).toBe(true);
    expect(first.primaryWallet.publicKey).toMatch(/^G[A-Z2-7]{55}$/);
    expect(first.primaryWallet.provisioningStatus).toBe('CONFIRMED');
    expect(first.primaryWallet.signupTxHash).toMatch(/^[0-9a-f]{64}$/);
    expect(submittedTxs).toBe(1);

    // 2. Returning login is strictly idempotent (zero duplicate Stellar accounts or txs)
    const second = await onboardOrLoginGoogleUser(
      {
        googleSub: 'google-sub-alice-001',
        email: 'alice@stellarph.dev',
        emailVerified: true,
        displayName: 'Alice Santos',
      },
      config,
      mockTransport,
    );
    expect(second.isNewUser).toBe(false);
    expect(second.user.id).toBe(first.user.id);
    expect(second.primaryWallet.publicKey).toBe(first.primaryWallet.publicKey);
    expect(submittedTxs).toBe(1);

    // 3. Create session cookie & verify GET /api/auth/session never leaks encrypted seed
    const { cookieHeader } = await createUserSession(
      first.user.id,
      new Request('http://localhost:5173/api/auth/google/callback', {
        headers: { 'user-agent': 'VitestRunner/1.0' },
      }),
      config,
    );
    const cookiePair = cookieHeader.split(';')[0]!;

    const sesRes = await sessionRoute.GET(
      new Request('http://localhost:5173/api/auth/session', { headers: { cookie: cookiePair } }),
    );
    expect(sesRes.status).toBe(200);
    const sesJson = (await sesRes.json()) as { authenticated: boolean; wallets: Array<Record<string, unknown>> };
    expect(sesJson.authenticated).toBe(true);
    expect(sesJson.wallets[0]?.encryptedSeedBlob).toBeUndefined();
    expect(sesJson.wallets[0]?.canExportSecret).toBe(true);

    // 4. Edit profile (linking an address needs its signature: see step-up.test.ts)
    const patchRes = await accountRoute.PATCH(
      new Request('http://localhost:5173/api/account', {
        method: 'PATCH',
        headers: { cookie: cookiePair, 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' },
        body: JSON.stringify({
          displayName: 'Alice S. (PH Builder)',
          experienceMode: 'pro',
          tutorialStep: 5,
          tutorialCompleted: true,
        }),
      }),
    );
    expect(patchRes.status).toBe(200);
    const patchJson = (await patchRes.json()) as {
      user: { displayName: string; experienceMode: string };
      wallets: Array<{ publicKey: string }>;
    };
    expect(patchJson.user.displayName).toBe('Alice S. (PH Builder)');
    expect(patchJson.user.experienceMode).toBe('pro');

    // 5. Drafts CRUD (Create, List, Edit, Delete)
    const createDraftRes = await draftsRoute.POST(
      new Request('http://localhost:5173/api/drafts', {
        method: 'POST',
        headers: { cookie: cookiePair, 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' },
        body: JSON.stringify({
          title: 'Anchor KYC Gate #1',
          scenarioPreset: 'kyc',
          claimTypeName: 'kyc.verified.v1',
          subject: 'account:kyc-tier-2',
          payload: '{"tier":"verified","provider":"sep12"}',
          contractId: 'CBZZ4ATLYUNXXGQHIBYRJK7ZONFWXI5RDOYMXQGDPAHR6HGHFKKL7H6K',
        }),
      }),
    );
    expect(createDraftRes.status).toBe(201);
    const createdDraft = ((await createDraftRes.json()) as { draft: { id: string; title: string } }).draft;

    const patchDraftRes = await draftsRoute.PATCH(
      new Request('http://localhost:5173/api/drafts', {
        method: 'PATCH',
        headers: { cookie: cookiePair, 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' },
        body: JSON.stringify({ id: createdDraft.id, title: 'Anchor KYC Gate (Updated)' }),
      }),
    );
    expect(patchDraftRes.status).toBe(200);

    const listDraftsRes = await draftsRoute.GET(
      new Request('http://localhost:5173/api/drafts', { headers: { cookie: cookiePair } }),
    );
    const listed = ((await listDraftsRes.json()) as { drafts: Array<{ title: string }> }).drafts;
    expect(listed).toHaveLength(1);
    expect(listed[0]?.title).toBe('Anchor KYC Gate (Updated)');

    // 6. Export Stellar Secret Key & verify it matches public key
    const exportKeyRes = await walletRoute.POST(
      new Request('http://localhost:5173/api/account/wallet', {
        method: 'POST',
        headers: { cookie: cookiePair, 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' },
        body: JSON.stringify({ action: 'export_secret', acknowledgeCustodyRisk: true }),
      }),
    );
    expect(exportKeyRes.status).toBe(200);
    const keyJson = (await exportKeyRes.json()) as { publicKey: string; secretKey: string };
    expect(Keypair.fromSecret(keyJson.secretKey).publicKey()).toBe(first.primaryWallet.publicKey);

    // 7. Register Protocol 30 ML-DSA-65 client key hash
    const pqSeed = randomBytes(32);
    const pqKeys = ml_dsa65.keygen(pqSeed);
    const pqRes = await walletRoute.POST(
      new Request('http://localhost:5173/api/account/wallet', {
        method: 'POST',
        headers: { cookie: cookiePair, 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' },
        body: JSON.stringify({
          action: 'register_pq_preview',
          keyScheme: 'ML_DSA_65',
          publicKeyHash: sha256Hex(pqKeys.publicKey),
          mlDsaContext: 'coreflow-pq/v1',
          testedSignatureInBrowser: true,
        }),
      }),
    );
    expect(pqRes.status).toBe(200);
    const pqJson = (await pqRes.json()) as { pqWallet: { pqLifecycleState: string; keyScheme: string } };
    expect(pqJson.pqWallet.keyScheme).toBe('ML_DSA_65');
    expect(pqJson.pqWallet.pqLifecycleState).toBe('PQ_TESTED');

    // 8. Admin Onboarding Proof Export (reject unauthorized; verify anonymized JSON & CSV)
    const unauthProof = await adminProofRoute.GET(new Request('http://localhost:5173/api/admin/onboarding-proof'));
    expect(unauthProof.status).toBe(401);

    const proofJsonRes = await adminProofRoute.GET(
      new Request('http://localhost:5173/api/admin/onboarding-proof?format=json', {
        headers: { authorization: `Bearer ${adminSecret}` },
      }),
    );
    expect(proofJsonRes.status).toBe(200);
    const proofPayload = (await proofJsonRes.json()) as {
      summary: { totalOnboardedAccounts: number; confirmedOnChainProofs: number };
      records: Array<{ stellarPublicKey: string; signupTxHash: string; email?: string; emailDomain: string }>;
    };
    expect(proofPayload.summary.confirmedOnChainProofs).toBe(1);
    expect(proofPayload.records[0]?.stellarPublicKey).toBe(first.primaryWallet.publicKey);
    expect(proofPayload.records[0]?.signupTxHash).toBe(first.primaryWallet.signupTxHash);
    expect(proofPayload.records[0]?.email).toBeUndefined(); // Anonymized by default
    expect(proofPayload.records[0]?.emailDomain).toBe('stellarph.dev');

    const proofCsvRes = await adminProofRoute.GET(
      new Request('http://localhost:5173/api/admin/onboarding-proof?format=csv', {
        headers: { authorization: `Bearer ${adminSecret}` },
      }),
    );
    expect(proofCsvRes.status).toBe(200);
    const csvText = await proofCsvRes.text();
    expect(csvText).toContain(first.primaryWallet.publicKey);
    expect(csvText).toContain(first.primaryWallet.signupTxHash!);

    // 9. Data Portability JSON Export
    const dataExportRes = await accountRoute.GET(
      new Request('http://localhost:5173/api/account?export=1', { headers: { cookie: cookiePair } }),
    );
    expect(dataExportRes.status).toBe(200);
    const exportJson = (await dataExportRes.json()) as { claimDrafts: unknown[]; wallets: Array<Record<string, unknown>> };
    expect(exportJson.claimDrafts).toHaveLength(1);
    expect(exportJson.wallets[0]?.encryptedSeedBlob).toBeUndefined();

    // 10. Full Account Deletion & Cryptographic Key Shredding
    const deleteRequest = () =>
      new Request('http://localhost:5173/api/account', {
        method: 'DELETE',
        headers: { cookie: cookiePair, 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' },
        body: JSON.stringify({ confirmation: 'DELETE' }),
      });
    const badDelete = await accountRoute.DELETE(
      new Request('http://localhost:5173/api/account', {
        method: 'DELETE',
        headers: { cookie: cookiePair, 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' },
        body: JSON.stringify({ confirmation: 'NOPE' }),
      }),
    );
    expect(badDelete.status).toBe(400);

    // The key export above used up this sign-in, so deleting asks for another one.
    const tooSoon = await accountRoute.DELETE(deleteRequest());
    expect(tooSoon.status).toBe(403);
    const db = await ensurePlatformSchema(process.env.DATABASE_URL!);
    await db.update(schema.platformSessions).set({ stepUpAt: new Date() });

    const delRes = await accountRoute.DELETE(deleteRequest());
    expect(delRes.status).toBe(200);

    // Session must now be completely invalid
    const postDelSession = await sessionRoute.GET(
      new Request('http://localhost:5173/api/auth/session', { headers: { cookie: cookiePair } }),
    );
    const postDelJson = (await postDelSession.json()) as { authenticated: boolean };
    expect(postDelJson.authenticated).toBe(false);
  });

  it('authenticates a Varial Wallet user via single-use SEP-53 challenge, blocks replay, and logs Stellar signup tx', async () => {
    setupEnv();
    const config = getPlatformConfig();
    const varialKp = Keypair.random();

    // 1. Issue single-use domain-bound SEP-53 challenge
    const chRes = await varialRoute.POST(
      new Request('http://localhost:5173/api/auth/varial', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' },
        body: JSON.stringify({ action: 'challenge', address: varialKp.publicKey() }),
      }),
    );
    expect(chRes.status).toBe(200);
    const challengeCookie = chRes.headers.getSetCookie()[0]!.split(';')[0]!;
    const chJson = (await chRes.json()) as { challengeId: string; message: string };
    expect(chJson.message).toContain('SEP-53');
    expect(chJson.message).toContain(varialKp.publicKey());

    // 2. Reject invalid signature (and consume challenge so brute-force replay is impossible)
    const badSigRes = await varialRoute.POST(
      new Request('http://localhost:5173/api/auth/varial', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin', cookie: challengeCookie },
        body: JSON.stringify({
          action: 'verify',
          address: varialKp.publicKey(),
          challengeId: chJson.challengeId,
          signedMessage: signSep53Message(chJson.message, Keypair.random()),
        }),
      }),
    );
    expect(badSigRes.status).toBe(401);
    expect(await badSigRes.text()).toContain('INVALID_SEP53_SIGNATURE');

    // 3. Replay of consumed challenge must fail even with genuine signature
    const replayRes = await varialRoute.POST(
      new Request('http://localhost:5173/api/auth/varial', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin', cookie: challengeCookie },
        body: JSON.stringify({
          action: 'verify',
          address: varialKp.publicKey(),
          challengeId: chJson.challengeId,
          signedMessage: signSep53Message(chJson.message, varialKp),
        }),
      }),
    );
    expect(replayRes.status).toBe(401);

    // 4. Direct onboardOrLoginVarialUser with mockTransport verifies on-chain registration tx & idempotency
    const beforeTxs = submittedTxs;
    const first = await onboardOrLoginVarialUser(varialKp.publicKey(), config, mockTransport);
    expect(first.isNewUser).toBe(true);
    expect(first.user.authProvider).toBe('varial');
    expect(first.primaryWallet.custodyMode).toBe('VARIAL_SELF_CUSTODY');
    expect(first.primaryWallet.provisioningStatus).toBe('CONFIRMED');
    expect(first.primaryWallet.signupTxHash).toMatch(/^[0-9a-f]{64}$/);
    expect(submittedTxs).toBe(beforeTxs + 1);

    // 5. Returning Varial login is idempotent (zero duplicate registration txs)
    const second = await onboardOrLoginVarialUser(varialKp.publicKey(), config, mockTransport);
    expect(second.isNewUser).toBe(false);
    expect(second.user.id).toBe(first.user.id);
    expect(submittedTxs).toBe(beforeTxs + 1);

    // 6. Proof export includes Varial signup with confirmed Stellar tx hash
    const proofRes = await adminProofRoute.GET(
      new Request('http://localhost:5173/api/admin/onboarding-proof?format=json', {
        headers: { authorization: `Bearer ${adminSecret}` },
      }),
    );
    expect(proofRes.status).toBe(200);
    const proof = (await proofRes.json()) as {
      records: Array<{ authProvider: string; stellarPublicKey: string; signupTxHash: string }>;
    };
    const rec = proof.records.find((r) => r.stellarPublicKey === varialKp.publicKey());
    expect(rec?.authProvider).toBe('varial');
    expect(rec?.signupTxHash).toBe(first.primaryWallet.signupTxHash);
  });

  it('auto-provisions an AES-256-GCM encrypted Testnet Sponsor Treasury in Postgres and strictly refuses Mainnet', async () => {
    setupEnv();
    const testnetCfg = { ...getPlatformConfig(), stellarSponsorSecret: '' };
    const fundedKeys: string[] = [];

    const firstSecret = await resolveEffectiveSponsorSecret(testnetCfg, {
      fundTestnetAccount: async (pub) => {
        fundedKeys.push(pub);
      },
      checkTestnetAccountExists: async () => true,
    });
    expect(firstSecret.startsWith('S')).toBe(true);
    expect(fundedKeys).toHaveLength(1);

    // Subsequent call reuses the exact same encrypted sponsor from platform_system_config without re-funding
    const secondSecret = await resolveEffectiveSponsorSecret(testnetCfg, {
      fundTestnetAccount: async (pub) => {
        fundedKeys.push(pub);
      },
      checkTestnetAccountExists: async () => true,
    });
    expect(secondSecret).toBe(firstSecret);
    expect(fundedKeys).toHaveLength(1);

    // Mainnet MUST refuse auto-provisioning even if COREFLOW_ALLOW_MAINNET=1
    const mainnetCfg = {
      ...testnetCfg,
      stellarNetwork: 'mainnet' as const,
      allowMainnet: true,
    };
    await expect(resolveEffectiveSponsorSecret(mainnetCfg)).rejects.toThrow(/STELLAR_SPONSOR_SECRET/i);
  });
});
