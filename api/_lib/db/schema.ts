import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type { EncryptedSeedBlob } from '../crypto/envelope.js';

export type AuthProvider = 'google' | 'varial';
export type PlatformRole = 'USER' | 'AUDITOR' | 'ADMIN';
export type AccountStatus = 'ACTIVE' | 'SUSPENDED';
export type SecurityOutcome = 'ALLOWED' | 'DENIED' | 'FAILED';
export type ExperienceMode = 'guided' | 'pro';
export type ScenarioPreset = 'kyc' | 'settlement' | 'quote';
export type WalletAccountType = 'CLASSIC_G' | 'SOROBAN_SMART_C';
export type WalletKeyScheme = 'ED25519' | 'ML_DSA_65' | 'ML_DSA_87' | 'HYBRID_ED25519_ML_DSA';
export type WalletCustodyMode = 'EMBEDDED_ENCRYPTED' | 'VARIAL_SELF_CUSTODY' | 'EXTERNAL_LINKED' | 'CLIENT_SANDBOX_PQ';
export type PqLifecycleState = 'CLASSIC_ONLY' | 'PQ_SIGNER_ADDED' | 'PQ_TESTED' | 'PQ_ENFORCED';
export type ProvisioningStatus = 'PENDING' | 'SUBMITTED' | 'CONFIRMED' | 'FAILED_RETRYABLE' | 'EXTERNAL';

export interface ChecklistState {
  accountConnected: boolean;
  viewedReceipt: boolean;
  triedGuidedCompose: boolean;
  ranAttackSim: boolean;
  savedDraft: boolean;
  exploredPq: boolean;
}

export const DEFAULT_CHECKLIST: ChecklistState = {
  accountConnected: true,
  viewedReceipt: false,
  triedGuidedCompose: false,
  ranAttackSim: false,
  savedDraft: false,
  exploredPq: false,
};

export const platformUsers = pgTable(
  'platform_users',
  {
    id: text('id').primaryKey(),
    authProvider: text('auth_provider').$type<AuthProvider>().notNull().default('google'),
    googleSub: text('google_sub'),
    primaryStellarAddress: text('primary_stellar_address'),
    email: text('email'),
    emailDomain: text('email_domain'),
    emailVerified: boolean('email_verified').notNull().default(false),
    displayName: text('display_name').notNull(),
    handle: text('handle'),
    avatarUrl: text('avatar_url'),
    bio: text('bio'),
    experienceMode: text('experience_mode').$type<ExperienceMode>().notNull().default('guided'),
    preferredPreset: text('preferred_preset').$type<ScenarioPreset>().notNull().default('kyc'),
    tutorialStep: integer('tutorial_step').notNull().default(0),
    tutorialCompletedAt: timestamp('tutorial_completed_at', { withTimezone: true }),
    checklistJson: jsonb('checklist_json').$type<ChecklistState>().notNull().default(DEFAULT_CHECKLIST),
    signupCommitmentSalt: text('signup_commitment_salt').notNull(),
    role: text('role').$type<PlatformRole>().notNull().default('USER'),
    status: text('status').$type<AccountStatus>().notNull().default('ACTIVE'),
    /** For admins only. May name people, so it never goes into the security log. */
    statusReason: text('status_reason'),
    statusChangedAt: timestamp('status_changed_at', { withTimezone: true }),
    /** Random name for this account in the security log. Erasing the account erases the link. */
    auditRef: uuid('audit_ref').notNull().defaultRandom(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('platform_users_google_sub_idx').on(t.googleSub),
    uniqueIndex('platform_users_email_idx').on(t.email),
    uniqueIndex('platform_users_stellar_addr_idx').on(t.primaryStellarAddress),
    uniqueIndex('platform_users_audit_ref_idx').on(t.auditRef),
  ],
);

export type ChallengePurpose = 'login' | 'step_up' | 'link_address' | 'google_nonce';

export const platformAuthChallenges = pgTable(
  'platform_auth_challenges',
  {
    id: text('id').primaryKey(),
    stellarAddress: text('stellar_address').notNull(),
    nonce: text('nonce').notNull(),
    message: text('message').notNull(),
    purpose: text('purpose').$type<ChallengePurpose>().notNull().default('login'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('platform_auth_challenges_addr_idx').on(t.stellarAddress),
    index('platform_auth_challenges_expires_idx').on(t.expiresAt),
  ],
);

export const platformWallets = pgTable(
  'platform_wallets',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => platformUsers.id, { onDelete: 'cascade' }),
    accountType: text('account_type').$type<WalletAccountType>().notNull().default('CLASSIC_G'),
    keyScheme: text('key_scheme').$type<WalletKeyScheme>().notNull().default('ED25519'),
    custodyMode: text('custody_mode').$type<WalletCustodyMode>().notNull().default('EMBEDDED_ENCRYPTED'),
    publicKey: text('public_key').notNull(),
    publicKeyHash: text('public_key_hash').notNull(),
    mlDsaContext: text('ml_dsa_context'),
    pqLifecycleState: text('pq_lifecycle_state').$type<PqLifecycleState>().notNull().default('CLASSIC_ONLY'),
    network: text('network').notNull().default('testnet'),
    provisioningStatus: text('provisioning_status').$type<ProvisioningStatus>().notNull().default('PENDING'),
    signupTxHash: text('signup_tx_hash'),
    signupLedger: integer('signup_ledger'),
    commitmentHash: text('commitment_hash'),
    explorerUrl: text('explorer_url'),
    sponsorPublicKey: text('sponsor_public_key'),
    provisioningError: text('provisioning_error'),
    keyVersion: text('key_version'),
    encryptedSeedBlob: jsonb('encrypted_seed_blob').$type<EncryptedSeedBlob | null>(),
    /** The request that is setting this account up. A later request replaces it and takes over. */
    signupAttempt: text('signup_attempt'),
    /** This sign-up's place in the daily limit, until it is confirmed. */
    signupReservation: text('signup_reservation'),
    /** The signed sign-up transaction while it is not known whether it landed. */
    signupEnvelopeXdr: text('signup_envelope_xdr'),
    isPrimary: boolean('is_primary').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('platform_wallets_user_id_idx').on(t.userId),
    uniqueIndex('platform_wallets_signup_tx_idx').on(t.signupTxHash),
    index('platform_wallets_created_at_idx').on(t.createdAt),
  ],
);

export const platformSessions = pgTable(
  'platform_sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => platformUsers.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    userAgent: text('user_agent'),
    ipPrefix: text('ip_prefix'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
    /** When this person last proved who they are. Key export uses it up. */
    stepUpAt: timestamp('step_up_at', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('platform_sessions_token_hash_idx').on(t.tokenHash),
    index('platform_sessions_user_id_idx').on(t.userId),
  ],
);

export const platformClaimDrafts = pgTable(
  'platform_claim_drafts',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => platformUsers.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    scenarioPreset: text('scenario_preset'),
    claimTypeName: text('claim_type_name').notNull(),
    subject: text('subject').notNull(),
    payload: text('payload').notNull(),
    payloadEncoding: text('payload_encoding').notNull().default('raw'),
    replayMode: text('replay_mode').notNull().default('unique-id'),
    contractId: text('contract_id').notNull(),
    network: text('network').notNull().default('testnet'),
    lifetimeSeconds: integer('lifetime_seconds').notNull().default(900),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('platform_claim_drafts_user_id_idx').on(t.userId)],
);

export const platformAuditEvents = pgTable(
  'platform_audit_events',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => platformUsers.id, { onDelete: 'cascade' }),
    action: text('action').notNull(),
    metadataJson: jsonb('metadata_json').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('platform_audit_events_user_id_idx').on(t.userId)],
);

/**
 * Security log, kept after an account is erased. Accounts appear only as their random `auditRef`.
 * For reading: write through `recordSecurityEvent` or the database functions in migrate-sql.ts.
 */
export const platformSecurityEvents = pgTable('platform_security_events', {
  seq: bigint('seq', { mode: 'number' }).primaryKey(),
  occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull(),
  action: text('action').notNull(),
  outcome: text('outcome').$type<SecurityOutcome>().notNull(),
  actorRef: uuid('actor_ref'),
  actorRole: text('actor_role'),
  targetRef: uuid('target_ref'),
  requestId: text('request_id').notNull(),
  metadata: jsonb('metadata').$type<Record<string, string | number | boolean>>().notNull(),
  prevHash: text('prev_hash').notNull(),
  hash: text('hash').notNull(),
});

export const platformSystemConfig = pgTable('platform_system_config', {
  key: text('key').primaryKey(),
  valueJson: jsonb('value_json').$type<Record<string, unknown>>().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * One row per place taken in the daily limit, kept after the account is deleted so that deleting accounts
 * cannot reset the daily ceiling. It deliberately holds nothing that points to a person.
 */
export const platformSponsoredSignups = pgTable(
  'platform_sponsored_signups',
  {
    id: text('id').primaryKey(),
    network: text('network').notNull(),
    lane: text('lane').$type<'google' | 'varial'>().notNull().default('google'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('platform_sponsored_signups_created_at_idx').on(t.createdAt)],
);

export type PlatformUser = typeof platformUsers.$inferSelect;
export type PlatformWallet = typeof platformWallets.$inferSelect;
export type PlatformSession = typeof platformSessions.$inferSelect;
export type PlatformClaimDraft = typeof platformClaimDrafts.$inferSelect;
export type PlatformAuditEvent = typeof platformAuditEvents.$inferSelect;
export type PlatformAuthChallenge = typeof platformAuthChallenges.$inferSelect;
export type PlatformSystemConfigRow = typeof platformSystemConfig.$inferSelect;

/** Request counts per period. `bucket` holds a limit name and a keyed hash, never an address or user ID. */
export const platformRateLimits = pgTable(
  'platform_rate_limits',
  {
    bucket: text('bucket').notNull(),
    windowStart: timestamp('window_start', { withTimezone: true }).notNull(),
    hits: integer('hits').notNull().default(1),
  },
  (t) => [
    primaryKey({ columns: [t.bucket, t.windowStart] }),
    index('platform_rate_limits_window_idx').on(t.windowStart),
  ],
);

/** Work that only one server may do at a time. A lock expires, so a stopped server cannot block others for long. */
export const platformLocks = pgTable('platform_locks', {
  name: text('name').primaryKey(),
  holder: text('holder').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});
