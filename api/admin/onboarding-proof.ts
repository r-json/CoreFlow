import { desc, eq } from 'drizzle-orm';
import { isAdminProofAuthorized } from '../_lib/auth/session.js';
import { explorerAccountUrl, explorerTxUrl, getPlatformConfig } from '../_lib/config.js';
import { sha256Hex } from '../_lib/crypto/envelope.js';
import { ensurePlatformSchema } from '../_lib/db/client.js';
import { platformUsers, platformWallets } from '../_lib/db/schema.js';
import { errorResponse, jsonResponse, logApiError } from '../_lib/http.js';

function csvEscape(val: unknown): string {
  const str = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Verifiable Founder / Ecosystem Auditor Onboarding Proof Manifest.
 * Exports every Google account creation paired with its unique Stellar G... address
 * and confirmed CAP-33 sponsored on-chain signup transaction hash + Explorer link.
 *
 * Defaults to anonymized email hashes/domains (safe for Stellar PH / grant reports);
 * pass ?includeEmail=1 only for private internal audits.
 */
export async function GET(request: Request): Promise<Response> {
  const config = getPlatformConfig();
  try {
    const authorized = await isAdminProofAuthorized(request, config);
    if (!authorized) {
      return errorResponse(
        401,
        'ADMIN_UNAUTHORIZED',
        'Provide Authorization: Bearer <ADMIN_PROOF_SECRET> or sign in with an allowlisted ADMIN_PROOF_EMAILS account.',
      );
    }

    const db = await ensurePlatformSchema(config.databaseUrl);
    const url = new URL(request.url);
    const format = (url.searchParams.get('format') ?? 'json').toLowerCase();
    const includeEmail = url.searchParams.get('includeEmail') === '1';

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
      const lines = [
        headers.join(','),
        ...records.map((rec) =>
          headers.map((h) => csvEscape((rec as Record<string, unknown>)[h])).join(','),
        ),
      ];
      return new Response(lines.join('\n'), {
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
  } catch (err) {
    logApiError('admin_onboarding_proof_failed', err);
    return errorResponse(500, 'PROOF_EXPORT_FAILED', 'Unable to generate onboarding proof manifest.');
  }
}
