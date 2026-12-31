import { ArrowLeft, Plus } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Button, Group, LinkButton, Row, StatusLabel, Title } from '../components/kit';
import { formatDate, formatTime, PAGE, PracticeNote } from '../components/Practice';
import { Field } from '../components/ui';
import {
  canReturn,
  countOf,
  createProgram,
  exampleProgram,
  formatUsdc,
  MAX_PEOPLE,
  parsePeople,
  parseUsdc,
  returnRemaining,
  totals,
  type Program,
} from '../lib/programs';
import { hrefFor, useSubpath } from '../lib/router';
import { usePrograms } from '../programsStore';

const open = (id: string) => {
  window.location.hash = hrefFor('programs', id);
};
const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;

export function Programs() {
  const subpath = useSubpath();
  const { programs } = usePrograms();
  if (subpath === 'new') return <NewProgramForm />;
  if (subpath) {
    const program = programs.find((p) => p.id === subpath);
    return program ? <ProgramDetail program={program} /> : <NotFound />;
  }
  return <ProgramList />;
}

function Back() {
  return (
    <a
      href={hrefFor('programs')}
      className="inline-flex min-h-10 w-fit items-center gap-1.5 text-sm text-[var(--accent-text)] no-underline hover:underline"
    >
      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      Programs
    </a>
  );
}

function NotFound() {
  return (
    <div className={PAGE}>
      <Back />
      <Title lede="It may have been cleared, or made in another browser.">Program not found</Title>
    </div>
  );
}

function ProgramList() {
  const { programs, add } = usePrograms();
  const sum = totals(programs);

  function tryExample() {
    const p = exampleProgram();
    add(p);
    open(p.id);
  }

  return (
    <div className={PAGE}>
      <Title
        actions={
          <LinkButton href={hrefFor('programs', 'new')}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            New program
          </LinkButton>
        }
      >
        Programs
      </Title>
      <PracticeNote />
      {programs.length === 0 ? (
        <section className="grid justify-items-start gap-4 rounded-2xl bg-[var(--surface)] p-6 sm:p-8">
          <h2 className="text-2xl font-bold tracking-[-0.02em]">Pay people when their school or clinic confirms</h2>
          <ol className="m-0 grid list-decimal gap-1.5 pl-5 text-[var(--text-muted)]">
            <li>You add the people and set the money aside.</li>
            <li>The school, clinic or trainer confirms who qualifies.</li>
            <li>Each confirmed person is paid, once.</li>
          </ol>
          <Button onClick={tryExample}>Try an example</Button>
        </section>
      ) : (
        <>
          <dl className="m-0 grid grid-cols-2 gap-3">
            {(
              [
                ['Waiting for proof', sum.waiting],
                ['Paid out', sum.paid],
              ] as const
            ).map(([label, cents]) => (
              <div key={label} className="rounded-2xl bg-[var(--surface)] px-5 py-4">
                <dt className="text-sm text-[var(--text-muted)]">{label}</dt>
                <dd className="m-0 text-2xl font-bold tracking-[-0.02em] tabular-nums">{formatUsdc(cents)}</dd>
              </div>
            ))}
          </dl>
          <Group title="All programs">
            {programs.map((p) => (
              <Row
                key={p.id}
                href={hrefFor('programs', p.id)}
                title={p.name}
                detail={`${p.confirmer} · ${countOf(p, 'paid')} of ${people(p.people.length)} paid`}
                trail={<span className="tabular-nums">{formatUsdc(p.cents * p.people.length)}</span>}
              />
            ))}
          </Group>
        </>
      )}
    </div>
  );
}

const DAY = 86_400_000;
const isoDay = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/** The end of that day, in the visitor's own time zone. */
const endOfDay = (day: string) => new Date(`${day}T23:59:59`).getTime();

function NewProgramForm() {
  const { add } = usePrograms();
  const [name, setName] = useState('');
  const [confirmer, setConfirmer] = useState('');
  const [condition, setCondition] = useState('');
  const [amount, setAmount] = useState('');
  const [returnDay, setReturnDay] = useState(() => isoDay(Date.now() + 60 * DAY));
  const [text, setText] = useState('');
  const [tried, setTried] = useState(false);

  const cents = parseUsdc(amount);
  const list = useMemo(() => parsePeople(text), [text]);
  const until = endOfDay(returnDay);
  const errors = {
    name: name.trim() ? undefined : 'Name the program.',
    confirmer: confirmer.trim() ? undefined : 'Enter who confirms, such as the school.',
    condition: condition.trim() ? undefined : 'Say what they confirm.',
    amount: cents ? undefined : 'Enter an amount, such as 150 or 150.50.',
    returnDay: Number.isFinite(until) && until > Date.now() ? undefined : 'Choose today or a later date.',
    people: list.unreadable.length
      ? `Add a name and an ID to: ${list.unreadable.slice(0, 3).join(' / ')}`
      : list.people.length === 0
        ? 'Add at least one person.'
        : list.people.length > MAX_PEOPLE
          ? `Practice programs hold up to ${MAX_PEOPLE} people.`
          : undefined,
  };
  const valid = Object.values(errors).every((e) => !e);
  const show = (e?: string) => (tried ? e : undefined);

  function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (!valid) return;
    const p = createProgram({ name, confirmer, condition, cents: cents!, returnAfter: until, people: list.people });
    add(p);
    open(p.id);
  }

  const input = (label: string, value: string, set: (v: string) => void, error?: string, extra: object = {}) => (
    <Field label={label} error={show(error)}>
      {({ id, describedBy, invalid }) => (
        <input
          id={id}
          className="wb-input"
          value={value}
          maxLength={80}
          autoComplete="off"
          aria-describedby={describedBy}
          aria-invalid={invalid}
          onChange={(e) => set(e.target.value)}
          {...extra}
        />
      )}
    </Field>
  );

  return (
    <form className={PAGE} onSubmit={submit} noValidate>
      <div>
        <Back />
        <Title>New program</Title>
      </div>
      <PracticeNote />
      <section className="grid gap-5 rounded-2xl bg-[var(--surface)] p-5 sm:p-6">
        {input('Program name', name, setName, errors.name, { placeholder: 'Tuition support, second semester' })}
        <div className="grid gap-5 sm:grid-cols-2">
          {input('Who confirms?', confirmer, setConfirmer, errors.confirmer, { placeholder: 'San Isidro College' })}
          {input('What do they confirm? Each person…', condition, setCondition, errors.condition, {
            placeholder: 'is enrolled this semester',
          })}
        </div>
      </section>

      <section className="grid gap-4 rounded-2xl bg-[var(--surface)] p-5 sm:p-6">
        <Field label="People" error={show(errors.people)}>
          {({ id, describedBy, invalid }) => (
            <textarea
              id={id}
              className="wb-textarea !min-h-40"
              value={text}
              spellCheck={false}
              aria-describedby={`${describedBy ?? ''} people-help`.trim()}
              aria-invalid={invalid}
              onChange={(e) => setText(e.target.value)}
              placeholder={'Maria Santos, 2024-0117\nPaolo Reyes, 2024-0231'}
            />
          )}
        </Field>
        <p id="people-help" className="text-sm text-[var(--text-muted)]">
          One person per line: name, then the ID the school or clinic uses. You can paste two columns from a
          spreadsheet. Use made-up people here.
        </p>
        <div aria-live="polite" className="grid gap-2 empty:hidden">
          {list.repeated.length ? (
            <p className="rounded-xl bg-[var(--warn-soft)] px-4 py-3 text-sm text-[var(--warn)]">
              <strong className="font-semibold">Left out {people(list.repeated.length)} listed twice:</strong>{' '}
              {list.repeated.map((p) => `${p.name} (${p.ref})`).join(', ')}.
            </p>
          ) : null}
          {list.sameName.length ? (
            <p className="rounded-xl bg-[var(--warn-soft)] px-4 py-3 text-sm text-[var(--warn)]">
              <strong className="font-semibold">Same name, different ID:</strong> {list.sameName.join(', ')}. Check that
              these are different people.
            </p>
          ) : null}
        </div>
      </section>

      <section className="grid gap-5 rounded-2xl bg-[var(--surface)] p-5 sm:grid-cols-2 sm:p-6">
        {input('USDC for each person', amount, setAmount, errors.amount, { inputMode: 'decimal', maxLength: 16 })}
        <div>
          {input('Return date', returnDay, setReturnDay, errors.returnDay, { type: 'date', min: isoDay(Date.now()) })}
          <p className="mt-2 text-sm text-[var(--text-muted)]">After this date you can take back what is left.</p>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-xl font-bold tabular-nums">
          {cents && list.people.length ? (
            <>
              {formatUsdc(cents * list.people.length)}{' '}
              <span className="text-base font-normal text-[var(--text-muted)]">for {people(list.people.length)}</span>
            </>
          ) : null}
        </p>
        <Button type="submit" large>
          Set aside
        </Button>
      </div>
      {tried && !valid ? (
        <p role="alert" className="text-sm text-[var(--bad)]">
          Fix the marked fields to continue.
        </p>
      ) : null}
    </form>
  );
}

function ProgramDetail({ program }: { program: Program }) {
  const { replace } = usePrograms();
  const waiting = countOf(program, 'waiting');

  return (
    <div className={PAGE}>
      <div>
        <Back />
        <Title
          lede={`${formatUsdc(program.cents)} for each person, once ${program.confirmer} confirms that they qualify.`}
        >
          {program.name}
        </Title>
      </div>
      <PracticeNote />
      <Group
        title={`${countOf(program, 'paid')} of ${people(program.people.length)} paid`}
        note={waiting ? `You can take back what is still waiting after ${formatDate(program.returnAfter)}.` : undefined}
      >
        {program.people.map((p) => (
          <Row
            key={p.ref}
            title={p.name}
            detail={
              p.confirmation
                ? `${p.ref} · confirmed ${formatTime(p.confirmation.at)}`
                : p.returnedAt
                  ? `${p.ref} · returned ${formatTime(p.returnedAt)}`
                  : p.ref
            }
            trail={<StatusLabel status={p.status} />}
          />
        ))}
      </Group>
      <div className="flex flex-wrap gap-3">
        {waiting ? (
          <LinkButton href={hrefFor('confirm', program.id)}>See what {program.confirmer} sees</LinkButton>
        ) : (
          <LinkButton href={hrefFor('report')}>Open the report</LinkButton>
        )}
        {canReturn(program) ? (
          <Button look="secondary" onClick={() => replace(returnRemaining(program))}>
            Take back {formatUsdc(waiting * program.cents)}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
