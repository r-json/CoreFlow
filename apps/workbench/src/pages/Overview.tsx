import { useState } from 'react';
import { useAuth } from '../auth';
import { CoreFlowMark, Sparkle } from '../components/BrandMark';
import { LinkButton } from '../components/kit';
import { ClaimDemo } from '../components/landing/ClaimDemo';
import { DeveloperSection } from '../components/landing/DeveloperSection';
import { OnStellar } from '../components/landing/OnStellar';
import { ScholarshipDemo } from '../components/landing/ScholarshipDemo';
import { EVIDENCE_RUNS } from '../lib/data';
import { hrefFor } from '../lib/router';

const H2 = 'text-balance text-3xl font-bold tracking-[-0.03em] sm:text-5xl sm:leading-[1.08]';

const FIGURES: { figure: string; text: string }[] = [
  { figure: '1', text: 'command to generate a contract with tests' },
  { figure: '0', text: 'network fees for the server that signs' },
  { figure: '256', text: 'bytes in every signed claim, in one fixed order' },
  { figure: '9', text: 'documented error codes that say why a claim failed' },
  { figure: '9', text: 'terminal commands, each with JSON output' },
  { figure: '16', text: 'shared test cases that Rust and TypeScript both pass' },
  { figure: '10,000', text: 'random claims tested in each language on every change' },
  { figure: String(EVIDENCE_RUNS.length), text: 'recorded runs on Stellar Testnet, open to anyone' },
];

const USES = [
  {
    title: 'Deliveries',
    body: 'A courier’s server signs that order 42 arrived. The contract releases the payment to the seller.',
  },
  { title: 'Scholarships and aid', body: 'A school signs who is enrolled. The contract pays each student once.' },
  {
    title: 'Storm relief',
    body: 'A weather service signs that a typhoon reached a set strength. The contract opens the relief fund.',
  },
  {
    title: 'Project milestones',
    body: 'A reviewer signs that a stage is complete. The contract releases the next payment.',
  },
];

export function Overview() {
  const { authError } = useAuth();
  const [replay, setReplay] = useState(0);
  return (
    <div className="overflow-x-clip">
      <section className="relative -mt-[4.25rem] px-4 pb-24 pt-28 text-center sm:px-6 sm:pt-32">
        <div aria-hidden="true" className="blueprint absolute inset-0" />
        <div aria-hidden="true" className="dot-flank absolute left-6 top-56 hidden h-72 w-28 wide:block" />
        <div aria-hidden="true" className="dot-flank absolute right-6 top-56 hidden h-72 w-28 wide:block" />
        <div className="relative">
          {authError ? (
            <p
              role="alert"
              className="mx-auto mb-8 max-w-md rounded-xl bg-[var(--bad-soft)] px-4 py-3 text-sm text-[var(--bad)]"
            >
              {authError}
            </p>
          ) : null}
          <div className="mx-auto w-fit" onPointerEnter={() => setReplay((n) => n + 1)}>
            <CoreFlowMark key={replay} draw className="h-12 sm:h-14" />
          </div>
          <h1 className="mx-auto mt-6 max-w-3xl text-balance text-[2.75rem] font-bold leading-[1.02] tracking-[-0.042em] sm:text-[4.5rem]">
            Let your contract trust the real world.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-balance text-lg text-[var(--text-muted)] sm:text-xl sm:leading-normal">
            CoreFlow is an open-source toolkit for Stellar developers. Your server signs a fact, like “order 42
            arrived”. Your smart contract verifies it before it acts.
          </p>
          <div className="mb-14 mt-7 flex flex-wrap items-center justify-center gap-3">
            <LinkButton large href={hrefFor('developers')}>
              Start building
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
              See an example
            </LinkButton>
          </div>
          <div className="relative mx-auto max-w-4xl">
            <Sparkle className="absolute -left-2 -top-9 hidden sm:block" />
            <Sparkle className="absolute -right-2 -top-9 hidden sm:block" />
            <p className="corner-tag mb-3">Try to fool the contract.</p>
            <ClaimDemo />
          </div>
        </div>
      </section>

      <DeveloperSection />

      <section className="mx-auto max-w-5xl px-4 py-20 sm:px-6 sm:py-28">
        <h2 className={`${H2} max-w-3xl`}>Verification, built and tested.</h2>
        <p className="mt-4 max-w-2xl text-lg text-[var(--text-muted)]">
          Signature checks are easy to get wrong. A valid claim can be used twice, or sent to the wrong contract.
          CoreFlow refuses both.
        </p>
        <dl className="m-0 mt-10 grid grid-cols-2 border-l border-t border-dashed border-[var(--border-strong)] lg:grid-cols-4">
          {FIGURES.map((f) => (
            <div
              key={f.text}
              className="flex flex-col-reverse justify-end gap-1 border-b border-r border-dashed border-[var(--border-strong)] p-4 sm:p-6"
            >
              <dt className="text-sm text-[var(--text-muted)]">{f.text}</dt>
              <dd className="m-0 text-2xl font-bold tracking-[-0.035em] tabular-nums sm:text-4xl">{f.figure}</dd>
            </div>
          ))}
        </dl>
      </section>

      <OnStellar />

      <section className="mx-auto grid max-w-5xl gap-12 px-4 pb-20 sm:px-6 sm:pb-28 lg:grid-cols-[1fr_1.1fr] lg:gap-20">
        <div>
          <h2 className={H2}>Built for contracts that wait on the real world.</h2>
          <p className="mt-4 text-[var(--text-muted)]">
            If the person who confirms already has a Stellar wallet, a simpler design may fit better.{' '}
            <a
              href="https://github.com/r-json/CoreFlow/blob/main/docs/kit/when-not-to-use.md"
              target="_blank"
              rel="noreferrer"
              className="text-[var(--accent-text)]"
            >
              See when not to use CoreFlow
            </a>
          </p>
        </div>
        <dl className="m-0 grid content-start gap-8">
          {USES.map((u) => (
            <div key={u.title}>
              <dt className="text-xl font-bold tracking-[-0.018em]">{u.title}</dt>
              <dd className="m-0 mt-1 text-[var(--text-muted)]">{u.body}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section id="how" className="mx-auto max-w-5xl scroll-mt-24 px-4 pb-20 sm:px-6 sm:pb-28">
        <h2 className={`${H2} max-w-3xl`}>See it in a scholarship fund.</h2>
        <p className="mb-10 mt-4 max-w-2xl text-lg text-[var(--text-muted)]">
          An example app, built on the toolkit. The school ticks who is enrolled, and each student is paid once. It runs
          in your browser and moves no real money.{' '}
          <a href={hrefFor('research')} className="text-[var(--accent-text)]">
            Why we chose this example
          </a>
        </p>
        <ScholarshipDemo />
        <LinkButton className="mt-10" look="secondary" href={hrefFor('programs')}>
          Open the example app
        </LinkButton>
      </section>

      <section id="status" className="mx-auto max-w-5xl scroll-mt-24 px-4 pb-20 sm:px-6 sm:pb-28">
        <h2 className={H2}>Project status</h2>
        <p className="mt-4 max-w-2xl text-lg text-[var(--text-muted)]">
          CoreFlow is an early release. It is unaudited and runs on Stellar Testnet only, so do not use it with real
          money.
        </p>
        <div className="mt-10 grid gap-10 md:grid-cols-2 md:gap-16">
          <div>
            <h3 className="text-xl font-bold tracking-[-0.018em]">Available now</h3>
            <ul className="m-0 mt-3 grid list-disc gap-2 pl-5 text-[var(--text-muted)]">
              <li>Tools to sign, verify, inspect and debug claims</li>
              <li>
                A contract that holds one payment and releases it on a signed proof, with{' '}
                <a href={hrefFor('evidence')} className="text-[var(--accent-text)]">
                  recorded Testnet runs
                </a>
              </li>
              <li>An example app with real signatures and pretend money</li>
            </ul>
          </div>
          <div>
            <h3 className="text-xl font-bold tracking-[-0.018em]">Not available yet</h3>
            <ul className="m-0 mt-3 grid list-disc gap-2 pl-5 text-[var(--text-muted)]">
              <li>The terminal tool on npm. For now, run it from the repository</li>
              <li>Real money. That needs an independent security audit first, and none has been done</li>
              <li>Claims that need several signers to agree</li>
              <li>A contract for the example app, which today runs only in your browser</li>
            </ul>
          </div>
        </div>
        <LinkButton large className="mt-12" href={hrefFor('developers')}>
          Start building
        </LinkButton>
      </section>
    </div>
  );
}
