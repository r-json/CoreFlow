import { createHash } from 'node:crypto';

/**
 * Numbered changes to the CoreFlow `platform_*` tables, applied once each, in order.
 * Completely isolated from the frozen legacy `prisma/` schema.
 *
 * Rules: only add, never drop or rename, so the previous release keeps working after a rollback.
 * Once a change has been pushed, never edit it, because a database may already have run it. Add
 * the next number instead. Servers refuse to start against a database that ran a different text.
 */
export interface PlatformMigration {
  id: number;
  name: string;
  statements: string[];
}

/** Change 1: every table from before versioning. Safe to run on a database that has them. */
const BASELINE: string[] = [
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

/**
 * Change 2: roles, account status and the security log.
 *
 * Production talks to Neon over HTTP, one statement per transaction. Anything that must check,
 * change and record as one step is therefore a database function. Each takes a lock first, and
 * every query after the lock sees what earlier holders committed.
 */
const ROLES_AND_SECURITY_LOG: string[] = [
  `ALTER TABLE platform_users
    ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'USER'
      CONSTRAINT platform_users_role_check CHECK (role IN ('USER', 'AUDITOR', 'ADMIN')),
    ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'ACTIVE'
      CONSTRAINT platform_users_status_check CHECK (status IN ('ACTIVE', 'SUSPENDED')),
    ADD COLUMN IF NOT EXISTS status_reason TEXT,
    ADD COLUMN IF NOT EXISTS status_changed_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS audit_ref UUID NOT NULL DEFAULT gen_random_uuid()`,
  `CREATE UNIQUE INDEX IF NOT EXISTS platform_users_audit_ref_idx ON platform_users (audit_ref)`,

  // No foreign key to platform_users: these records stay when the account is erased.
  `CREATE TABLE IF NOT EXISTS platform_security_events (
    seq BIGINT PRIMARY KEY,
    occurred_at TIMESTAMPTZ NOT NULL,
    action TEXT NOT NULL,
    outcome TEXT NOT NULL CHECK (outcome IN ('ALLOWED', 'DENIED', 'FAILED')),
    actor_ref UUID,
    actor_role TEXT,
    target_ref UUID,
    request_id TEXT NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    prev_hash TEXT NOT NULL,
    hash TEXT NOT NULL
  )`,
  `CREATE OR REPLACE FUNCTION platform_security_event_hash(e platform_security_events) RETURNS TEXT
  LANGUAGE sql STABLE AS $fn$
    SELECT encode(sha256(convert_to(jsonb_build_array(
      e.prev_hash, e.seq, to_char(e.occurred_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'),
      e.action, e.outcome, e.actor_ref, e.actor_role, e.target_ref, e.request_id, e.metadata
    )::text, 'UTF8')), 'hex')
  $fn$`,
  // The database numbers, dates and links each record, so writers cannot choose those values.
  `CREATE OR REPLACE FUNCTION platform_security_events_append() RETURNS TRIGGER
  LANGUAGE plpgsql AS $fn$
  DECLARE
    last platform_security_events;
  BEGIN
    PERFORM pg_advisory_xact_lock(hashtext('coreflow_security_log_v1'));
    SELECT * INTO last FROM platform_security_events ORDER BY seq DESC LIMIT 1;
    NEW.seq := COALESCE(last.seq, 0) + 1;
    NEW.occurred_at := clock_timestamp();
    NEW.prev_hash := COALESCE(last.hash, repeat('0', 64));
    NEW.hash := platform_security_event_hash(NEW);
    RETURN NEW;
  END
  $fn$`,
  `CREATE OR REPLACE FUNCTION platform_security_events_refuse() RETURNS TRIGGER
  LANGUAGE plpgsql AS $fn$
  BEGIN
    RAISE EXCEPTION 'platform_security_events only accepts new records';
  END
  $fn$`,
  `CREATE OR REPLACE TRIGGER platform_security_events_append BEFORE INSERT ON platform_security_events
    FOR EACH ROW EXECUTE FUNCTION platform_security_events_append()`,
  `CREATE OR REPLACE TRIGGER platform_security_events_refuse BEFORE UPDATE OR DELETE OR TRUNCATE
    ON platform_security_events FOR EACH STATEMENT EXECUTE FUNCTION platform_security_events_refuse()`,

  // Makes a listed person the first admin. Does nothing while any active admin exists.
  `CREATE OR REPLACE FUNCTION platform_bootstrap_admin(p_user TEXT, p_request_id TEXT) RETURNS BOOLEAN
  LANGUAGE plpgsql AS $fn$
  DECLARE
    target platform_users;
  BEGIN
    PERFORM pg_advisory_xact_lock(hashtext('coreflow_account_access_v1'));
    IF EXISTS (SELECT 1 FROM platform_users WHERE role = 'ADMIN' AND status = 'ACTIVE') THEN
      RETURN FALSE;
    END IF;
    UPDATE platform_users SET role = 'ADMIN', updated_at = NOW()
      WHERE id = p_user AND status = 'ACTIVE' AND auth_provider = 'google'
      RETURNING * INTO target;
    IF target.id IS NULL THEN
      RETURN FALSE;
    END IF;
    INSERT INTO platform_security_events (action, outcome, actor_ref, actor_role, target_ref, request_id)
      VALUES ('admin.bootstrapped', 'ALLOWED', target.audit_ref, target.role, target.audit_ref, p_request_id);
    RETURN TRUE;
  END
  $fn$`,

  // Changes a role or a status. The caller must be an active admin once the lock is held, and can
  // never be the target, so the caller always remains as an active admin.
  `CREATE OR REPLACE FUNCTION platform_change_account_access(
    p_actor TEXT, p_target TEXT, p_role TEXT, p_status TEXT, p_reason TEXT, p_request_id TEXT
  ) RETURNS TEXT
  LANGUAGE plpgsql AS $fn$
  DECLARE
    actor platform_users;
    target platform_users;
    event_action TEXT := CASE WHEN p_role IS NOT NULL THEN 'account.role_changed' ELSE 'account.status_changed' END;
    old_value TEXT;
    new_value TEXT := COALESCE(p_role, p_status);
    result TEXT := 'CHANGED';
  BEGIN
    IF num_nonnulls(p_role, p_status) <> 1 THEN
      RAISE EXCEPTION 'change exactly one of role and status';
    END IF;
    PERFORM pg_advisory_xact_lock(hashtext('coreflow_account_access_v1'));
    SELECT * INTO actor FROM platform_users WHERE id = p_actor AND role = 'ADMIN' AND status = 'ACTIVE';
    IF actor.id IS NULL THEN
      RETURN 'NOT_ALLOWED';
    END IF;
    SELECT * INTO target FROM platform_users WHERE id = p_target FOR UPDATE;
    IF target.id IS NULL THEN
      RETURN 'NOT_FOUND';
    END IF;
    old_value := CASE WHEN p_role IS NOT NULL THEN target.role ELSE target.status END;
    IF target.id = actor.id THEN
      result := 'SELF';
    ELSIF old_value = new_value THEN
      RETURN 'UNCHANGED';
    ELSIF p_role IS NOT NULL THEN
      UPDATE platform_users SET role = p_role, updated_at = NOW() WHERE id = target.id;
    ELSE
      UPDATE platform_users SET status = p_status, status_changed_at = NOW(), updated_at = NOW(),
        status_reason = CASE WHEN p_status = 'SUSPENDED' THEN p_reason END
        WHERE id = target.id;
      IF p_status = 'SUSPENDED' THEN
        UPDATE platform_sessions SET revoked_at = NOW() WHERE user_id = target.id AND revoked_at IS NULL;
      END IF;
    END IF;
    INSERT INTO platform_security_events
      (action, outcome, actor_ref, actor_role, target_ref, request_id, metadata)
      VALUES (event_action, CASE WHEN result = 'SELF' THEN 'DENIED' ELSE 'ALLOWED' END, actor.audit_ref,
        actor.role, target.audit_ref, p_request_id, jsonb_build_object('from', old_value, 'to', new_value));
    RETURN result;
  END
  $fn$`,

  // Erases an account and records it, or does neither. Keeps the only active admin.
  `CREATE OR REPLACE FUNCTION platform_erase_account(p_user TEXT, p_request_id TEXT) RETURNS TEXT
  LANGUAGE plpgsql AS $fn$
  DECLARE
    target platform_users;
    result TEXT := 'ERASED';
  BEGIN
    PERFORM pg_advisory_xact_lock(hashtext('coreflow_account_access_v1'));
    SELECT * INTO target FROM platform_users WHERE id = p_user FOR UPDATE;
    IF target.id IS NULL THEN
      RETURN 'NOT_FOUND';
    END IF;
    IF target.role = 'ADMIN' AND target.status = 'ACTIVE' AND NOT EXISTS (
      SELECT 1 FROM platform_users WHERE role = 'ADMIN' AND status = 'ACTIVE' AND id <> target.id
    ) THEN
      result := 'LAST_ADMIN';
    ELSE
      -- Overwrite the encrypted keys before the rows go.
      UPDATE platform_wallets SET encrypted_seed_blob = NULL, key_version = NULL WHERE user_id = target.id;
      DELETE FROM platform_users WHERE id = target.id;
    END IF;
    INSERT INTO platform_security_events (action, outcome, actor_ref, actor_role, target_ref, request_id)
      VALUES ('account.erased', CASE WHEN result = 'ERASED' THEN 'ALLOWED' ELSE 'DENIED' END,
        target.audit_ref, target.role, target.audit_ref, p_request_id);
    RETURN result;
  END
  $fn$`,
];

const FRESH_SIGN_IN_AND_RATE_LIMITS: string[] = [
  `ALTER TABLE platform_sessions ADD COLUMN IF NOT EXISTS step_up_at TIMESTAMPTZ`,
  `ALTER TABLE platform_auth_challenges ADD COLUMN IF NOT EXISTS purpose TEXT NOT NULL DEFAULT 'login'`,
  `CREATE TABLE IF NOT EXISTS platform_rate_limits (
    bucket TEXT NOT NULL,
    window_start TIMESTAMPTZ NOT NULL,
    hits INTEGER NOT NULL DEFAULT 1,
    PRIMARY KEY (bucket, window_start)
  )`,
  `CREATE INDEX IF NOT EXISTS platform_rate_limits_window_idx ON platform_rate_limits (window_start)`,
];

const SPONSOR_TREASURY: string[] = [
  `ALTER TABLE platform_sponsored_signups ADD COLUMN IF NOT EXISTS lane TEXT NOT NULL DEFAULT 'google'`,
  `ALTER TABLE platform_wallets ADD COLUMN IF NOT EXISTS signup_attempt TEXT`,
  `ALTER TABLE platform_wallets ADD COLUMN IF NOT EXISTS signup_reservation TEXT`,
  `ALTER TABLE platform_wallets ADD COLUMN IF NOT EXISTS signup_envelope_xdr TEXT`,
  `CREATE TABLE IF NOT EXISTS platform_locks (
    name TEXT PRIMARY KEY,
    holder TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL
  )`,
  // Counting and taking the place happen together, so simultaneous sign-ups cannot pass the limit.
  `CREATE OR REPLACE FUNCTION platform_reserve_signup(
    p_wallet TEXT, p_attempt TEXT, p_id TEXT, p_network TEXT, p_lane TEXT, p_max INTEGER, p_lane_max INTEGER
  ) RETURNS TEXT LANGUAGE plpgsql AS $fn$
  DECLARE
    used INTEGER;
    used_in_lane INTEGER;
  BEGIN
    PERFORM pg_advisory_xact_lock(hashtext('coreflow_signup_limit_v1'));
    SELECT count(*), count(*) FILTER (WHERE lane = p_lane) INTO used, used_in_lane
      FROM platform_sponsored_signups
      WHERE network = p_network AND created_at >= NOW() - INTERVAL '24 hours';
    IF used >= p_max THEN
      RETURN 'FULL';
    ELSIF used_in_lane >= p_lane_max THEN
      RETURN 'LANE_FULL';
    END IF;
    UPDATE platform_wallets SET signup_reservation = p_id WHERE id = p_wallet AND signup_attempt = p_attempt;
    IF NOT FOUND THEN
      RETURN 'TAKEN_OVER';
    END IF;
    INSERT INTO platform_sponsored_signups (id, network, lane) VALUES (p_id, p_network, p_lane);
    RETURN 'OK';
  END
  $fn$`,
];

export const PLATFORM_MIGRATIONS: PlatformMigration[] = [
  { id: 1, name: 'baseline', statements: BASELINE },
  { id: 2, name: 'roles_and_security_log', statements: ROLES_AND_SECURITY_LOG },
  { id: 3, name: 'fresh_sign_in_and_rate_limits', statements: FRESH_SIGN_IN_AND_RATE_LIMITS },
  { id: 4, name: 'sponsor_treasury', statements: SPONSOR_TREASURY },
];

export function migrationChecksum(migration: PlatformMigration): string {
  return createHash('sha256').update(migration.statements.join(';\n')).digest('hex');
}

/**
 * One self-contained statement that applies a change if it has not run yet: all of it or none of
 * it, and only one server at a time.
 */
export function migrationSql(migration: PlatformMigration): string {
  const checksum = migrationChecksum(migration);
  return `DO $migration$
DECLARE
  ran TEXT;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('coreflow_platform_schema_v1'));
  CREATE TABLE IF NOT EXISTS platform_schema_migrations (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    checksum TEXT NOT NULL,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  SELECT checksum INTO ran FROM platform_schema_migrations WHERE id = ${migration.id};
  IF ran = '${checksum}' THEN
    RETURN;
  ELSIF ran IS NOT NULL THEN
    RAISE EXCEPTION 'platform migration ${migration.id} was edited after it ran';
  END IF;
  ${migration.statements.join(';\n  ')};
  INSERT INTO platform_schema_migrations (id, name, checksum)
    VALUES (${migration.id}, '${migration.name}', '${checksum}');
END
$migration$`;
}
