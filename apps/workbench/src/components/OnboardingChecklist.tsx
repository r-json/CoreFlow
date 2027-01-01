import { CheckCircle2, Circle } from 'lucide-react';
import { useAuth } from '../auth';
import { navigate } from '../lib/router';
import { Button } from './kit';

export function OnboardingChecklist() {
  const { authenticated, checklist, openSignInModal } = useAuth();
  const compose = () => navigate('compose');
  const openSettings = (page: string) => () => void (window.location.hash = `#/account/${page}`);
  const items = [
    { done: authenticated, label: 'Sign in', action: 'Sign in', run: openSignInModal },
    {
      done: checklist.viewedReceipt,
      label: 'See your account on Stellar Expert',
      action: 'Open',
      run: openSettings('stellar'),
    },
    { done: checklist.triedGuidedCompose, label: 'Sign and verify a claim', action: 'Open Compose', run: compose },
    { done: checklist.ranAttackSim, label: 'Try to break a claim', action: 'Open Compose', run: compose },
    { done: checklist.savedDraft, label: 'Save a draft', action: 'Open Compose', run: compose },
    { done: checklist.exploredPq, label: 'Try a post-quantum signature', action: 'Open lab', run: openSettings('lab') },
  ];
  const completed = items.filter((i) => i.done).length;
  if (completed === items.length) return null;

  return (
    <section className="grid gap-2" aria-labelledby="first-steps">
      <div className="flex items-baseline justify-between gap-3 px-1">
        <h2 id="first-steps" className="text-xl font-bold tracking-[-0.018em]">
          First steps
        </h2>
        <p className="text-sm tabular-nums text-[var(--text-muted)]">
          {completed} of {items.length} done
        </p>
      </div>
      <ul className="group-list m-0 list-none overflow-hidden rounded-2xl bg-[var(--surface)] p-0">
        {items.map((i) => (
          <li key={i.label} className="group-row flex min-h-14 items-center gap-3 px-4 py-2">
            {i.done ? (
              <CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--ok)]" aria-hidden="true" />
            ) : (
              <Circle className="h-5 w-5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
            )}
            <span className={`min-w-0 flex-1 ${i.done ? 'text-[var(--text-muted)]' : ''}`}>{i.label}</span>
            {i.done ? (
              <span className="text-sm text-[var(--text-muted)]">Done</span>
            ) : (
              <Button look="plain" onClick={i.run} aria-label={`${i.action}: ${i.label}`}>
                {i.action}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
