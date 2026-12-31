import { useState } from 'react';
import { useAuth } from '../auth';
import { CoreFlowMark, Sparkle } from '../components/BrandMark';
import { LinkButton } from '../components/kit';
import { DeveloperSection } from '../components/landing/DeveloperSection';
import { HeroDemo } from '../components/landing/HeroDemo';
import { HowItWorks } from '../components/landing/HowItWorks';
import { EVIDENCE_RUNS } from '../lib/data';
import { COA_VOUCHERS, EDUPAY, type Source } from '../lib/research';
import { hrefFor } from '../lib/router';

const H2 = 'text-balance text-3xl font-bold tracking-[-0.03em] sm:text-5xl sm:leading-[1.08]';

const FIGURES: { figure: string; text: string; source?: Source }[] = [
  { figure: '722', text: 'students listed and billed more than once for school vouchers', source: COA_VOUCHERS },
  { figure: '₱868,500', text: 'overpaid as a result, the Commission on Audit found', source: COA_VOUCHERS },
  { figure: '39', text: 'identical names under different student numbers', source: COA_VOUCHERS },
  { figure: '15% more', text: 'migrants said they would send if it was labelled for school', source: EDUPAY },
  { figure: '1', text: 'payment for each ID in a program, however often it is signed' },
  { figure: '0', text: 'crypto wallets the school needs' },
  { figure: '256', text: 'bytes in a signed proof, with no names or ID numbers' },
  { figure: String(EVIDENCE_RUNS.length), text: 'recorded runs on Stellar’s test network you can check' },
];

const USES = [
  {
    title: 'Scholarships',
    body: 'Tuition or allowance goes out when the school confirms that the student is enrolled.',
  },
  { title: 'Medical aid', body: 'Support is paid when the hospital or clinic confirms the treatment.' },
  { title: 'Training stipends', body: 'Trainees are paid when the trainer confirms that they attended.' },
];

export function Overview() {
  const { authError } = useAuth();
  const [replay, setReplay] = useState(0);
  return (
    <div className="overflow-x-clip">
      <section className="relative -mt-[4.25rem] px-4 pb-24 pt-32 text-center sm:px-6 sm:pt-40">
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
            <CoreFlowMark key={replay} draw className="h-16 sm:h-20" />
          </div>
          <h1 className="mx-auto mt-8 max-w-4xl text-balance text-[2.75rem] font-bold leading-[1.02] tracking-[-0.042em] sm:text-[5.25rem]">
            Money that waits for proof.
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-balance text-lg text-[var(--text-muted)] sm:text-[1.3125rem] sm:leading-normal">
            CoreFlow holds scholarships, medical aid and stipends until the school, clinic or trainer confirms. Then
            each person is paid, once.
          </p>
          <div className="mb-16 mt-8 flex flex-wrap items-center justify-center gap-3">
            <LinkButton large href={hrefFor('programs')}>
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
          <div className="relative mx-auto max-w-4xl">
            <Sparkle className="absolute -left-2 -top-9 hidden sm:block" />
            <Sparkle className="absolute -right-2 -top-9 hidden sm:block" />
            <p className="corner-tag mb-3">Live demo. Tick a name and confirm.</p>
            <HeroDemo />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 pb-20 sm:px-6 sm:pb-28">
        <h2 className={`${H2} max-w-3xl`}>Lists get messy. People get paid twice.</h2>
        <dl className="m-0 mt-10 grid grid-cols-2 border-l border-t border-dashed border-[var(--border-strong)] lg:grid-cols-4">
          {FIGURES.map((f) => (
            <div
              key={f.figure}
              className="flex flex-col-reverse justify-end gap-1 border-b border-r border-dashed border-[var(--border-strong)] p-4 sm:p-6"
            >
              <dt className="text-sm text-[var(--text-muted)]">
                {f.text}
                {f.source ? (
                  <>
                    {' '}
                    <a
                      href={f.source.href}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Source: ${f.source.label}`}
                      className="text-[var(--accent-text)]"
                    >
                      Source
                    </a>
                  </>
                ) : null}
              </dt>
              <dd className="m-0 text-2xl font-bold tracking-[-0.035em] tabular-nums sm:text-4xl">{f.figure}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-sm text-[var(--text-muted)]">
          The top row comes from an audit in the Philippines and a study of Filipino migrants in Rome.{' '}
          <a href={hrefFor('research')} className="text-[var(--accent-text)]">
            Read the research
          </a>
        </p>
      </section>

      <section id="how" className="mx-auto max-w-5xl scroll-mt-24 px-4 pb-20 sm:px-6 sm:pb-28">
        <h2 className={`${H2} mb-10 max-w-3xl`}>From a spreadsheet to paid, in four steps.</h2>
        <HowItWorks />
      </section>

      <section className="mx-auto grid max-w-5xl gap-12 px-4 pb-20 sm:px-6 sm:pb-28 lg:grid-cols-[1fr_1.1fr] lg:gap-20">
        <h2 className={H2}>For money meant for a person, for a reason.</h2>
        <dl className="m-0 grid content-start gap-8">
          {USES.map((u) => (
            <div key={u.title}>
              <dt className="text-xl font-bold tracking-[-0.018em]">{u.title}</dt>
              <dd className="m-0 mt-1 text-[var(--text-muted)]">{u.body}</dd>
            </div>
          ))}
        </dl>
      </section>

      <DeveloperSection />

      <section id="status" className="mx-auto max-w-5xl scroll-mt-24 px-4 py-20 sm:px-6 sm:py-28">
        <h2 className={H2}>Where CoreFlow is today</h2>
        <div className="mt-10 grid gap-10 md:grid-cols-2 md:gap-16">
          <div>
            <h3 className="text-xl font-bold tracking-[-0.018em]">Working now</h3>
            <ul className="m-0 mt-3 grid list-disc gap-2 pl-5 text-[var(--text-muted)]">
              <li>Practice mode, with real signed proofs and pretend money</li>
              <li>
                A contract that holds one payment and releases it on a signed proof, with{' '}
                <a href={hrefFor('evidence')} className="text-[var(--accent-text)]">
                  recorded Testnet runs you can check
                </a>
              </li>
              <li>Open-source tools for developers</li>
            </ul>
          </div>
          <div>
            <h3 className="text-xl font-bold tracking-[-0.018em]">Not yet</h3>
            <ul className="m-0 mt-3 grid list-disc gap-2 pl-5 text-[var(--text-muted)]">
              <li>A contract for a whole program with many people</li>
              <li>Real money. That comes after an independent security audit, which has not been done</li>
              <li>Sending the confirmation page to a school by email</li>
              <li>Cashing out to pesos</li>
            </ul>
          </div>
        </div>
        <LinkButton large className="mt-12" href={hrefFor('programs')}>
          Try practice mode
        </LinkButton>
      </section>
    </div>
  );
}
