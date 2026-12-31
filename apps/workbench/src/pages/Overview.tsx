import { Check, Minus } from 'lucide-react';
import { useAuth } from '../auth';
import { Code } from '../components/Code';
import { LinkButton } from '../components/kit';
import { HeroDemo } from '../components/landing/HeroDemo';
import { APPROVE_SNIPPET } from '../lib/snippets';
import { hrefFor } from '../lib/router';

const H2 = 'text-3xl font-bold tracking-[-0.03em] text-balance sm:text-5xl sm:leading-[1.08]';

const USES = [
  {
    title: 'Agencies and contractors',
    body: 'Pay for a project in stages. The contractor can see the money is there before starting.',
  },
  {
    title: 'Online orders',
    body: 'Hold the buyer’s payment until the courier confirms delivery, then pay the seller.',
  },
  {
    title: 'Grants and programs',
    body: 'Release each part of a grant when a reviewer signs off on the milestone.',
  },
];

const STEPS = [
  { title: 'Set it aside', body: 'Name who gets paid, who approves, and how much each stage is worth.' },
  { title: 'Someone approves', body: 'They look at the work and press one button. They never need a crypto wallet.' },
  {
    title: 'The money goes out',
    body: 'That stage is paid straight away. If nobody approves, you take the money back after the date you chose.',
  },
];

const COMPARE: [string, boolean, boolean, boolean][] = [
  ['The contractor knows the money is there', true, false, true],
  ['You only pay for finished work', false, true, true],
  ['You keep your money if work stops', false, true, true],
  ['Every approval leaves proof', false, false, true],
];

export function Overview() {
  const { authError } = useAuth();
  return (
    <div className="overflow-x-clip">
      <section className="px-4 pb-20 pt-14 text-center sm:px-6 sm:pt-24">
        {authError ? (
          <p
            role="alert"
            className="mx-auto mb-8 max-w-md rounded-xl bg-[var(--bad-soft)] px-4 py-3 text-sm text-[var(--bad)]"
          >
            {authError}
          </p>
        ) : null}
        <h1 className="mx-auto max-w-4xl text-balance text-[2.75rem] font-bold leading-[1.04] tracking-[-0.04em] sm:text-7xl">
          Hold the money. Pay when the work is approved.
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-balance text-lg text-[var(--text-muted)] sm:text-[1.3125rem] sm:leading-normal">
          CoreFlow sets a payment aside in digital dollars and releases it, stage by stage, as soon as the person you
          trust says the work is done.
        </p>
        <div className="mb-14 mt-8 flex flex-wrap items-center justify-center gap-3">
          <LinkButton large href={hrefFor('payments')}>
            Try it
          </LinkButton>
          <LinkButton
            large
            look="secondary"
            href="#how"
            onClick={(e) => {
              e.preventDefault();
              document.getElementById('how')?.scrollIntoView({ block: 'start' });
            }}
          >
            See how it works
          </LinkButton>
        </div>
        <HeroDemo />
      </section>

      <section id="how" className="mx-auto max-w-5xl scroll-mt-20 px-4 py-20 sm:px-6 sm:py-28">
        <h2 className={`${H2} max-w-2xl`}>Three steps, and nobody has to chase an invoice.</h2>
        <ol className="m-0 mt-12 grid list-none gap-10 p-0 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <span
                className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--accent)] font-medium text-white"
                aria-hidden="true"
              >
                {i + 1}
              </span>
              <h3 className="mt-4 text-xl font-bold tracking-[-0.018em]">{s.title}</h3>
              <p className="mt-1.5 text-[var(--text-muted)]">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="bg-[var(--bg-subtle)]">
        <div className="mx-auto grid max-w-5xl gap-12 px-4 py-20 sm:px-6 sm:py-28 lg:grid-cols-[1fr_1.1fr] lg:gap-20">
          <h2 className={H2}>For any payment that depends on something being done.</h2>
          <dl className="m-0 grid content-start gap-8">
            {USES.map((u) => (
              <div key={u.title}>
                <dt className="text-xl font-bold tracking-[-0.018em]">{u.title}</dt>
                <dd className="m-0 mt-1 text-[var(--text-muted)]">{u.body}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-20 sm:px-6 sm:py-28">
        <h2 className={`${H2} max-w-3xl`}>Pay first, and you take the risk. Pay later, and they do.</h2>
        <div className="relative mt-10 overflow-x-auto" tabIndex={0} role="region" aria-label="Comparison table">
          <table className="w-full  border-collapse text-left">
            <thead>
              <tr className="text-sm text-[var(--text-muted)]">
                <td />
                {['Pay first', 'Pay later', 'CoreFlow'].map((h) => (
                  <th
                    key={h}
                    scope="col"
                    className={`w-16 pb-3 text-center sm:w-28 font-medium ${h === 'CoreFlow' ? 'text-[var(--text)]' : ''}`}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {COMPARE.map(([label, ...cells]) => (
                <tr key={label} className="border-t border-[var(--border)]">
                  <th scope="row" className="py-4 pr-4 font-normal">
                    {label}
                  </th>
                  {cells.map((yes, i) => (
                    <td key={i} className="text-center">
                      {yes ? (
                        <Check
                          className={`mx-auto h-5 w-5 ${i === 2 ? 'text-[var(--accent-text)]' : 'text-[var(--text-muted)]'}`}
                          strokeWidth={2.4}
                          aria-hidden="true"
                        />
                      ) : (
                        <Minus className="mx-auto h-5 w-5 text-[var(--border-strong)]" aria-hidden="true" />
                      )}
                      <span className="visually-hidden">{yes ? 'Yes' : 'No'}</span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="bg-[var(--bg-subtle)]">
        <div className="mx-auto grid max-w-5xl items-center gap-10 px-4 py-20 sm:px-6 sm:py-28 lg:grid-cols-[1fr_1.25fr] lg:gap-16">
          <div>
            <h2 className={H2}>Your software can approve too.</h2>
            <p className="mt-4 text-[var(--text-muted)]">
              A delivery scan or a passed review can release a payment. Your server signs one message and never holds
              crypto. The kit is open source and runs on Stellar Testnet today.
            </p>
            <LinkButton look="plain" className="mt-3" href={hrefFor('developers')}>
              Developer tools
            </LinkButton>
          </div>
          <div className="min-w-0 overflow-hidden rounded-2xl bg-[var(--surface)]">
            <Code label="Approve a payment from your server">{APPROVE_SNIPPET}</Code>
          </div>
        </div>
      </section>

      <section id="status" className="mx-auto max-w-5xl scroll-mt-20 px-4 py-20 sm:px-6 sm:py-28">
        <h2 className={H2}>Where CoreFlow is today</h2>
        <div className="mt-10 grid gap-10 md:grid-cols-2 md:gap-16">
          <div>
            <h3 className="text-xl font-bold tracking-[-0.018em]">Working now</h3>
            <ul className="m-0 mt-3 grid list-disc gap-2 pl-5 text-[var(--text-muted)]">
              <li>Practice mode, with real signed approvals and pretend money</li>
              <li>
                A contract that holds and releases Testnet tokens, with{' '}
                <a href={hrefFor('evidence')} className="text-[var(--accent-text)]">
                  recorded runs you can check
                </a>
              </li>
              <li>Open-source tools for developers</li>
            </ul>
          </div>
          <div>
            <h3 className="text-xl font-bold tracking-[-0.018em]">Not yet</h3>
            <ul className="m-0 mt-3 grid list-disc gap-2 pl-5 text-[var(--text-muted)]">
              <li>Real money. That comes after an independent security audit, which has not been done</li>
              <li>Approval links by email</li>
              <li>Cashing out to pesos or other local currency</li>
            </ul>
          </div>
        </div>
        <LinkButton large className="mt-12" href={hrefFor('payments')}>
          Try practice mode
        </LinkButton>
      </section>
    </div>
  );
}
