import { ArrowDownLeft, CircleCheck, Lock } from 'lucide-react';
import { useState } from 'react';
import { Button, Glyph, Group, LinkButton, Row, Title } from '../components/kit';
import { formatTime, PAGE, PracticeNote } from '../components/Practice';
import { activityOf, formatUsdc, toCsv, type StageStatus } from '../lib/payments';
import { hrefFor } from '../lib/router';
import { usePayments } from '../paymentsStore';

const GLYPH: Record<StageStatus, [typeof Lock, string]> = {
  held: [Lock, 'orange'],
  paid: [CircleCheck, 'green'],
  returned: [ArrowDownLeft, 'gray'],
};

export function Activity() {
  const { payments, clear } = usePayments();
  const [confirming, setConfirming] = useState(false);
  const events = activityOf(payments);

  function download() {
    const url = URL.createObjectURL(new Blob([toCsv(events)], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'coreflow-practice-activity.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className={PAGE}>
      <Title
        lede="Every payment and approval, newest first."
        actions={
          events.length ? (
            <Button look="secondary" onClick={download}>
              Download CSV
            </Button>
          ) : null
        }
      >
        Activity
      </Title>
      <PracticeNote />
      {events.length ? (
        <>
          <Group>
            {events.map((e, i) => {
              const [icon, color] = GLYPH[e.kind];
              return (
                <Row
                  key={i}
                  href={hrefFor('payments', e.payment.id)}
                  lead={<Glyph icon={icon} color={color} />}
                  title={e.payment.title}
                  detail={`${e.detail} · ${formatTime(e.at)}`}
                  trail={<span className="tabular-nums">{formatUsdc(e.cents)}</span>}
                />
              );
            })}
          </Group>
          <div className="flex flex-wrap items-center gap-3">
            {confirming ? (
              <>
                <p className="text-sm">Remove all practice payments from this browser?</p>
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
          <h2 className="text-xl font-bold tracking-[-0.018em]">No activity yet</h2>
          <LinkButton href={hrefFor('payments')} look="secondary">
            Go to payments
          </LinkButton>
        </section>
      )}
    </div>
  );
}
