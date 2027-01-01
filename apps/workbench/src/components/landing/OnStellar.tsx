import { EVIDENCE_RUNS } from '../../lib/data';
import { contractOf, stepNamed } from '../../lib/evidence';
import { hrefFor } from '../../lib/router';
import { ExplorerLink, explorerContract, explorerTx } from '../ExplorerLink';

const STEPS = [
  { step: 'deploy', title: 'Contract deployed', body: 'The example payment contract goes live on Testnet.' },
  { step: 'open-hold', title: 'Payment held', body: 'A buyer sets test funds aside for one order.' },
  {
    step: 'release',
    title: 'Payment released',
    body: 'The contract verifies the signed delivery claim, then pays the seller.',
  },
];

const DAY = new Intl.DateTimeFormat('en', { dateStyle: 'long', timeZone: 'UTC' });

/** The newest recorded run, step by step. The links are plain links: this page asks the network for nothing. */
export function OnStellar() {
  const run = EVIDENCE_RUNS.at(-1);
  if (!run) return null;
  const contract = contractOf(run);
  const refused = stepNamed(run, 'replay');
  return (
    <section
      aria-labelledby="on-stellar"
      className="mx-auto grid max-w-5xl gap-10 px-4 pb-20 sm:px-6 sm:pb-28 lg:grid-cols-[1fr_1.1fr] lg:gap-20"
    >
      <div>
        <h2
          id="on-stellar"
          className="text-balance text-3xl font-bold tracking-[-0.03em] sm:text-5xl sm:leading-[1.08]"
        >
          Verify it on Stellar.
        </h2>
        <p className="mt-4 text-lg text-[var(--text-muted)]">
          On {DAY.format(new Date(run.startedAt))} we ran the full cycle on Stellar Testnet. Every transaction is
          public, so you can check each step yourself.
        </p>
        {contract ? (
          <p className="mt-4">
            <ExplorerLink href={explorerContract(contract)}>View the contract on Stellar Expert</ExplorerLink>
          </p>
        ) : null}
        <p className="mt-6 text-sm text-[var(--text-muted)]">
          Testnet is reset a few times a year, and old transactions go with it. The full record of each run stays in{' '}
          <a href={hrefFor('evidence')} className="text-[var(--accent-text)]">
            Evidence
          </a>
          .
        </p>
      </div>
      <ol className="group-list m-0 list-none self-start overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-0">
        {STEPS.map(({ step, title, body }) => {
          const hash = stepNamed(run, step)?.txHash;
          return (
            <li key={step} className="group-row grid gap-1 px-5 py-4">
              <h3 className="font-medium">{title}</h3>
              <p className="text-sm text-[var(--text-muted)]">{body}</p>
              {hash ? (
                <ExplorerLink href={explorerTx(hash)} of={title}>
                  View transaction on Stellar Expert
                </ExplorerLink>
              ) : null}
            </li>
          );
        })}
        {refused && refused.observed === refused.expected ? (
          <li className="group-row grid gap-1 px-5 py-4">
            <h3 className="font-medium">Second use refused</h3>
            <p className="text-sm text-[var(--text-muted)]">
              The same claim is tried again and the contract answers with error {String(refused.observed)}. This step is
              simulated, so it has no transaction.
            </p>
          </li>
        ) : null}
      </ol>
    </section>
  );
}
