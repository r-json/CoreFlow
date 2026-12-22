import { ExternalLink, Search, ShieldCheck } from 'lucide-react';
import { useMemo } from 'react';
import { Badge, Callout, PageHeader, Status } from '../components/ui';
import { prettyJSON } from '../lib/claims';
import { EVIDENCE_RUNS, repoLink, type EvidenceRun } from '../lib/data';
import { contractOf, reverifyRun, stepNamed } from '../lib/evidence';
import { middleTruncate, unixToIso } from '../lib/format';
import { useHandoff } from '../state';

const EXPLORER = 'https://stellar.expert/explorer/testnet';

const STEP_LABEL: Record<string, string> = {
  deploy: 'Deploy the contract',
  'open-hold': 'Buyer opens hold #1',
  release: 'Seller relays the claim: release',
  'open-second-hold': 'Buyer opens hold #2 for the same order',
};

function RunCard({ run }: { run: EvidenceRun }) {
  const check = useMemo(() => reverifyRun(run), [run]);
  const { openInVerify, openInInspect } = useHandoff();
  const contractId = contractOf(run);
  const replay = stepNamed(run, 'replay');
  const sign = stepNamed(run, 'sign-claim');
  const txSteps = run.steps.filter((s) => typeof s.txHash === 'string');

  return (
    <section className="wb-card grid gap-4" aria-labelledby={`run-${run.runId}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-[var(--border)] pb-3">
        <h2 id={`run-${run.runId}`} className="font-mono text-base font-bold text-[var(--text)]">
          Run {run.runId}
        </h2>
        {run.outcome === 'passed' ? (
          <Status kind="pass">Run passed</Status>
        ) : (
          <Status kind="warn">{run.outcome ?? 'unknown'}</Status>
        )}
      </div>

      <dl className="m-0 grid grid-cols-1 gap-x-4 gap-y-2 text-xs sm:grid-cols-[120px_minmax(0,1fr)]">
        <dt className="font-semibold text-[var(--text-muted)]">Recorded</dt>
        <dd className="m-0 text-[var(--text)]">
          {run.startedAt} by <code>e2e-testnet.mjs</code> {run.scriptVersion}
        </dd>
        <dt className="font-semibold text-[var(--text-muted)]">Network</dt>
        <dd className="m-0 text-[var(--text)]">Testnet ({run.networkPassphrase})</dd>
        <dt className="font-semibold text-[var(--text-muted)]">Contract</dt>
        <dd className="m-0 break-all">
          {contractId ? (
            <a
              href={`${EXPLORER}/contract/${contractId}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-mono text-[#0070F3] no-underline hover:underline"
            >
              <span>{contractId}</span>
              <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
            </a>
          ) : (
            'not recorded'
          )}
        </dd>
        <dt className="font-semibold text-[var(--text-muted)]">Evidence file</dt>
        <dd className="m-0">
          <a
            href={repoLink(`examples/marketplace-hold/evidence/${run.file}`)}
            target="_blank"
            rel="noreferrer"
            className="font-mono text-[var(--text)] underline"
          >
            {run.file}
          </a>
        </dd>
      </dl>

      <div className="wb-table-wrap">
        <table className="wb-table">
          <caption className="visually-hidden">Transactions in run {run.runId}</caption>
          <thead>
            <tr>
              <th scope="col">Step</th>
              <th scope="col">Transaction</th>
              <th scope="col">Ledger</th>
            </tr>
          </thead>
          <tbody>
            {txSteps.map((s) => (
              <tr key={s.name}>
                <th scope="row" className="text-xs font-semibold text-[var(--text)]">
                  {STEP_LABEL[s.name] ?? s.name}
                </th>
                <td>
                  <a
                    href={`${EXPLORER}/tx/${s.txHash}`}
                    target="_blank"
                    rel="noreferrer"
                    className="mono text-xs text-[#0070F3] no-underline hover:underline"
                  >
                    {middleTruncate(String(s.txHash), 8)}
                    <span className="visually-hidden"> (opens Stellar Expert)</span>
                  </a>
                </td>
                <td className="mono text-xs text-[var(--text-muted)]">{s.ledger ?? ''}</td>
              </tr>
            ))}
            {replay ? (
              <tr>
                <th scope="row" className="text-xs font-semibold text-[var(--text)]">
                  Replay the same claim on hold #2
                </th>
                <td colSpan={2}>
                  {replay.observed === replay.expected ? (
                    <Status kind="pass">Refused with {String(replay.observed)} ClaimAlreadyUsed</Status>
                  ) : (
                    <Status kind="fail">Observed {String(replay.observed)}</Status>
                  )}
                  <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                    Simulated only, never submitted, so it has no transaction hash.
                  </div>
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="grid gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          Re-verified here, offline
        </h3>
        <ul className="m-0 grid list-none gap-1.5 p-0">
          <li>
            {check.preimageMatches ? (
              <Status kind="pass">Rebuilt preimage is byte-identical to the recorded one</Status>
            ) : (
              <Status kind="fail">Rebuilt preimage differs from the recorded one</Status>
            )}
          </li>
          <li>
            {check.signatureOk ? (
              <Status kind="pass">
                Signature verifies for this contract on Testnet at issued_at
                {check.issuedAt !== undefined ? ` (${unixToIso(check.issuedAt)})` : ''}
              </Status>
            ) : (
              <Status kind="fail">Signature check failed{check.error ? `: ${check.error}` : ''}</Status>
            )}
          </li>
        </ul>
        {sign?.payloadUtf8 ? (
          <p className="text-xs text-[var(--text-muted)]">
            Payload: <code className="font-mono text-[var(--text)]">{sign.payloadUtf8}</code>
          </p>
        ) : null}
        {check.claimJSON && check.signatureHex && contractId ? (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] transition hover:border-[#0070F3] hover:text-[#0070F3] cursor-pointer"
              onClick={() =>
                openInVerify({
                  claimJSON: prettyJSON(check.claimJSON),
                  signatureHex: check.signatureHex!,
                  passphrase: run.networkPassphrase,
                  contractId,
                  at: check.issuedAt?.toString(),
                  source: `Testnet run ${run.runId}`,
                })
              }
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Open in Verify
            </button>
            {sign?.preimageHex ? (
              <button
                type="button"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] transition hover:border-[#0070F3] hover:text-[#0070F3] cursor-pointer"
                onClick={() =>
                  openInInspect({
                    preimageHex: sign.preimageHex!,
                    signatureHex: check.signatureHex,
                    passphrase: run.networkPassphrase,
                    contractId,
                    source: `Testnet run ${run.runId}`,
                  })
                }
              >
                <Search className="h-3.5 w-3.5" aria-hidden="true" />
                Open in Inspect
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}

export function Evidence() {
  return (
    <div className="mx-auto grid max-w-[1360px] gap-6 px-4 py-6 sm:px-6 md:py-8">
      <PageHeader
        eyebrow="Recorded Stellar Testnet Runs · Offline Re-Verification"
        title="Testnet evidence"
        lede="Each run below deployed marketplace-hold, released a hold with a signed delivery claim, and had the same claim refused with 1106 ClaimAlreadyUsed on a second hold."
      >
        <Badge kind="recorded" />
        <Badge kind="local">Re-verified locally</Badge>
      </PageHeader>

      <Callout tone="info" title="Recorded, not live">
        <p>
          This page reads the committed evidence files and makes zero network requests. Testnet resets periodically,
          after which explorer links stop resolving. Raw Horizon responses are archived with SHA-256 manifests in{' '}
          <a
            href={repoLink('docs/evidence/testnet-archive/kit-e2e/manifest.json')}
            target="_blank"
            rel="noreferrer"
            className="font-semibold underline"
          >
            docs/evidence/testnet-archive/kit-e2e
          </a>
          . Aborted runs are logged in{' '}
          <a
            href={repoLink('examples/marketplace-hold/evidence/aborted-runs.json')}
            target="_blank"
            rel="noreferrer"
            className="font-semibold underline"
          >
            aborted-runs.json
          </a>
          .
        </p>
      </Callout>

      {EVIDENCE_RUNS.length === 0 ? (
        <Callout tone="warn" title="No evidence files found" />
      ) : (
        <div className="grid gap-5">
          {[...EVIDENCE_RUNS].reverse().map((run) => (
            <RunCard key={run.runId} run={run} />
          ))}
        </div>
      )}

      <p className="text-xs text-[var(--text-muted)]">
        Reproduce a run yourself with <code>npm run e2e</code> in{' '}
        <a
          href={repoLink('examples/marketplace-hold')}
          target="_blank"
          rel="noreferrer"
          className="font-semibold text-[#0070F3] underline"
        >
          examples/marketplace-hold
        </a>{' '}
        (Testnet only, throwaway keys, needs stellar-cli and Rust).
      </p>
    </div>
  );
}
