import { desc, eq } from 'drizzle-orm';
import { recordSecurityEvent, requestIdOf } from '../audit.js';
import { permissionsFor, requirePermission } from '../auth/permissions.js';
import { freshSignInRequired, isFreshSignIn } from '../auth/session.js';
import { explorerAccountUrl, explorerTxUrl, type PlatformConfig } from '../config.js';
import { sha256Hex, timingSafeEqualsString } from '../crypto/envelope.js';
import { toCsv } from '../csv.js';
import { ensurePlatformSchema } from '../db/client.js';
import { platformUsers, platformWallets } from '../db/schema.js';
import { errorResponse, jsonResponse } from '../http.js';
import { rejectOverLimit } from '../rate-limit.js';

/** The shared secret opens the masked export only, because it does not say who used it. */
function holdsProofSecret(request: Request, config: PlatformConfig): boolean {
  const header = request.headers.get('authorization') ?? '';
  return (
    config.adminProofSecret !== '' &&
    header.startsWith('Bearer ') &&
    timingSafeEqualsString(header.slice('Bearer '.length).trim(), config.adminProofSecret)
  );
}

/**
 * Every account with its Stellar address and the sign-up transaction that proves it, so anyone can
 * check the list against the ledger. Emails are left out unless a signed-in admin asks for them with
 * ?includeEmail=1. Every export is written to the security log before it is sent.
 */
export async function exportOnboardingProof(request: Request, config: PlatformConfig): Promise<Response> {
  const check = holdsProofSecret(request, config) ? null : await requirePermission(request, 'proof:export', config);
  if (check && !check.ok) return check.response;

  const url = new URL(request.url);
  const format = (url.searchParams.get('format') ?? 'json').toLowerCase() === 'csv' ? 'csv' : 'json';
  const includeEmail = url.searchParams.get('includeEmail') === '1';
  if (includeEmail && !(check && permissionsFor(check.user.role).includes('users:reveal_pii'))) {
    return errorResponse(
      403,
      'EMAIL_EXPORT_REQUIRES_ADMIN_SESSION',
      'Sign in with an admin account to include email addresses.',
    );
  }
  if (includeEmail && check) {
    if (!isFreshSignIn(check.session)) return freshSignInRequired();
    const limited = await rejectOverLimit('reveal_email', check.user.id, config);
    if (limited) return limited;
  }

  const db = await ensurePlatformSchema(config.databaseUrl);

  const rows = await db
    .select({
      userId: platformUsers.id,
      authProvider: platformUsers.authProvider,
      email: platformUsers.email,
      emailDomain: platformUsers.emailDomain,
      userCreatedAt: platformUsers.createdAt,
      publicKey: platformWallets.publicKey,
      accountType: platformWallets.accountType,
      keyScheme: platformWallets.keyScheme,
      custodyMode: platformWallets.custodyMode,
      network: platformWallets.network,
      provisioningStatus: platformWallets.provisioningStatus,
      signupTxHash: platformWallets.signupTxHash,
      signupLedger: platformWallets.signupLedger,
      commitmentHash: platformWallets.commitmentHash,
      explorerUrl: platformWallets.explorerUrl,
      sponsorPublicKey: platformWallets.sponsorPublicKey,
      provisionedAt: platformWallets.updatedAt,
    })
    .from(platformWallets)
    .innerJoin(platformUsers, eq(platformWallets.userId, platformUsers.id))
    .where(eq(platformWallets.isPrimary, true))
    .orderBy(desc(platformUsers.createdAt));

  const records = rows.map((r, index) => {
    const net = r.network === 'mainnet' ? 'mainnet' : 'testnet';
    return {
      index: rows.length - index,
      anonymizedUserId: `cf_${sha256Hex(r.userId).slice(0, 12)}`,
      authProvider: r.authProvider,
      ...(includeEmail ? { email: r.email } : {}),
      emailDomain: r.emailDomain ?? 'self-custody',
      stellarPublicKey: r.publicKey,
      accountType: r.accountType,
      keyScheme: r.keyScheme,
      custodyMode: r.custodyMode,
      network: net,
      provisioningStatus: r.provisioningStatus,
      signupTxHash: r.signupTxHash ?? null,
      signupLedger: r.signupLedger ?? null,
      onChainCommitmentMemoHash: r.commitmentHash ?? null,
      sponsorPublicKey: r.sponsorPublicKey ?? null,
      stellarExpertTxUrl: r.signupTxHash ? (r.explorerUrl ?? explorerTxUrl(net, r.signupTxHash)) : null,
      stellarExpertAccountUrl: explorerAccountUrl(net, r.publicKey),
      createdAt: r.userCreatedAt.toISOString(),
      provisionedAt: r.provisionedAt.toISOString(),
    };
  });

  await recordSecurityEvent(
    {
      action: 'proof.exported',
      outcome: 'ALLOWED',
      ...(check ? { actor: check.user } : {}),
      requestId: requestIdOf(request),
      metadata: { format, includeEmail, recordCount: records.length, access: check ? 'session' : 'secret' },
    },
    config,
  );

  const confirmedCount = records.filter((r) => r.provisioningStatus === 'CONFIRMED' && r.signupTxHash).length;

  if (format === 'csv') {
    const headers = [
      'index',
      'anonymizedUserId',
      'authProvider',
      ...(includeEmail ? ['email'] : []),
      'emailDomain',
      'stellarPublicKey',
      'accountType',
      'keyScheme',
      'custodyMode',
      'network',
      'provisioningStatus',
      'signupTxHash',
      'signupLedger',
      'onChainCommitmentMemoHash',
      'sponsorPublicKey',
      'stellarExpertTxUrl',
      'stellarExpertAccountUrl',
      'createdAt',
    ];
    return new Response(toCsv(headers, records), {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="coreflow-onboarding-proof-${config.stellarNetwork}.csv"`,
        'Cache-Control': 'no-store, max-age=0',
      },
    });
  }

  return jsonResponse({
    ok: true,
    generatedAt: new Date().toISOString(),
    network: config.stellarNetwork,
    summary: {
      totalOnboardedAccounts: records.length,
      confirmedOnChainProofs: confirmedCount,
      pendingOrRetryable: records.length - confirmedCount,
    },
    records,
  });
}
