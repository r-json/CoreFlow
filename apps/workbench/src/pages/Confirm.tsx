import { ConfirmCard } from '../components/ConfirmCard';
import { Group, LinkButton, Row, Title } from '../components/kit';
import { PAGE, PracticeNote, TryExample } from '../components/Practice';
import { countOf } from '../lib/programs';
import { hrefFor, useSubpath } from '../lib/router';
import { usePrograms } from '../programsStore';

export function Confirm() {
  const id = useSubpath();
  const { programs, replace } = usePrograms();
  const waiting = programs.filter((p) => countOf(p, 'waiting'));
  const program = programs.find((p) => p.id === id) ?? (waiting.length === 1 ? waiting[0] : undefined);

  return (
    <div className={PAGE}>
      <Title
        lede={
          program
            ? `What ${program.confirmer} sees. They tick who qualifies. They never need a crypto wallet.`
            : 'What a school, clinic or trainer sees. They tick who qualifies, and those people are paid.'
        }
      >
        Confirm
      </Title>
      <PracticeNote />
      {program ? (
        <>
          <section className="rounded-2xl bg-[var(--surface)] p-5 sm:p-6">
            <p className="mb-1 text-sm text-[var(--text-muted)]">{program.name}</p>
            <ConfirmCard key={program.id} program={program} onChange={replace} />
          </section>
          <div className="flex flex-wrap gap-3">
            <LinkButton look="secondary" href={hrefFor('programs', program.id)}>
              Back to the program
            </LinkButton>
            <LinkButton look="secondary" href={hrefFor('report')}>
              Open the report
            </LinkButton>
          </div>
        </>
      ) : waiting.length ? (
        <Group title="Choose a program">
          {waiting.map((p) => (
            <Row
              key={p.id}
              href={hrefFor('confirm', p.id)}
              title={p.name}
              detail={p.confirmer}
              trail={<span className="text-sm">{countOf(p, 'waiting')} waiting</span>}
            />
          ))}
        </Group>
      ) : (
        <section className="grid justify-items-start gap-3 rounded-2xl bg-[var(--surface)] p-6 sm:p-8">
          <h2 className="text-xl font-bold tracking-[-0.018em]">Nobody to confirm</h2>
          <p className="text-[var(--text-muted)]">
            People in your programs appear here until someone confirms them. The example has four students waiting.
          </p>
          <div className="mt-1 flex flex-wrap gap-3">
            <TryExample route="confirm" />
            <LinkButton href={hrefFor('programs')} look="secondary">
              Go to programs
            </LinkButton>
          </div>
        </section>
      )}
    </div>
  );
}
