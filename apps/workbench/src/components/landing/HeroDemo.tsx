import { useState } from 'react';
import { countOf, exampleProgram, formatUsdc } from '../../lib/programs';
import { ConfirmCard } from '../ConfirmCard';
import { Row, StatusLabel } from '../kit';

/** The product in miniature: confirming signs and checks a real claim, in the page. */
export function HeroDemo() {
  const [program, setProgram] = useState(() => exampleProgram());

  return (
    <div className="relative mx-auto grid max-w-4xl items-start gap-4 text-left md:grid-cols-[1.1fr_1fr] md:gap-0">
      <section
        aria-label="What the funder sees"
        className="min-w-0 rounded-3xl border border-[var(--border)] bg-[var(--surface)] pb-2 md:pr-8"
      >
        <header className="px-4 pt-5">
          <p className="text-sm text-[var(--text-muted)]">You, the funder</p>
          <h2 className="text-lg font-bold tracking-[-0.015em]">{program.name}</h2>
          <p className="text-sm tabular-nums text-[var(--text-muted)]">
            {formatUsdc(countOf(program, 'waiting') * program.cents)} waiting,{' '}
            {formatUsdc(countOf(program, 'paid') * program.cents)} paid
          </p>
        </header>
        <div className="group-list pt-2">
          {program.people.map((p) => (
            <Row
              key={p.ref}
              title={p.name}
              detail={formatUsdc(program.cents)}
              trail={<StatusLabel status={p.status} />}
            />
          ))}
        </div>
      </section>

      <section
        aria-label="What the school sees"
        className="min-w-0 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[0_24px_60px_-18px_rgb(0_0_0/0.3)] md:-ml-6 md:mt-12"
      >
        <p className="mb-1 text-sm text-[var(--text-muted)]">{program.confirmer}, the school</p>
        <ConfirmCard program={program} onChange={setProgram} preselect={program.people.slice(0, 2).map((p) => p.ref)} />
      </section>
    </div>
  );
}
