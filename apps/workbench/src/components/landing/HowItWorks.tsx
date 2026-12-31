import { motion } from 'framer-motion';
import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { SPRING } from '../../lib/motion';
import { Row, StatusLabel } from '../kit';

interface Step {
  tab: string;
  title: string;
  body: string;
  panel: ReactNode;
}

const PAID = { trail: <StatusLabel status="paid" /> };
const WAITING = { trail: <StatusLabel status="waiting" /> };

const STEPS: Step[] = [
  {
    tab: 'Add people',
    title: 'Paste your list',
    body: 'Two columns from a spreadsheet are enough: a name and a student or patient number. If a number appears twice, the second one is left out and you are told.',
    panel: (
      <>
        <Row title="Maria Santos" detail="2024-0117" />
        <Row title="Paolo Reyes" detail="2024-0231" />
        <p className="m-4 rounded-xl bg-[var(--warn-soft)] px-4 py-3 text-sm text-[var(--warn)]">
          Left out 1 person listed twice: Maria L. Santos (2024 0117).
        </p>
      </>
    ),
  },
  {
    tab: 'Set money aside',
    title: 'The money waits',
    body: 'Each person’s share is set aside from the start, so the school can see it is there. You choose a date after which you can take back whatever is left.',
    panel: (
      <>
        <Row title="Maria Santos" detail="150 USDC" {...WAITING} />
        <Row title="Paolo Reyes" detail="150 USDC" {...WAITING} />
        <Row title="Aileen Cruz" detail="150 USDC" {...WAITING} />
      </>
    ),
  },
  {
    tab: 'School confirms',
    title: 'The people who know, decide',
    body: 'The registrar ticks who is enrolled and presses one button. That signs a proof. The school does not need a crypto wallet or any crypto of its own.',
    panel: (
      <div className="grid gap-3 p-5">
        <p className="text-xl font-bold tracking-[-0.018em]">Who is enrolled this semester?</p>
        {['Maria Santos', 'Paolo Reyes'].map((n) => (
          <p key={n} className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="grid h-5 w-5 place-items-center rounded-md bg-[var(--accent)] text-xs text-white"
            >
              ✓
            </span>
            {n}
          </p>
        ))}
        <p className="flex items-center gap-3">
          <span aria-hidden="true" className="h-5 w-5 rounded-md border border-[var(--border-strong)]" />
          Aileen Cruz
        </p>
      </div>
    ),
  },
  {
    tab: 'Paid once',
    title: 'Everyone is paid once',
    body: 'Each person can be paid one time in each program. If someone signs for the same person again, the second payment is refused. Every payment keeps its proof.',
    panel: (
      <>
        <Row title="Maria Santos" detail="Confirmed by San Isidro College" {...PAID} />
        <Row title="Paolo Reyes" detail="Confirmed by San Isidro College" {...PAID} />
        <p className="m-4 rounded-xl bg-[var(--bad-soft)] px-4 py-3 text-sm text-[var(--bad)]">
          Refused. Maria Santos was already paid in this program.
        </p>
      </>
    ),
  },
];

export function HowItWorks() {
  const [active, setActive] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const step = STEPS[active]!;

  function onKeyDown(e: KeyboardEvent) {
    const move = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!move) return;
    e.preventDefault();
    const next = (active + move + STEPS.length) % STEPS.length;
    setActive(next);
    tabs.current[next]?.focus();
  }

  return (
    <div className="rounded-3xl bg-[var(--bg-subtle)] p-3 shadow-[inset_0_1px_4px_rgb(0_0_0/0.07)] sm:p-5">
      <div
        role="tablist"
        aria-label="How it works"
        onKeyDown={onKeyDown}
        className="grid grid-cols-2 gap-1 sm:grid-cols-4"
      >
        {STEPS.map((s, i) => (
          <button
            key={s.tab}
            ref={(el) => {
              tabs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`how-tab-${i}`}
            aria-selected={i === active}
            aria-controls="how-panel"
            tabIndex={i === active ? 0 : -1}
            onClick={() => setActive(i)}
            className={`relative min-h-11 cursor-pointer rounded-full px-3 text-sm font-medium ${
              i === active ? 'text-[var(--text)]' : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            {i === active ? (
              <motion.span
                layoutId="how-tab"
                transition={SPRING.subtle}
                className="absolute inset-0 rounded-full bg-[var(--surface)] shadow-[0_1px_4px_rgb(0_0_0/0.12)]"
              />
            ) : null}
            <span className="relative">{s.tab}</span>
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id="how-panel"
        aria-labelledby={`how-tab-${active}`}
        className="mt-3 grid items-center gap-8 rounded-2xl bg-[var(--surface)] p-6 sm:mt-5 sm:p-10 md:min-h-96 md:grid-cols-2 md:gap-14"
      >
        <div>
          <h3 className="text-2xl font-bold tracking-[-0.025em] sm:text-3xl">{step.title}</h3>
          <p className="mt-3 text-[var(--text-muted)]">{step.body}</p>
        </div>
        <motion.div
          key={active}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={SPRING.subtle}
          className="group-list min-w-0 rounded-2xl border border-[var(--border)] py-1 shadow-[0_18px_44px_-20px_rgb(0_0_0/0.25)]"
        >
          {step.panel}
        </motion.div>
      </div>
    </div>
  );
}
