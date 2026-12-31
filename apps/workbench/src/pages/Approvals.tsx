import { CircleCheck } from 'lucide-react';
import { useState } from 'react';
import { Button, Glyph, Group, LinkButton, Row, Title } from '../components/kit';
import { formatTime, PAGE, PracticeNote } from '../components/Practice';
import {
  APPROVAL_CONTEXT,
  approveStage,
  formatUsdc,
  pendingApprovals,
  type Payment,
  type Stage,
} from '../lib/payments';
import { hrefFor } from '../lib/router';
import { usePayments } from '../paymentsStore';
import { useHandoff } from '../state';

export function Approvals() {
  const { payments, replace } = usePayments();
  const [doneId, setDoneId] = useState<string>();
  const waiting = pendingApprovals(payments);
  const approved = payments
    .flatMap((payment) => payment.stages.filter((s) => s.approval).map((stage) => ({ payment, stage })))
    .sort((a, b) => b.stage.approval!.at - a.stage.approval!.at);
  const latest = approved.find(({ payment, stage }) => `${payment.id}/${stage.id}` === doneId);

  function approve(payment: Payment, stage: Stage) {
    replace(approveStage(payment, stage.id));
    setDoneId(`${payment.id}/${stage.id}`);
  }

  return (
    <div className={PAGE}>
      <Title lede="What an approver sees. They check the work, then approve. They never need a crypto wallet.">
        Approvals
      </Title>
      <PracticeNote />
      <div aria-live="polite">
        {latest ? (
          <p className="rounded-2xl bg-[var(--ok-soft)] px-5 py-4 text-[var(--ok)]">
            <strong className="font-semibold">
              {latest.payment.recipient} was paid {formatUsdc(latest.stage.cents)}.
            </strong>{' '}
            This approval cannot be used again.
          </p>
        ) : null}
      </div>

      {waiting.map(({ payment, stage }) => (
        <article key={`${payment.id}/${stage.id}`} className="grid gap-4 rounded-2xl bg-[var(--surface)] p-5 sm:p-6">
          <div>
            <p className="text-sm text-[var(--text-muted)]">{payment.title}</p>
            <h2 className="text-xl font-bold tracking-[-0.018em] [overflow-wrap:anywhere]">
              {payment.approver}, is “{stage.title}” finished?
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button onClick={() => approve(payment, stage)}>Approve and pay {formatUsdc(stage.cents)}</Button>
            <p className="text-sm text-[var(--text-muted)]">Goes to {payment.recipient} only.</p>
          </div>
        </article>
      ))}

      {waiting.length === 0 ? (
        <section className="grid justify-items-start gap-3 rounded-2xl bg-[var(--surface)] p-6 sm:p-8">
          <h2 className="text-xl font-bold tracking-[-0.018em]">Nothing to approve</h2>
          <p className="text-[var(--text-muted)]">Payments you set aside appear here until someone approves them.</p>
          <LinkButton href={hrefFor('payments')} look="secondary">
            Go to payments
          </LinkButton>
        </section>
      ) : null}

      {approved.length ? (
        <Group title="Approved">
          {approved.map(({ payment, stage }) => (
            <Receipt key={`${payment.id}/${stage.id}`} payment={payment} stage={stage} />
          ))}
        </Group>
      ) : null}
    </div>
  );
}

function Receipt({ payment, stage }: { payment: Payment; stage: Stage }) {
  const { openInVerify } = useHandoff();
  const approval = stage.approval!;
  return (
    <details className="group-row">
      <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
        <Row
          lead={<Glyph icon={CircleCheck} color="green" />}
          title={`${payment.title}: ${stage.title}`}
          detail={`${approval.by}, ${formatTime(approval.at)}`}
          trail={
            <span className="grid text-sm">
              <span className="tabular-nums">{formatUsdc(stage.cents)}</span>
              <span className="text-[var(--accent-text)]">Proof</span>
            </span>
          }
        />
      </summary>
      <div className="grid gap-3 px-4 pb-5 pl-[3.875rem] text-sm">
        <p className="text-[var(--text-muted)]">
          The approval is a digital signature for this stage and amount. A contract accepts it once, and only for 15
          minutes.
        </p>
        <code className="rounded-lg bg-[var(--surface-2)] p-3 text-xs [overflow-wrap:anywhere]">
          {approval.signatureHex}
        </code>
        <Button
          look="plain"
          className="justify-self-start"
          onClick={() =>
            openInVerify({
              claimJSON: JSON.stringify(approval.claim, null, 2),
              signatureHex: approval.signatureHex,
              passphrase: APPROVAL_CONTEXT.networkPassphrase,
              contractId: APPROVAL_CONTEXT.contractId,
              at: approval.claim.issued_at,
              source: 'a practice approval',
            })
          }
        >
          Check this proof yourself
        </Button>
      </div>
    </details>
  );
}
