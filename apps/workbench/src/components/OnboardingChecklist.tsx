import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, BookOpen, CheckCircle2, ChevronDown, ChevronUp, Circle } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../auth';
import { DURATION, EASE, SPRING } from '../lib/motion';
import { navigate } from '../lib/router';

export function OnboardingChecklist() {
  const { authenticated, checklist, openTutorial, openSignInModal } = useAuth();
  const [collapsed, setCollapsed] = useState(false);

  const items = [
    {
      id: 'account',
      done: authenticated && checklist.accountConnected,
      label: 'Sign in with Google or Varial Wallet',
      actionLabel: authenticated ? 'Verified' : 'Sign in',
      onClick: () => {
        if (!authenticated) openSignInModal();
      },
    },
    {
      id: 'receipt',
      done: checklist.viewedReceipt,
      label: 'Inspect your Stellar registration transaction on Horizon / Explorer',
      actionLabel: 'View receipt',
      onClick: () => navigate('account'),
    },
    {
      id: 'compose',
      done: checklist.triedGuidedCompose,
      label: 'Compose and verify a 256-byte off-chain claim',
      actionLabel: 'Open Compose',
      onClick: () => navigate('compose'),
    },
    {
      id: 'attack',
      done: checklist.ranAttackSim,
      label: 'Run a tamper or replay (1106) verification check',
      actionLabel: 'Test checks',
      onClick: () => navigate('compose'),
    },
    {
      id: 'draft',
      done: checklist.savedDraft,
      label: 'Save a reusable claim draft to your Workspace',
      actionLabel: 'Save draft',
      onClick: () => navigate('compose'),
    },
    {
      id: 'pq',
      done: checklist.exploredPq,
      label: 'Verify FIPS 204 ML-DSA-65 in the Protocol 30 Post-Quantum Lab',
      actionLabel: 'Open PQ Lab',
      onClick: () => navigate('account'),
    },
  ];

  const completed = items.filter((i) => i.done).length;
  const pct = Math.round((completed / items.length) * 100);

  return (
    <section className="wb-card grid gap-3" aria-label="Onboarding checklist">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)]">
            <BookOpen className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-bold tracking-tight text-[var(--text)]">
              Setup Checklist ({completed}/{items.length})
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Track workspace activation, on-chain registration proof, and verification checks.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => openTutorial(0)}
            className="rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1 text-xs font-semibold text-[var(--text)] transition hover:bg-[var(--surface-2)] cursor-pointer"
          >
            Open Walkthrough
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-expanded={!collapsed}
            aria-label={collapsed ? 'Expand setup checklist' : 'Collapse setup checklist'}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-2)] cursor-pointer"
          >
            {collapsed ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
          </button>
        </div>
      </div>

      <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
        <motion.div
          className="h-full w-full origin-left rounded-full bg-[var(--accent)]"
          initial={false}
          animate={{ scaleX: pct / 100 }}
          transition={{ duration: DURATION.slow, ease: EASE.outExpo }}
        />
      </div>

      <AnimatePresence initial={false}>
        {!collapsed ? (
          <motion.ul
            key="checklist-items"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: DURATION.fast, ease: EASE.outExpo }}
            className="m-0 grid list-none gap-2 p-0"
          >
            {items.map((item) => (
              <li
                key={item.id}
                className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs transition-colors ${
                  item.done
                    ? 'border-emerald-500/25 bg-[var(--ok-soft)]/40 text-[var(--text-muted)]'
                    : 'border-[var(--border)] bg-[var(--surface-2)]/50 text-[var(--text)]'
                }`}
              >
                <span className="flex items-center gap-2 font-medium">
                  {item.done ? (
                    <motion.span
                      initial={{ scale: 0.6, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={SPRING.snappy}
                      className="inline-flex shrink-0"
                    >
                      <CheckCircle2 className="h-4 w-4 text-[var(--ok)]" aria-hidden="true" />
                    </motion.span>
                  ) : (
                    <Circle className="h-4 w-4 shrink-0 text-[var(--text-muted)]/60" aria-hidden="true" />
                  )}
                  <span className={item.done ? 'line-through opacity-80' : ''}>{item.label}</span>
                </span>
                {!item.done ? (
                  <button
                    type="button"
                    onClick={item.onClick}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-text)] transition hover:border-[var(--accent)]/40 active:scale-[0.985] cursor-pointer"
                  >
                    {item.actionLabel}
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </button>
                ) : (
                  <span className="font-mono text-xs font-semibold text-[var(--ok)]">Done</span>
                )}
              </li>
            ))}
          </motion.ul>
        ) : null}
      </AnimatePresence>
    </section>
  );
}
