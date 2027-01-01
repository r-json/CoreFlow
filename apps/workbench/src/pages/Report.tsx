import { CircleCheck } from 'lucide-react';
import { useState } from 'react';
import { Button, Glyph, LinkButton, Row, Title } from '../components/kit';
import { formatTime, PAGE, PracticeNote, TryExample } from '../components/Practice';
import { CONFIRMATION_CONTEXT, countOf, formatUsdc, toCsv, totals, type Person, type Program } from '../lib/programs';
import { hrefFor } from '../lib/router';
import { usePrograms } from '../programsStore';
import { useHandoff } from '../state';

export function Report() {
  const { programs, clear } = usePrograms();
  const [confirming, setConfirming] = useState(false);
  const sum = totals(programs);

  function download() {
    const url = URL.createObjectURL(new Blob([toCsv(programs)], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'coreflow-practice-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className={PAGE}>
      <Title
        lede="Who was paid, who confirmed it, and the proof for each payment."
        actions={
          programs.length ? (
            <Button look="secondary" onClick={download}>
              Download CSV
            </Button>
          ) : null
        }
      >
        Report
      </Title>
      <PracticeNote />
      {programs.length ? (
        <>
          <dl className="m-0 grid grid-cols-3 gap-px overflow-hidden rounded-2xl bg-[var(--border)]">
            {(
              [
                ['Paid', sum.paid],
                ['Waiting', sum.waiting],
                ['Returned', sum.returned],
              ] as const
            ).map(([label, cents]) => (
              <div key={label} className="bg-[var(--surface)] px-4 py-4 sm:px-5">
                <dt className="text-sm text-[var(--text-muted)]">{label}</dt>
                <dd className="m-0 font-bold tabular-nums sm:text-xl">{formatUsdc(cents)}</dd>
              </div>
            ))}
          </dl>
          {programs.map((p) => (
            <section key={p.id} className="grid gap-2">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 px-1">
                <h2 className="text-xl font-bold tracking-[-0.018em]">{p.name}</h2>
                <p className="text-sm text-[var(--text-muted)]">
                  {countOf(p, 'paid')} of {p.people.length} paid
                </p>
              </div>
              <div className="group-list overflow-hidden rounded-2xl bg-[var(--surface)]">
                {countOf(p, 'paid') ? (
                  p.people.filter((x) => x.confirmation).map((x) => <Receipt key={x.ref} program={p} person={x} />)
                ) : (
                  <Row title="Nobody has been paid yet" detail={`Waiting for ${p.confirmer}`} />
                )}
              </div>
            </section>
          ))}
          <div className="flex flex-wrap items-center gap-3">
            {confirming ? (
              <>
                <p className="text-sm">Remove all practice programs from this browser?</p>
                <Button
                  look="secondary"
                  onClick={() => {
                    clear();
                    setConfirming(false);
                  }}
                >
                  Remove all
                </Button>
                <Button look="plain" onClick={() => setConfirming(false)}>
                  Keep them
                </Button>
              </>
            ) : (
              <Button look="plain" onClick={() => setConfirming(true)}>
                Clear practice data
              </Button>
            )}
          </div>
        </>
      ) : (
        <section className="grid justify-items-start gap-3 rounded-2xl bg-[var(--surface)] p-6 sm:p-8">
          <h2 className="text-xl font-bold tracking-[-0.018em]">Nothing to report yet</h2>
          <p className="text-[var(--text-muted)]">
            Once someone is confirmed, this page shows who was paid, who confirmed it, and a proof anyone can check.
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

function Receipt({ program, person }: { program: Program; person: Person }) {
  const { openInVerify } = useHandoff();
  const proof = person.confirmation!;
  return (
    <details className="group-row">
      <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
        <Row
          lead={<Glyph icon={CircleCheck} color="green" />}
          title={person.name}
          detail={`${program.confirmer}, ${formatTime(proof.at)}`}
          trail={
            <span className="grid text-sm">
              <span className="tabular-nums">{formatUsdc(program.cents)}</span>
              <span className="text-[var(--accent-text)]">Proof</span>
            </span>
          }
        />
      </summary>
      <div className="grid gap-3 px-4 pb-5 pl-[3.875rem] text-sm">
        <p className="text-[var(--text-muted)]">
          {program.confirmer} signed that this person {program.condition}. The signed proof holds no name and no ID
          number.
        </p>
        <code className="rounded-lg bg-[var(--surface-2)] p-3 text-xs [overflow-wrap:anywhere]">
          {proof.signatureHex}
        </code>
        <Button
          look="plain"
          className="justify-self-start"
          onClick={() =>
            openInVerify({
              claimJSON: JSON.stringify(proof.claim, null, 2),
              signatureHex: proof.signatureHex,
              passphrase: CONFIRMATION_CONTEXT.networkPassphrase,
              contractId: CONFIRMATION_CONTEXT.contractId,
              at: proof.claim.issued_at,
              source: 'a practice confirmation',
            })
          }
        >
          Check this proof yourself
        </Button>
      </div>
    </details>
  );
}
