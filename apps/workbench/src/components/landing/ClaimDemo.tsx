import { CircleCheck, CircleX } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { LIFETIME_MINUTES, signFact, type Attempt } from '../../lib/heroClaim';
import { hrefFor } from '../../lib/router';

const ATTEMPTS: { id: Attempt; label: string; title: string; body: string }[] = [
  {
    id: 'first',
    label: 'Use it',
    title: 'Accepted',
    body: 'The signature matches and the claim is new. The contract pays the seller.',
  },
  {
    id: 'again',
    label: 'Use it again',
    title: 'Refused',
    body: 'The contract remembers every claim it accepted. The seller is paid once.',
  },
  {
    id: 'changed',
    label: 'Change the order',
    title: 'Refused',
    body: 'The signature covers every byte. Changing the order number breaks it.',
  },
  {
    id: 'elsewhere',
    label: 'Send it elsewhere',
    title: 'Refused',
    body: 'The claim names one contract on one network. No other contract accepts it.',
  },
  {
    id: 'late',
    label: 'Send it late',
    title: 'Refused',
    body: `The server gave this claim ${LIFETIME_MINUTES} minutes. After that it is worth nothing.`,
  },
];

const short = (hex: string) => `${hex.slice(0, 8)}…${hex.slice(-8)}`;

function Fact({ name, changed, children }: { name: string; changed?: boolean; children: ReactNode }) {
  return (
    <div
      className={`-mx-3 flex min-h-11 items-center justify-between gap-4 rounded-lg px-3 transition-colors ${
        changed ? 'bg-[var(--bad-soft)] text-[var(--bad)]' : ''
      }`}
    >
      <dt className={`text-sm ${changed ? '' : 'text-[var(--text-muted)]'}`}>{name}</dt>
      <dd className="m-0 text-right text-sm font-medium tabular-nums">{children}</dd>
    </div>
  );
}

/** The toolkit at work: a real claim is signed in the page, and visitors try to fool the contract. */
export function ClaimDemo() {
  const [fact] = useState(() => signFact());
  const [attempt, setAttempt] = useState<Attempt>('first');
  const now = ATTEMPTS.find((a) => a.id === attempt)!;
  const answer = fact.ask(attempt);
  const Icon = answer.accepted ? CircleCheck : CircleX;

  return (
    <div className="grid overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] text-left shadow-[0_24px_60px_-24px_rgb(0_0_0/0.3)] md:grid-cols-2">
      <section aria-label="What your server signs" className="min-w-0 p-5 sm:p-7">
        <p className="text-sm text-[var(--text-muted)]">Your server signs</p>
        <h2 className="mt-1 text-xl font-bold tracking-[-0.018em]">Order 42 arrived</h2>
        <dl className="m-0 mt-4 grid">
          <Fact name="Order" changed={attempt === 'changed'}>
            {attempt === 'changed' ? '43, changed after signing' : '42'}
          </Fact>
          <Fact name="For" changed={attempt === 'elsewhere'}>
            {attempt === 'elsewhere' ? 'Sent to another contract' : 'Your contract, on Testnet'}
          </Fact>
          <Fact name="Valid for" changed={attempt === 'late'}>
            {attempt === 'late' ? 'Expired' : `${LIFETIME_MINUTES} minutes`}
          </Fact>
          <Fact name="Uses" changed={attempt === 'again'}>
            {attempt === 'again' ? 'Already used' : 'One'}
          </Fact>
          <Fact name="Signature">
            <span className="font-mono font-normal">{short(fact.signatureHex)}</span>
          </Fact>
        </dl>
      </section>

      <section
        aria-label="What your contract answers"
        className="flex min-w-0 flex-col border-t border-[var(--border)] bg-[var(--bg-subtle)] p-5 sm:p-7 md:border-l md:border-t-0"
      >
        <p className="text-sm text-[var(--text-muted)]">Your contract answers</p>
        <div role="status" className="min-h-36">
          <p
            className={`mt-1 flex items-center gap-2 text-xl font-bold tracking-[-0.018em] ${
              answer.accepted ? 'text-[var(--ok)]' : 'text-[var(--bad)]'
            }`}
          >
            <Icon className="h-5.5 w-5.5" aria-hidden="true" />
            {now.title}
          </p>
          {answer.code ? <p className="mt-2 font-mono text-sm [overflow-wrap:anywhere]">{answer.code}</p> : null}
          <p className="mt-2 text-[var(--text-muted)]">{now.body}</p>
        </div>
        <div role="group" aria-label="Try to fool the contract" className="mt-auto flex flex-wrap gap-2 pt-5">
          {ATTEMPTS.map((a) => (
            <button
              key={a.id}
              type="button"
              aria-pressed={a.id === attempt}
              onClick={() => setAttempt(a.id)}
              className={`min-h-10 cursor-pointer rounded-full border px-4 text-sm font-medium transition-colors ${
                a.id === attempt
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                  : 'border-[var(--border-strong)] bg-[var(--surface)] hover:bg-[var(--fill)]'
              }`}
            >
              {a.label}
            </button>
          ))}
        </div>
      </section>
      <p className="border-t border-[var(--border)] px-5 py-3.5 text-sm text-[var(--text-muted)] sm:px-7 md:col-span-2">
        This page signs and checks a real claim with a throwaway key. Only the contract’s memory of used claims is
        imitated.{' '}
        <a href={hrefFor('evidence')} className="text-[var(--accent-text)]">
          See it on Testnet
        </a>
      </p>
    </div>
  );
}
