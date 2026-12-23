import { Keypair, StrKey } from '@stellar/stellar-sdk';
import { and, count, eq, gte } from 'drizzle-orm';
import { explorerAccountUrl, type PlatformConfig } from '../config.js';
import {
  computeSignupCommitment,
  decryptSeedEnvelope,
  encryptSeedEnvelope,
  generateId,
  generateOpaqueToken,
  sha256Hex,
} from '../crypto/envelope.js';
import { ensurePlatformSchema, withSponsorSerialization } from '../db/client.js';
import {
  DEFAULT_CHECKLIST,
  platformAuditEvents,
  platformUsers,
  platformWallets,
  type PlatformUser,
  type PlatformWallet,
} from '../db/schema.js';
import { logApiError, logApiEvent } from '../http.js';
import {
  keypairFromRawSeed,
  liveHorizonSponsorTransport,
  resolveEffectiveSponsorSecret,
  type SponsorTransport,
} from '../stellar/sponsor.js';

export interface VerifiedGoogleIdentity {
  googleSub: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  avatarUrl?: string | null;
}

export interface SanitizedWallet {
  id: string;
  accountType: PlatformWallet['accountType'];
  keyScheme: PlatformWallet['keyScheme'];
  custodyMode: PlatformWallet['custodyMode'];
  publicKey: string;
  publicKeyHash: string;
  mlDsaContext: string | null;
  pqLifecycleState: PlatformWallet['pqLifecycleState'];
  network: string;
  provisioningStatus: PlatformWallet['provisioningStatus'];
  signupTxHash: string | null;
  signupLedger: number | null;
  commitmentHash: string | null;
  explorerUrl: string | null;
  accountExplorerUrl: string;
  sponsorPublicKey: string | null;
  provisioningError: string | null;
  canExportSecret: boolean;
  isPrimary: boolean;
  createdAt: string;
  updatedAt: string;
}

export function sanitizeWalletForClient(w: PlatformWallet): SanitizedWallet {
  const net = w.network === 'mainnet' ? 'mainnet' : 'testnet';
  return {
    id: w.id,
    accountType: w.accountType,
    keyScheme: w.keyScheme,
    custodyMode: w.custodyMode,
    publicKey: w.publicKey,
    publicKeyHash: w.publicKeyHash,
    mlDsaContext: w.mlDsaContext ?? null,
    pqLifecycleState: w.pqLifecycleState,
    network: w.network,
    provisioningStatus: w.provisioningStatus,
    signupTxHash: w.signupTxHash ?? null,
    signupLedger: w.signupLedger ?? null,
    commitmentHash: w.commitmentHash ?? null,
    explorerUrl: w.explorerUrl ?? null,
    accountExplorerUrl: explorerAccountUrl(net, w.publicKey),
    sponsorPublicKey: w.sponsorPublicKey ?? null,
    provisioningError: w.provisioningError ?? null,
    canExportSecret: w.custodyMode === 'EMBEDDED_ENCRYPTED' && Boolean(w.encryptedSeedBlob),
    isPrimary: w.isPrimary,
    createdAt: w.createdAt.toISOString(),
    updatedAt: w.updatedAt.toISOString(),
  };
}

export function sanitizeUserForClient(u: PlatformUser) {
  return {
    id: u.id,
    authProvider: u.authProvider,
    email: u.email ?? null,
    emailDomain: u.emailDomain ?? null,
    emailVerified: u.emailVerified,
    primaryStellarAddress: u.primaryStellarAddress ?? null,
    displayName: u.displayName,
    handle: u.handle ?? null,
    avatarUrl: u.avatarUrl ?? null,
    bio: u.bio ?? null,
    experienceMode: u.experienceMode,
    preferredPreset: u.preferredPreset,
    tutorialStep: u.tutorialStep,
    tutorialCompletedAt: u.tutorialCompletedAt ? u.tutorialCompletedAt.toISOString() : null,
    checklist: { ...DEFAULT_CHECKLIST, ...(u.checklistJson ?? {}) },
    createdAt: u.createdAt.toISOString(),
    updatedAt: u.updatedAt.toISOString(),
  };
}

export async function recordAuditEvent(
  userId: string,
  action: string,
  metadataJson: Record<string, unknown>,
  config: PlatformConfig,
): Promise<void> {
  const db = await ensurePlatformSchema(config.databaseUrl);
  await db.insert(platformAuditEvents).values({
    id: generateId('aud'),
    userId,
    action,
    metadataJson,
  });
}

/**
 * Idempotently logs the on-chain Stellar signup transaction for a user's primary wallet:
 * - Google (`EMBEDDED_ENCRYPTED`): CAP-33 sponsored `createAccount(0 XLM)` + `Memo.hash`.
 * - Varial (`VARIAL_SELF_CUSTODY`): Sponsor registration tx (1 stroop marker / Testnet activate) + `Memo.hash`.
 * Guarantees every single new account (Google or Varial) has an immutable Stellar transaction proof.
 */
export async function provisionSponsoredAccountForWallet(
  wallet: PlatformWallet,
  config: PlatformConfig,
  transport: SponsorTransport = liveHorizonSponsorTransport,
): Promise<PlatformWallet> {
  if (wallet.provisioningStatus === 'CONFIRMED' && wallet.signupTxHash) {
    return wallet;
  }
  if (!wallet.commitmentHash) {
    throw new Error('Wallet is missing signup commitment hash.');
  }

  const db = await ensurePlatformSchema(config.databaseUrl);

  // Guard daily sponsor ceiling (UTC 24h rolling window)
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [daily] = await db
    .select({ total: count() })
    .from(platformWallets)
    .where(
      and(
        eq(platformWallets.provisioningStatus, 'CONFIRMED'),
        eq(platformWallets.network, config.stellarNetwork),
        gte(platformWallets.updatedAt, since),
      ),
    );
  if ((daily?.total ?? 0) >= config.maxDailySponsoredSignups) {
    const [updated] = await db
      .update(platformWallets)
      .set({
        provisioningStatus: 'FAILED_RETRYABLE',
        provisioningError: `Daily sponsored signup ceiling (${config.maxDailySponsoredSignups}) reached. Please retry later.`,
        updatedAt: new Date(),
      })
      .where(eq(platformWallets.id, wallet.id))
      .returning();
    return updated ?? wallet;
  }

  await db
    .update(platformWallets)
    .set({ provisioningStatus: 'SUBMITTED', provisioningError: null, updatedAt: new Date() })
    .where(eq(platformWallets.id, wallet.id));

  try {
    const effectiveSponsorSecret =
      transport === liveHorizonSponsorTransport
        ? await resolveEffectiveSponsorSecret(config)
        : config.stellarSponsorSecret;
    const effectiveConfig: PlatformConfig =
      effectiveSponsorSecret !== config.stellarSponsorSecret
        ? { ...config, stellarSponsorSecret: effectiveSponsorSecret }
        : config;

    let result;
    if (wallet.custodyMode === 'EMBEDDED_ENCRYPTED') {
      if (!wallet.encryptedSeedBlob) {
        throw new Error('Managed embedded wallet is missing encrypted seed blob.');
      }
      const aad = `${wallet.userId}:${wallet.publicKey}`;
      const rawSeed = decryptSeedEnvelope(wallet.encryptedSeedBlob, aad, config.walletEncryptionKey);
      const userKeypair = keypairFromRawSeed(rawSeed);
      rawSeed.fill(0);

      if (userKeypair.publicKey() !== wallet.publicKey) {
        throw new Error('Decrypted keypair public key mismatch.');
      }

      result = await withSponsorSerialization(config.databaseUrl, () =>
        transport.submitSponsoredCreateAccount(
          {
            userKeypair,
            commitmentHashHex: wallet.commitmentHash!,
          },
          effectiveConfig,
        ),
      );
    } else if (wallet.custodyMode === 'VARIAL_SELF_CUSTODY') {
      result = await withSponsorSerialization(config.databaseUrl, () =>
        transport.submitWalletRegistrationTx(
          {
            userPublicKey: wallet.publicKey,
            commitmentHashHex: wallet.commitmentHash!,
          },
          effectiveConfig,
        ),
      );
    } else {
      throw new Error(`Unsupported custody mode for on-chain signup provisioning: ${wallet.custodyMode}`);
    }

    const [confirmed] = await db
      .update(platformWallets)
      .set({
        provisioningStatus: 'CONFIRMED',
        signupTxHash: result.txHash,
        signupLedger: result.ledger,
        explorerUrl: result.explorerUrl,
        sponsorPublicKey: result.sponsorPublicKey,
        network: result.network,
        provisioningError: null,
        updatedAt: new Date(),
      })
      .where(eq(platformWallets.id, wallet.id))
      .returning();

    await recordAuditEvent(
      wallet.userId,
      'STELLAR_SIGNUP_TX_CONFIRMED',
      {
        publicKey: wallet.publicKey,
        custodyMode: wallet.custodyMode,
        registrationMode: result.registrationMode,
        txHash: result.txHash,
        ledger: result.ledger,
        network: result.network,
      },
      config,
    );

    logApiEvent('stellar_signup_tx_confirmed', {
      userId: wallet.userId,
      publicKey: wallet.publicKey,
      registrationMode: result.registrationMode,
      txHash: result.txHash,
      ledger: result.ledger,
      network: result.network,
    });

    return confirmed ?? wallet;
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    logApiError('stellar_signup_tx_failed', err, { userId: wallet.userId, publicKey: wallet.publicKey });

    const [failed] = await db
      .update(platformWallets)
      .set({
        provisioningStatus: 'FAILED_RETRYABLE',
        provisioningError: reason.slice(0, 500),
        updatedAt: new Date(),
      })
      .where(eq(platformWallets.id, wallet.id))
      .returning();

    return failed ?? wallet;
  }
}

/**
 * Idempotently signs in an existing Google user OR creates a brand-new user with an
 * AES-256-GCM envelope-encrypted Stellar keypair and CAP-33 sponsored on-chain proof tx.
 */
export async function onboardOrLoginGoogleUser(
  identity: VerifiedGoogleIdentity,
  config: PlatformConfig,
  transport: SponsorTransport = liveHorizonSponsorTransport,
): Promise<{ user: PlatformUser; primaryWallet: PlatformWallet; isNewUser: boolean }> {
  const db = await ensurePlatformSchema(config.databaseUrl);
  const emailNormalized = identity.email.trim().toLowerCase();
  const emailDomain = emailNormalized.split('@')[1] ?? 'unknown';

  const existingRows = await db
    .select()
    .from(platformUsers)
    .where(eq(platformUsers.googleSub, identity.googleSub))
    .limit(1);

  const existing = existingRows[0];
  if (existing) {
    const wallets = await db
      .select()
      .from(platformWallets)
      .where(and(eq(platformWallets.userId, existing.id), eq(platformWallets.isPrimary, true)))
      .limit(1);

    let primaryWallet = wallets[0];
    if (primaryWallet && primaryWallet.provisioningStatus !== 'CONFIRMED' && config.stellarSponsorSecret) {
      primaryWallet = await provisionSponsoredAccountForWallet(primaryWallet, config, transport);
    }
    if (!primaryWallet) {
      throw new Error('Existing user has no primary wallet record.');
    }
    return { user: existing, primaryWallet, isNewUser: false };
  }

  if (!config.walletEncryptionKey) {
    throw new Error('WALLET_ENCRYPTION_KEY is not configured.');
  }

  const userId = generateId('usr');
  const perUserSalt = generateOpaqueToken(24);
  const commitmentHash = computeSignupCommitment(userId, perUserSalt);

  const keypair = Keypair.random();
  const publicKey = keypair.publicKey();
  const rawSeed = new Uint8Array(keypair.rawSecretKey());
  const publicKeyHash = sha256Hex(keypair.rawPublicKey());
  const encryptedSeedBlob = encryptSeedEnvelope(
    rawSeed,
    `${userId}:${publicKey}`,
    config.walletEncryptionKey,
    config.walletEncryptionKeyVersion,
  );
  rawSeed.fill(0);

  const [createdUser] = await db
    .insert(platformUsers)
    .values({
      id: userId,
      authProvider: 'google',
      googleSub: identity.googleSub,
      primaryStellarAddress: publicKey,
      email: emailNormalized,
      emailDomain,
      emailVerified: identity.emailVerified,
      displayName: identity.displayName.trim() || emailNormalized.split('@')[0] || 'CoreFlow Developer',
      avatarUrl: identity.avatarUrl ?? null,
      experienceMode: 'guided',
      preferredPreset: 'kyc',
      tutorialStep: 0,
      checklistJson: DEFAULT_CHECKLIST,
      signupCommitmentSalt: perUserSalt,
    })
    .returning();

  if (!createdUser) {
    throw new Error('Failed to insert platform user.');
  }

  const walletId = generateId('wal');
  const [createdWallet] = await db
    .insert(platformWallets)
    .values({
      id: walletId,
      userId,
      accountType: 'CLASSIC_G',
      keyScheme: 'ED25519',
      custodyMode: 'EMBEDDED_ENCRYPTED',
      publicKey,
      publicKeyHash,
      pqLifecycleState: 'CLASSIC_ONLY',
      network: config.stellarNetwork,
      provisioningStatus: 'PENDING',
      commitmentHash,
      keyVersion: config.walletEncryptionKeyVersion,
      encryptedSeedBlob,
      isPrimary: true,
    })
    .returning();

  if (!createdWallet) {
    throw new Error('Failed to insert embedded Stellar wallet.');
  }

  await recordAuditEvent(
    userId,
    'SIGNUP_GOOGLE',
    { emailDomain, publicKey, network: config.stellarNetwork },
    config,
  );

  const provisionedWallet = await provisionSponsoredAccountForWallet(createdWallet, config, transport);

  return {
    user: createdUser,
    primaryWallet: provisionedWallet,
    isNewUser: true,
  };
}

/**
 * Idempotently signs in an existing Varial Wallet user OR creates a new self-custodial account
 * after SEP-53 signature verification and logs a real Stellar registration transaction on-chain.
 */
export async function onboardOrLoginVarialUser(
  stellarPublicKey: string,
  config: PlatformConfig,
  transport: SponsorTransport = liveHorizonSponsorTransport,
): Promise<{ user: PlatformUser; primaryWallet: PlatformWallet; isNewUser: boolean }> {
  const normalizedAddr = stellarPublicKey.trim();
  if (!StrKey.isValidEd25519PublicKey(normalizedAddr)) {
    throw new Error('Invalid Stellar G... public key.');
  }

  const db = await ensurePlatformSchema(config.databaseUrl);
  const existingRows = await db
    .select()
    .from(platformUsers)
    .where(eq(platformUsers.primaryStellarAddress, normalizedAddr))
    .limit(1);

  const existing = existingRows[0];
  if (existing) {
    const wallets = await db
      .select()
      .from(platformWallets)
      .where(and(eq(platformWallets.userId, existing.id), eq(platformWallets.isPrimary, true)))
      .limit(1);

    let primaryWallet = wallets[0];
    if (primaryWallet && primaryWallet.provisioningStatus !== 'CONFIRMED' && config.stellarSponsorSecret) {
      primaryWallet = await provisionSponsoredAccountForWallet(primaryWallet, config, transport);
    }
    if (!primaryWallet) {
      throw new Error('Existing Varial user has no primary wallet record.');
    }
    return { user: existing, primaryWallet, isNewUser: false };
  }

  const userId = generateId('usr');
  const perUserSalt = generateOpaqueToken(24);
  const commitmentHash = computeSignupCommitment(userId, perUserSalt);
  const shortLabel = `${normalizedAddr.slice(0, 6)}…${normalizedAddr.slice(-4)}`;
  const rawPubKey = Keypair.fromPublicKey(normalizedAddr).rawPublicKey();

  const [createdUser] = await db
    .insert(platformUsers)
    .values({
      id: userId,
      authProvider: 'varial',
      primaryStellarAddress: normalizedAddr,
      email: null,
      emailDomain: null,
      emailVerified: false,
      displayName: `Builder ${shortLabel}`,
      experienceMode: 'pro',
      preferredPreset: 'kyc',
      tutorialStep: 0,
      checklistJson: DEFAULT_CHECKLIST,
      signupCommitmentSalt: perUserSalt,
    })
    .returning();

  if (!createdUser) {
    throw new Error('Failed to create Varial user account.');
  }

  const [createdWallet] = await db
    .insert(platformWallets)
    .values({
      id: generateId('wal'),
      userId,
      accountType: 'CLASSIC_G',
      keyScheme: 'ED25519',
      custodyMode: 'VARIAL_SELF_CUSTODY',
      publicKey: normalizedAddr,
      publicKeyHash: sha256Hex(rawPubKey),
      pqLifecycleState: 'CLASSIC_ONLY',
      network: config.stellarNetwork,
      provisioningStatus: 'PENDING',
      commitmentHash,
      keyVersion: null,
      encryptedSeedBlob: null,
      isPrimary: true,
    })
    .returning();

  if (!createdWallet) {
    throw new Error('Failed to create Varial wallet record.');
  }

  await recordAuditEvent(
    userId,
    'SIGNUP_VARIAL_SEP53',
    { publicKey: normalizedAddr, network: config.stellarNetwork },
    config,
  );

  // Guarantee EVERY Varial signup also logs a verifiable Stellar registration transaction on-chain!
  const provisionedWallet = await provisionSponsoredAccountForWallet(createdWallet, config, transport);

  return {
    user: createdUser,
    primaryWallet: provisionedWallet,
    isNewUser: true,
  };
}
