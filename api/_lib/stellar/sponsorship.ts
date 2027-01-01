import { eq, sql } from 'drizzle-orm';
import type { PlatformConfig } from '../config.js';
import { ensurePlatformSchema } from '../db/client.js';
import { platformSystemConfig, type PlatformUser } from '../db/schema.js';

const switchKey = (config: PlatformConfig) => `sponsorship_switch_${config.stellarNetwork}`;

/** True when an admin has paused new sponsored accounts. The low-balance pause is separate (treasury.ts). */
export async function isSponsorshipPaused(config: PlatformConfig): Promise<boolean> {
  const db = await ensurePlatformSchema(config.databaseUrl);
  const [row] = await db.select().from(platformSystemConfig).where(eq(platformSystemConfig.key, switchKey(config)));
  return row?.valueJson.paused === true;
}

/**
 * Pauses or resumes, and writes the security log in the same statement, so neither happens without
 * the other. Returns false, and records nothing, when it was already that way.
 */
export async function setSponsorshipPaused(
  paused: boolean,
  actor: Pick<PlatformUser, 'auditRef' | 'role'>,
  requestId: string,
  config: PlatformConfig,
): Promise<boolean> {
  const db = await ensurePlatformSchema(config.databaseUrl);
  const key = switchKey(config);
  const { rows } = await db.execute(sql`
    WITH changed AS (
      INSERT INTO platform_system_config (key, value_json)
      SELECT ${key}::text, jsonb_build_object('paused', ${paused}::boolean)
      WHERE ${paused}::boolean OR EXISTS (SELECT 1 FROM platform_system_config WHERE key = ${key}::text)
      ON CONFLICT (key) DO UPDATE SET value_json = EXCLUDED.value_json, updated_at = NOW()
        WHERE platform_system_config.value_json IS DISTINCT FROM EXCLUDED.value_json
      RETURNING key
    )
    INSERT INTO platform_security_events (action, outcome, actor_ref, actor_role, request_id, metadata)
    SELECT ${paused ? 'sponsorship.paused' : 'sponsorship.resumed'}::text, 'ALLOWED', ${actor.auditRef}::uuid,
      ${actor.role}::text, ${requestId}::text, jsonb_build_object('network', ${config.stellarNetwork}::text)
    FROM changed
    RETURNING seq`);
  return rows.length > 0;
}
