/**
 * Idempotent DDL for CoreFlow platform onboarding tables (`platform_*`).
 * Completely isolated from the frozen legacy `prisma/` schema.
 */
export const PLATFORM_SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS platform_users (
    id TEXT PRIMARY KEY,
    auth_provider TEXT NOT NULL DEFAULT 'google',
    google_sub TEXT,
    primary_stellar_address TEXT,
    email TEXT,
    email_domain TEXT,
    email_verified BOOLEAN NOT NULL DEFAULT FALSE,
    display_name TEXT NOT NULL,
    handle TEXT,
    avatar_url TEXT,
    bio TEXT,
    experience_mode TEXT NOT NULL DEFAULT 'guided',
    preferred_preset TEXT NOT NULL DEFAULT 'kyc',
    tutorial_step INTEGER NOT NULL DEFAULT 0,
    tutorial_completed_at TIMESTAMPTZ,
    checklist_json JSONB NOT NULL DEFAULT '{"accountConnected":true,"viewedReceipt":false,"triedGuidedCompose":false,"ranAttackSim":false,"savedDraft":false,"exploredPq":false}'::jsonb,
    signup_commitment_salt TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `ALTER TABLE platform_users ADD COLUMN IF NOT EXISTS auth_provider TEXT NOT NULL DEFAULT 'google'`,
  `ALTER TABLE platform_users ADD COLUMN IF NOT EXISTS primary_stellar_address TEXT`,
  `ALTER TABLE platform_users ALTER COLUMN google_sub DROP NOT NULL`,
  `ALTER TABLE platform_users ALTER COLUMN email DROP NOT NULL`,
  `ALTER TABLE platform_users ALTER COLUMN email_domain DROP NOT NULL`,
  `CREATE UNIQUE INDEX IF NOT EXISTS platform_users_google_sub_idx ON platform_users (google_sub)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS platform_users_email_idx ON platform_users (email)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS platform_users_stellar_addr_idx ON platform_users (primary_stellar_address)`,

  `CREATE TABLE IF NOT EXISTS platform_auth_challenges (
    id TEXT PRIMARY KEY,
    stellar_address TEXT NOT NULL,
    nonce TEXT NOT NULL,
    message TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    consumed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS platform_auth_challenges_addr_idx ON platform_auth_challenges (stellar_address)`,
  `CREATE INDEX IF NOT EXISTS platform_auth_challenges_expires_idx ON platform_auth_challenges (expires_at)`,

  `CREATE TABLE IF NOT EXISTS platform_wallets (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES platform_users(id) ON DELETE CASCADE,
    account_type TEXT NOT NULL DEFAULT 'CLASSIC_G',
    key_scheme TEXT NOT NULL DEFAULT 'ED25519',
    custody_mode TEXT NOT NULL DEFAULT 'EMBEDDED_ENCRYPTED',
    public_key TEXT NOT NULL,
    public_key_hash TEXT NOT NULL,
    ml_dsa_context TEXT,
    pq_lifecycle_state TEXT NOT NULL DEFAULT 'CLASSIC_ONLY',
    network TEXT NOT NULL DEFAULT 'testnet',
    provisioning_status TEXT NOT NULL DEFAULT 'PENDING',
    signup_tx_hash TEXT,
    signup_ledger INTEGER,
    commitment_hash TEXT,
    explorer_url TEXT,
    sponsor_public_key TEXT,
    provisioning_error TEXT,
    key_version TEXT,
    encrypted_seed_blob JSONB,
    is_primary BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS platform_wallets_user_id_idx ON platform_wallets (user_id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS platform_wallets_signup_tx_idx ON platform_wallets (signup_tx_hash)`,
  `CREATE INDEX IF NOT EXISTS platform_wallets_created_at_idx ON platform_wallets (created_at)`,

  `CREATE TABLE IF NOT EXISTS platform_sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES platform_users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL,
    user_agent TEXT,
    ip_prefix TEXT,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS platform_sessions_token_hash_idx ON platform_sessions (token_hash)`,
  `CREATE INDEX IF NOT EXISTS platform_sessions_user_id_idx ON platform_sessions (user_id)`,

  `CREATE TABLE IF NOT EXISTS platform_claim_drafts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES platform_users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    scenario_preset TEXT,
    claim_type_name TEXT NOT NULL,
    subject TEXT NOT NULL,
    payload TEXT NOT NULL,
    payload_encoding TEXT NOT NULL DEFAULT 'raw',
    replay_mode TEXT NOT NULL DEFAULT 'unique-id',
    contract_id TEXT NOT NULL,
    network TEXT NOT NULL DEFAULT 'testnet',
    lifetime_seconds INTEGER NOT NULL DEFAULT 900,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS platform_claim_drafts_user_id_idx ON platform_claim_drafts (user_id)`,

  `CREATE TABLE IF NOT EXISTS platform_audit_events (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES platform_users(id) ON DELETE CASCADE,
    action TEXT NOT NULL,
    metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS platform_audit_events_user_id_idx ON platform_audit_events (user_id)`,

  `CREATE TABLE IF NOT EXISTS platform_system_config (
    key TEXT PRIMARY KEY,
    value_json JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,

  `CREATE TABLE IF NOT EXISTS platform_sponsored_signups (
    id TEXT PRIMARY KEY,
    network TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS platform_sponsored_signups_created_at_idx ON platform_sponsored_signups (created_at)`,
];
