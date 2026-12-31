import { useState } from 'react';
import { approveStage, examplePayment, formatUsdc, totals } from '../../lib/payments';
import { Button, Row, StatusLabel } from '../kit';

/** The real approval flow in miniature: the button signs and checks a claim, in the page. */
export function HeroDemo() {
  const [payment, setPayment] = useState(() => examplePayment());
  const next = payment.stages.find((s) => s.status === 'held');
  const sum = totals([payment]);

  return (
    <div className="relative mx-auto max-w-4xl rounded-3xl bg-[var(--bg-subtle)] p-4 text-left sm:p-10">
      <div className="grid items-start gap-4 md:grid-cols-[1.25fr_1fr] md:gap-0">
        <section
          aria-label="What you see"
          className="min-w-0 rounded-2xl bg-[var(--surface)] shadow-[0_1px_3px_rgb(0_0_0/0.08)]"
        >
          <header className="flex items-baseline justify-between gap-3 px-4 pt-4">
            <h2 className="text-lg font-bold tracking-[-0.015em]">{payment.title}</h2>
            <p className="text-sm tabular-nums text-[var(--text-muted)]">{formatUsdc(sum.held)} set aside</p>
          </header>
          <div className="group-list pb-1 pt-1 md:pr-10">
            {payment.stages.map((s) => (
              <Row key={s.id} title={s.title} detail={formatUsdc(s.cents)} trail={<StatusLabel status={s.status} />} />
            ))}
          </div>
        </section>

        <section
          aria-label="What the approver sees"
          className="relative grid min-h-60 content-between gap-5 rounded-2xl bg-[var(--surface)] p-5 shadow-[0_18px_50px_-12px_rgb(0_0_0/0.28)] md:-ml-8 md:mt-14"
        >
          <div aria-live="polite">
            <p className="text-sm text-[var(--text-muted)]">To {payment.approver}</p>
            {next ? (
              <p className="mt-1 text-xl font-bold leading-snug tracking-[-0.018em]">Is “{next.title}” finished?</p>
            ) : (
              <p className="mt-1 text-xl font-bold leading-snug tracking-[-0.018em]">
                All done. {payment.recipient} was paid {formatUsdc(sum.paid)}.
              </p>
            )}
            {next && sum.paid > 0 ? (
              <p className="mt-2 text-sm text-[var(--ok)]">
                {payment.recipient} has been paid {formatUsdc(sum.paid)} so far.
              </p>
            ) : null}
          </div>
          {next ? (
            <Button large className="w-full" onClick={() => setPayment((p) => approveStage(p, next.id))}>
              Approve and pay {formatUsdc(next.cents)}
            </Button>
          ) : (
            <Button large look="secondary" className="w-full" onClick={() => setPayment(examplePayment())}>
              Start again
            </Button>
          )}
        </section>
      </div>
      <p className="mt-5 text-center text-sm text-[var(--text-muted)]">Try it. This is practice, so no money moves.</p>
    </div>
  );
}
