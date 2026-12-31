import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Button, Group, LinkButton, Row, StatusLabel, Title } from '../components/kit';
import { formatDate, formatTime, PAGE, PracticeNote } from '../components/Practice';
import { Field } from '../components/ui';
import {
  canRefund,
  createPayment,
  examplePayment,
  formatUsdc,
  parseUsdc,
  paymentTotal,
  refundRemaining,
  totals,
  type Payment,
} from '../lib/payments';
import { hrefFor, useSubpath } from '../lib/router';
import { usePayments } from '../paymentsStore';

const open = (id: string) => {
  window.location.hash = hrefFor('payments', id);
};

export function Payments() {
  const subpath = useSubpath();
  const { payments } = usePayments();
  if (subpath === 'new') return <NewPaymentForm />;
  if (subpath) {
    const payment = payments.find((p) => p.id === subpath);
    return payment ? <PaymentDetail payment={payment} /> : <NotFound />;
  }
  return <PaymentList />;
}

function Back() {
  return (
    <a
      href={hrefFor('payments')}
      className="inline-flex min-h-10 w-fit items-center gap-1.5 text-sm text-[var(--accent-text)] no-underline hover:underline"
    >
      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      Payments
    </a>
  );
}

function NotFound() {
  return (
    <div className={PAGE}>
      <Back />
      <Title lede="It may have been cleared, or made in another browser.">Payment not found</Title>
    </div>
  );
}

function progress(p: Payment): string {
  const paid = p.stages.filter((s) => s.status === 'paid').length;
  if (paid === p.stages.length) return 'Paid in full';
  if (p.stages.some((s) => s.status === 'returned')) return 'Closed';
  return p.stages.length === 1 ? `Waiting for ${p.approver}` : `${paid} of ${p.stages.length} stages paid`;
}

function PaymentList() {
  const { payments, add } = usePayments();
  const sum = totals(payments);

  function tryExample() {
    const p = examplePayment();
    add(p);
    open(p.id);
  }

  return (
    <div className={PAGE}>
      <Title
        actions={
          <LinkButton href={hrefFor('payments', 'new')}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            New payment
          </LinkButton>
        }
      >
        Payments
      </Title>
      <PracticeNote />
      {payments.length === 0 ? (
        <section className="grid justify-items-start gap-4 rounded-2xl bg-[var(--surface)] p-6 sm:p-8">
          <h2 className="text-2xl font-bold tracking-[-0.02em]">Set money aside, and pay on approval</h2>
          <ol className="m-0 grid list-decimal gap-1.5 pl-5 text-[var(--text-muted)]">
            <li>You set aside the full amount before work starts.</li>
            <li>The person you chose approves each finished stage.</li>
            <li>Your contractor is paid for that stage right away.</li>
          </ol>
          <Button onClick={tryExample}>Try an example</Button>
        </section>
      ) : (
        <>
          <dl className="m-0 grid grid-cols-2 gap-3">
            {(
              [
                ['Set aside', sum.held],
                ['Paid out', sum.paid],
              ] as const
            ).map(([label, cents]) => (
              <div key={label} className="rounded-2xl bg-[var(--surface)] px-5 py-4">
                <dt className="text-sm text-[var(--text-muted)]">{label}</dt>
                <dd className="m-0 text-2xl font-bold tracking-[-0.02em] tabular-nums">{formatUsdc(cents)}</dd>
              </div>
            ))}
          </dl>
          <Group title="All payments">
            {payments.map((p) => (
              <Row
                key={p.id}
                href={hrefFor('payments', p.id)}
                title={p.title}
                detail={`${p.recipient} · ${progress(p)}`}
                trail={<span className="tabular-nums">{formatUsdc(paymentTotal(p))}</span>}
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

function NewPaymentForm() {
  const { add } = usePayments();
  const [title, setTitle] = useState('');
  const [recipient, setRecipient] = useState('');
  const [approver, setApprover] = useState('');
  const [returnDay, setReturnDay] = useState(() => isoDay(Date.now() + 30 * DAY));
  const [stages, setStages] = useState([{ title: '', amount: '' }]);
  const [tried, setTried] = useState(false);

  const cents = stages.map((s) => parseUsdc(s.amount));
  const total = cents.reduce<number>((n, c) => n + (c ?? 0), 0);
  const errors = useMemo(() => {
    const until = endOfDay(returnDay);
    return {
      title: title.trim() ? undefined : 'Say what the payment is for.',
      recipient: recipient.trim() ? undefined : 'Enter who gets paid.',
      approver: !approver.trim()
        ? 'Enter who approves the work.'
        : approver.trim().toLowerCase() === recipient.trim().toLowerCase()
          ? 'The person being paid cannot approve their own work.'
          : undefined,
      returnDay: Number.isFinite(until) && until > Date.now() ? undefined : 'Choose today or a later date.',
      stages: stages.map((s, i) => ({
        title: stages.length === 1 || s.title.trim() ? undefined : 'Name this stage.',
        amount: cents[i] ? undefined : 'Enter an amount, such as 250 or 250.50.',
      })),
    };
  }, [title, recipient, approver, returnDay, stages, cents]);
  const valid =
    !errors.title &&
    !errors.recipient &&
    !errors.approver &&
    !errors.returnDay &&
    errors.stages.every((e) => !e.title && !e.amount);
  const show = (e?: string) => (tried ? e : undefined);

  function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (!valid) return;
    const p = createPayment({
      title,
      recipient,
      approver,
      refundAfter: endOfDay(returnDay),
      stages: stages.map((s, i) => ({ title: s.title.trim() || title, cents: cents[i]! })),
    });
    add(p);
    open(p.id);
  }

  const setStage = (i: number, patch: Partial<(typeof stages)[number]>) =>
    setStages((all) => all.map((s, j) => (j === i ? { ...s, ...patch } : s)));

  return (
    <form className={PAGE} onSubmit={submit} noValidate>
      <div>
        <Back />
        <Title>New payment</Title>
      </div>
      <PracticeNote />
      <section className="grid gap-5 rounded-2xl bg-[var(--surface)] p-5 sm:p-6">
        <Field label="What is it for?" error={show(errors.title)}>
          {({ id, describedBy, invalid }) => (
            <input
              id={id}
              className="wb-input"
              value={title}
              maxLength={80}
              aria-describedby={describedBy}
              aria-invalid={invalid}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Website redesign"
            />
          )}
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Who gets paid?" error={show(errors.recipient)}>
            {({ id, describedBy, invalid }) => (
              <input
                id={id}
                className="wb-input"
                value={recipient}
                maxLength={60}
                autoComplete="off"
                aria-describedby={describedBy}
                aria-invalid={invalid}
                onChange={(e) => setRecipient(e.target.value)}
              />
            )}
          </Field>
          <Field label="Who approves the work?" error={show(errors.approver)}>
            {({ id, describedBy, invalid }) => (
              <input
                id={id}
                className="wb-input"
                value={approver}
                maxLength={60}
                autoComplete="off"
                aria-describedby={describedBy}
                aria-invalid={invalid}
                onChange={(e) => setApprover(e.target.value)}
              />
            )}
          </Field>
        </div>
      </section>

      <section className="grid gap-4 rounded-2xl bg-[var(--surface)] p-5 sm:p-6">
        <h2 className="text-xl font-bold tracking-[-0.018em]">{stages.length === 1 ? 'Amount' : 'Stages'}</h2>
        {stages.map((s, i) => (
          <div key={i} className="flex items-start gap-3">
            {stages.length > 1 ? (
              <div className="min-w-0 flex-1">
                <Field label={`Stage ${i + 1}`} error={show(errors.stages[i]?.title)}>
                  {({ id, describedBy, invalid }) => (
                    <input
                      id={id}
                      className="wb-input"
                      value={s.title}
                      maxLength={60}
                      aria-describedby={describedBy}
                      aria-invalid={invalid}
                      onChange={(e) => setStage(i, { title: e.target.value })}
                    />
                  )}
                </Field>
              </div>
            ) : null}
            <div className={stages.length > 1 ? 'w-28 shrink-0 sm:w-44' : 'w-full sm:w-60'}>
              <Field label="USDC" error={show(errors.stages[i]?.amount)}>
                {({ id, describedBy, invalid }) => (
                  <input
                    id={id}
                    className="wb-input tabular-nums"
                    inputMode="decimal"
                    value={s.amount}
                    maxLength={16}
                    aria-describedby={describedBy}
                    aria-invalid={invalid}
                    onChange={(e) => setStage(i, { amount: e.target.value })}
                  />
                )}
              </Field>
            </div>
            {stages.length > 1 ? (
              <button
                type="button"
                aria-label={`Remove stage ${i + 1}`}
                onClick={() => setStages((all) => all.filter((_, j) => j !== i))}
                className="mt-7 inline-flex h-11 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--bad)]"
              >
                <Trash2 className="h-4.5 w-4.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        ))}
        {stages.length < 12 ? (
          <Button
            look="plain"
            className="justify-self-start"
            onClick={() => setStages((all) => [...all, { title: '', amount: '' }])}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {stages.length === 1 ? 'Split into stages' : 'Add a stage'}
          </Button>
        ) : null}
      </section>

      <section className="rounded-2xl bg-[var(--surface)] p-5 sm:p-6">
        <div className="sm:w-60">
          <Field label="Return date" error={show(errors.returnDay)}>
            {({ id, describedBy, invalid }) => (
              <input
                id={id}
                type="date"
                className="wb-input"
                value={returnDay}
                min={isoDay(Date.now())}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                onChange={(e) => setReturnDay(e.target.value)}
              />
            )}
          </Field>
        </div>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          After this date you can take back anything that was not approved.
        </p>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-xl font-bold tabular-nums">{total ? formatUsdc(total) : null}</p>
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

function PaymentDetail({ payment }: { payment: Payment }) {
  const { replace } = usePayments();
  const sum = totals([payment]);
  const refundable = canRefund(payment);

  return (
    <div className={PAGE}>
      <div>
        <Back />
        <Title
          lede={`${formatUsdc(paymentTotal(payment))} for ${payment.recipient}. ${payment.approver} approves the work.`}
        >
          {payment.title}
        </Title>
      </div>
      <PracticeNote />
      <Group
        title={payment.stages.length === 1 ? 'Payment' : 'Stages'}
        note={
          sum.held > 0
            ? `If nobody approves by ${formatDate(payment.refundAfter)}, you can take the remaining money back.`
            : undefined
        }
      >
        {payment.stages.map((s) => (
          <Row
            key={s.id}
            title={s.title}
            detail={
              s.approval
                ? `Approved by ${s.approval.by}, ${formatTime(s.approval.at)}`
                : s.returnedAt
                  ? formatTime(s.returnedAt)
                  : formatUsdc(s.cents)
            }
            trail={<StatusLabel status={s.status} />}
          />
        ))}
      </Group>
      {sum.held > 0 ? (
        <div className="flex flex-wrap gap-3">
          <LinkButton href={hrefFor('approvals')}>See what {payment.approver} sees</LinkButton>
          {refundable ? (
            <Button look="secondary" onClick={() => replace(refundRemaining(payment))}>
              Take back {formatUsdc(sum.held)}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
