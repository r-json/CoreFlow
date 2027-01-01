import { Loader2 } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { useAuth } from '../auth';
import { GoogleButton } from './GoogleButton';
import { Button, LinkButton } from './kit';

/** Asks the signed-in person to sign in again before something that cannot be undone. */
export function StepUpDialog() {
  const { stepUpReason } = useAuth();
  return stepUpReason ? <OpenStepUpDialog reason={stepUpReason} /> : null;
}

function OpenStepUpDialog({ reason }: { reason: string }) {
  const { user, capabilities, finishStepUp, confirmWithGoogle, confirmWithVarial } = useAuth();
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // The browser keeps focus inside a modal dialog and returns it to the button that opened it, but
  // only if the dialog closes before React removes it. A plain effect would clean up too late.
  useLayoutEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);

  async function signWithVarial() {
    setError(null);
    setBusy(true);
    const res = await confirmWithVarial();
    if (res.ok) return;
    setBusy(false);
    setError(res.error ?? 'Varial could not confirm it is you.');
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="step-up-title"
      aria-describedby="step-up-reason"
      onCancel={(e) => {
        e.preventDefault();
        finishStepUp(false);
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-[var(--text)] shadow-2xl backdrop:bg-black/60"
    >
      <h2 id="step-up-title" className="text-xl font-bold tracking-[-0.025em]">
        Confirm it’s you
      </h2>
      <p id="step-up-reason" className="mt-1.5 text-sm text-[var(--text-muted)]">
        {reason}
      </p>
      <div className="mt-5 grid justify-items-center gap-3">
        {user?.authProvider === 'varial' ? (
          <Button disabled={busy} onClick={() => void signWithVarial()} className="w-full">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            {busy ? 'Waiting for Varial…' : 'Sign with Varial'}
          </Button>
        ) : capabilities.devAuthMode ? (
          <LinkButton
            className="w-full"
            href={`/api/auth/google/start?${new URLSearchParams({
              mode: 'dev',
              email: user?.email ?? '',
              returnTo: '/#/account',
            }).toString()}`}
          >
            Sign in again
          </LinkButton>
        ) : (
          <GoogleButton onCredential={confirmWithGoogle} onError={setError} />
        )}
        <Button look="secondary" className="w-full" onClick={() => finishStepUp(false)}>
          Cancel
        </Button>
      </div>
      {error ? (
        <p role="alert" className="mt-4 rounded-xl bg-[var(--bad-soft)] p-3 text-sm text-[var(--bad)]">
          {error}
        </p>
      ) : null}
    </dialog>
  );
}
