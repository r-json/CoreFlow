import { randomUUID } from 'node:crypto';
import { Keypair, StrKey } from '@stellar/stellar-sdk';
import { and, count, eq, gte, inArray, lt, ne, or } from 'drizzle-orm';
import { recordSecurityEvent } from '../audit.js';
import { explorerAccountUrl, type PlatformConfig } from '../config.js';
import {
  computeSignupCommitment,
  encryptSeedEnvelope,
  generateId,
  generateOpaqueToken,
  sha256Hex,
} from '../crypto/envelope.js';
import { openWalletSeed } from '../crypto/wallet-key.js';
import { ensurePlatformSchema, withSponsorSerialization } from '../db/client.js';
import {
  DEFAULT_CHECKLIST,
  platformAuditEvents,
  platformSponsoredSignups,
  platformUsers,
  platformWallets,
  type PlatformUser,
  type PlatformWallet,
} from '../db/schema.js';
import { logApiError, logApiEvent, redactDbParams } from '../http.js';
import { countHit, overLimit, RATE_LIMITED_MESSAGE } from '../rate-limit.js';
import {
  keypairFromRawSeed,
  liveHorizonSponsorTransport,
  resolveEffectiveSponsorSecret,
  type SponsorTransport,
} from '../stellar/sponsor.js';
import { bootstrapAdmin } from './access.js';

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
 * How long a SUBMITTED wallet is left to the request that claimed it. Signup transactions expire
 * after 60 seconds, so past this window the earlier attempt has either landed or never will.
 */
const SUBMISSION_LEASE_MS = 2 * 60 * 1000;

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

  // Claim the wallet atomically so that parallel sign-ins or retries submit only one transaction.
  const [claimed] = await db
    .update(platformWallets)
    .set({ provisioningStatus: 'SUBMITTED', provisioningError: null, updatedAt: new Date() })
    .where(
      and(
        eq(platformWallets.id, wallet.id),
        or(
          inArray(platformWallets.provisioningStatus, ['PENDING', 'FAILED_RETRYABLE']),
          and(
            eq(platformWallets.provisioningStatus, 'SUBMITTED'),
            lt(platformWallets.updatedAt, new Date(Date.now() - SUBMISSION_LEASE_MS)),
          ),
        ),
      ),
    )
    .returning();
  if (!claimed) {
    const [current] = await db.select().from(platformWallets).where(eq(platformWallets.id, wallet.id)).limit(1);
    return current ?? wallet;
  }

  // Guard daily sponsor ceiling (rolling 24h window). Counted separately from wallets, which
  // disappear when an account is deleted.
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [daily] = await db
    .select({ total: count() })
    .from(platformSponsoredSignups)
    .where(
      and(
        eq(platformSponsoredSignups.network, config.stellarNetwork),
        gte(platformSponsoredSignups.createdAt, since),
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

  try {
    const effectiveSponsorSecret =
      transport === liveHorizonSponsorTransport
        ? await resolveEffectiveSponsorSecret(config)
        : config.stellarSponsorSecret;
    const effectiveConfig: PlatformConfig =
      effectiveSponsorSecret !== config.stellarSponsorSecret
        ? { ...config, stellarSponsorSecret: effectiveSponsorSecret }
        : config;

    // An earlier attempt can have landed even though its response never reached us.
    const recovered =
      wallet.provisioningStatus === 'PENDING'
        ? null
        : await transport.findExistingRegistration?.(
            { userPublicKey: wallet.publicKey, commitmentHashHex: wallet.commitmentHash },
            effectiveConfig,
          );

    let result;
    if (recovered) {
      result = recovered;
    } else if (wallet.custodyMode === 'EMBEDDED_ENCRYPTED') {
      if (!wallet.encryptedSeedBlob) {
        throw new Error('Managed embedded wallet is missing encrypted seed blob.');
      }
      const aad = `${wallet.userId}:${wallet.publicKey}`;
      const rawSeed = openWalletSeed(wallet.encryptedSeedBlob, aad, config);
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

    await db.insert(platformSponsoredSignups).values({ id: generateId('sps'), network: result.network });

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
    const reason = redactDbParams(err instanceof Error ? err.message : String(err));
    logApiError('stellar_signup_tx_failed', err, { userId: wallet.userId, publicKey: wallet.publicKey });

    const [failed] = await db
      .update(platformWallets)
      .set({
        provisioningStatus: 'FAILED_RETRYABLE',
        provisioningError: reason.slice(0, 500),
        updatedAt: new Date(),
      })
      .where(and(eq(platformWallets.id, wallet.id), ne(platformWallets.provisioningStatus, 'CONFIRMED')))
      .returning();

    return failed ?? wallet;
  }
}

/** A sign-in failure whose message is safe to show to the person signing in. */
export class OnboardingError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    message: string,
    /** Seconds to wait, when the refusal is a rate limit. */
    readonly retryAfter?: number,
  ) {
    super(message);
    this.name = 'OnboardingError';
  }
}

/**
 * Returns the user's primary wallet, creating it if it is missing.
 *
 * The user and wallet rows are separate writes (neon-http has no interactive transactions), so a
 * crash between them leaves a user without a wallet. The id is derived from the user id, so
 * concurrent callers converge on one row instead of creating two.
 */
async function ensurePrimaryWallet(
  user: PlatformUser,
  config: PlatformConfig,
): Promise<{ user: PlatformUser; wallet: PlatformWallet }> {
  const db = await ensurePlatformSchema(config.databaseUrl);
  const findPrimary = async () => {
    const rows = await db
      .select()
      .from(platformWallets)
      .where(and(eq(platformWallets.userId, user.id), eq(platformWallets.isPrimary, true)))
      .limit(1);
    return rows[0];
  };

  let wallet = await findPrimary();
  if (!wallet) {
    const base = {
      id: `wal_${sha256Hex(`primary:${user.id}`).slice(0, 24)}`,
      userId: user.id,
      accountType: 'CLASSIC_G' as const,
      keyScheme: 'ED25519' as const,
      pqLifecycleState: 'CLASSIC_ONLY' as const,
      network: config.stellarNetwork,
      provisioningStatus: 'PENDING' as const,
      commitmentHash: computeSignupCommitment(user.id, user.signupCommitmentSalt),
      isPrimary: true,
    };

    if (user.authProvider === 'varial') {
      const address = user.primaryStellarAddress;
      if (!address) throw new Error('Varial user has no Stellar address.');
      await db
        .insert(platformWallets)
        .values({
          ...base,
          custodyMode: 'VARIAL_SELF_CUSTODY',
          publicKey: address,
          publicKeyHash: sha256Hex(Keypair.fromPublicKey(address).rawPublicKey()),
        })
        .onConflictDoNothing();
    } else {
      const keypair = Keypair.random();
      const publicKey = keypair.publicKey();
      const rawSeed = new Uint8Array(keypair.rawSecretKey());
      const encryptedSeedBlob = encryptSeedEnvelope(
        rawSeed,
        `${user.id}:${publicKey}`,
        config.walletEncryptionKey,
        config.walletEncryptionKeyVersion,
      );
      rawSeed.fill(0);
      await db
        .insert(platformWallets)
        .values({
          ...base,
          custodyMode: 'EMBEDDED_ENCRYPTED',
          publicKey,
          publicKeyHash: sha256Hex(keypair.rawPublicKey()),
          keyVersion: config.walletEncryptionKeyVersion,
          encryptedSeedBlob,
        })
        .onConflictDoNothing();
    }

    wallet = await findPrimary();
    if (!wallet) throw new Error('Failed to create primary Stellar wallet.');
  }

  if (user.primaryStellarAddress === wallet.publicKey) return { user, wallet };
  const [updated] = await db
    .update(platformUsers)
    .set({ primaryStellarAddress: wallet.publicKey, updatedAt: new Date() })
    .where(eq(platformUsers.id, user.id))
    .returning();
  return { user: updated ?? user, wallet };
}

/** Suspended accounts stop here, before any wallet work or sponsor spending. */
async function refuseSuspended(user: PlatformUser, requestId: string, config: PlatformConfig): Promise<void> {
  if (user.status === 'ACTIVE') return;
  // Once an hour is enough to show it happened, and trying again cannot fill the log.
  const { hits } = await countHit('refused_sign_in_log', user.id, config);
  if (hits === 1) await recordSecurityEvent(
    {
      action: 'sign_in.refused',
      outcome: 'DENIED',
      actor: user,
      target: user,
      requestId,
      metadata: { reason: 'suspended' },
    },
    config,
  );
  throw new OnboardingError('ACCOUNT_SUSPENDED', 403, 'This account is suspended.');
}

/** Each new account spends sponsor funds, so one network can only open so many an hour. */
async function limitNewAccounts(network: string | undefined, config: PlatformConfig): Promise<void> {
  if (!network) return;
  const retryAfter = await overLimit('new_account', network, config);
  if (retryAfter !== null) throw new OnboardingError('RATE_LIMITED', 429, RATE_LIMITED_MESSAGE, retryAfter);
}

/** Shared tail of every sign-in: one primary wallet, with its signup transaction (re)tried. */
async function completeSignIn(
  signedInUser: PlatformUser,
  isNewUser: boolean,
  config: PlatformConfig,
  transport: SponsorTransport,
): Promise<{ user: PlatformUser; primaryWallet: PlatformWallet; isNewUser: boolean }> {
  const { user, wallet } = await ensurePrimaryWallet(signedInUser, config);
  if (isNewUser) {
    await recordAuditEvent(
      user.id,
      user.authProvider === 'varial' ? 'SIGNUP_VARIAL_SEP53' : 'SIGNUP_GOOGLE',
      {
        ...(user.emailDomain ? { emailDomain: user.emailDomain } : {}),
        publicKey: wallet.publicKey,
        network: config.stellarNetwork,
      },
      config,
    );
  }
  const canSponsor = Boolean(config.stellarSponsorSecret) || config.autoTestnetSponsorEnabled;
  const primaryWallet =
    isNewUser || canSponsor ? await provisionSponsoredAccountForWallet(wallet, config, transport) : wallet;
  return { user, primaryWallet, isNewUser };
}

/**
 * Idempotently signs in an existing Google user OR creates a brand-new user with an
 * AES-256-GCM envelope-encrypted Stellar keypair and CAP-33 sponsored on-chain proof tx.
 */
export async function onboardOrLoginGoogleUser(
  identity: VerifiedGoogleIdentity,
  config: PlatformConfig,
  transport: SponsorTransport = liveHorizonSponsorTransport,
  requestId: string = randomUUID(),
  network?: string,
): Promise<{ user: PlatformUser; primaryWallet: PlatformWallet; isNewUser: boolean }> {
  const db = await ensurePlatformSchema(config.databaseUrl);
  const findUser = async () => {
    const rows = await db
      .select()
      .from(platformUsers)
      .where(eq(platformUsers.googleSub, identity.googleSub))
      .limit(1);
    return rows[0];
  };

  const emailNormalized = identity.email.trim().toLowerCase();
  const finish = async (user: PlatformUser, isNewUser: boolean) => {
    await refuseSuspended(user, requestId, config);
    // Judged by the address Google verified for this sign-in, not one saved earlier.
    const listed = identity.emailVerified && config.adminProofEmails.includes(emailNormalized);
    const promoted = listed && user.role !== 'ADMIN' && (await bootstrapAdmin(user.id, requestId, config));
    return completeSignIn(promoted ? { ...user, role: 'ADMIN' } : user, isNewUser, config, transport);
  };

  const existing = await findUser();
  if (existing) return finish(existing, false);

  if (!config.walletEncryptionKey) {
    throw new Error('WALLET_ENCRYPTION_KEY is not configured.');
  }
  await limitNewAccounts(network, config);

  const [created] = await db
    .insert(platformUsers)
    .values({
      id: generateId('usr'),
      authProvider: 'google',
      googleSub: identity.googleSub,
      email: emailNormalized,
      emailDomain: emailNormalized.split('@')[1] ?? 'unknown',
      emailVerified: identity.emailVerified,
      displayName: identity.displayName.trim() || emailNormalized.split('@')[0] || 'CoreFlow Developer',
      avatarUrl: identity.avatarUrl ?? null,
      experienceMode: 'guided',
      preferredPreset: 'kyc',
      tutorialStep: 0,
      checklistJson: DEFAULT_CHECKLIST,
      signupCommitmentSalt: generateOpaqueToken(24),
    })
    .onConflictDoNothing()
    .returning();
  if (created) return finish(created, true);

  // Nothing inserted: either a simultaneous sign-in won the race, or another Google account has
  // this email. The two are never merged, because an email address alone does not prove ownership.
  const winner = await findUser();
  if (winner) return finish(winner, false);
  throw new OnboardingError(
    'EMAIL_ALREADY_REGISTERED',
    409,
    'This email already belongs to another CoreFlow account. Sign in with the Google account you used before.',
  );
}

/**
 * Idempotently signs in an existing Varial Wallet user OR creates a new self-custodial account
 * after SEP-53 signature verification and logs a real Stellar registration transaction on-chain.
 *
 * An address that belongs to a Google account is refused: that account signs in with Google, and
 * holding its wallet key is not proof of being its owner.
 */
export async function onboardOrLoginVarialUser(
  stellarPublicKey: string,
  config: PlatformConfig,
  transport: SponsorTransport = liveHorizonSponsorTransport,
  requestId: string = randomUUID(),
  network?: string,
): Promise<{ user: PlatformUser; primaryWallet: PlatformWallet; isNewUser: boolean }> {
  const normalizedAddr = stellarPublicKey.trim();
  if (!StrKey.isValidEd25519PublicKey(normalizedAddr)) {
    throw new Error('Invalid Stellar G... public key.');
  }

  const db = await ensurePlatformSchema(config.databaseUrl);
  const findUser = async () => {
    const [embeddedWallet] = await db
      .select({ id: platformWallets.id })
      .from(platformWallets)
      .where(
        and(eq(platformWallets.publicKey, normalizedAddr), eq(platformWallets.custodyMode, 'EMBEDDED_ENCRYPTED')),
      )
      .limit(1);
    const [user] = await db
      .select()
      .from(platformUsers)
      .where(eq(platformUsers.primaryStellarAddress, normalizedAddr))
      .limit(1);
    if (embeddedWallet || (user && user.authProvider !== 'varial')) {
      throw new OnboardingError(
        'ADDRESS_USES_GOOGLE_SIGN_IN',
        409,
        'This address belongs to an account that signs in with Google.',
      );
    }
    if (user) await refuseSuspended(user, requestId, config);
    return user;
  };

  const existing = await findUser();
  if (existing) return completeSignIn(existing, false, config, transport);
  await limitNewAccounts(network, config);

  const [created] = await db
    .insert(platformUsers)
    .values({
      id: generateId('usr'),
      authProvider: 'varial',
      primaryStellarAddress: normalizedAddr,
      email: null,
      emailDomain: null,
      emailVerified: false,
      displayName: `Builder ${normalizedAddr.slice(0, 6)}…${normalizedAddr.slice(-4)}`,
      experienceMode: 'pro',
      preferredPreset: 'kyc',
      tutorialStep: 0,
      checklistJson: DEFAULT_CHECKLIST,
      signupCommitmentSalt: generateOpaqueToken(24),
    })
    .onConflictDoNothing()
    .returning();
  if (created) return completeSignIn(created, true, config, transport);

  const winner = await findUser();
  if (!winner) throw new Error('Failed to create Varial user account.');
  return completeSignIn(winner, false, config, transport);
}
