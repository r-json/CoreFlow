import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '../../auth';
import type { AdminRole, Problem } from '../../lib/adminApi';
import { Button } from '../kit';
import { Callout } from '../ui';

export const ROLE_NAMES: Record<AdminRole, string> = { USER: 'User', AUDITOR: 'Auditor', ADMIN: 'Admin' };

const TONES = {
  neutral: 'bg-[var(--fill)] text-[var(--text)]',
  ok: 'bg-[var(--ok-soft)] text-[var(--ok)]',
  warn: 'bg-[var(--warn-soft)] text-[var(--warn)]',
  bad: 'bg-[var(--bad-soft)] text-[var(--bad)]',
};
export type Tone = keyof typeof TONES;

/** A state in words. The colour only repeats what the words say. */
export function Tag({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${TONES[tone]}`}>
      {children}
    </span>
  );
}

const DATE_TIME = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const DATE = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

export function When({ iso, dateOnly = false }: { iso: string; dateOnly?: boolean }) {
  return <time dateTime={iso}>{(dateOnly ? DATE : DATE_TIME).format(new Date(iso))}</time>;
}

/** Keeps the page the same height while the first answer is on its way. */
export function LoadingRows({ label, rows }: { label: string; rows: number }) {
  return (
    <div role="status" className="overflow-hidden rounded-2xl bg-[var(--surface)]">
      <span className="visually-hidden">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="group-row flex min-h-16 items-center px-4" aria-hidden="true">
          <div className="wb-skeleton h-4" style={{ width: `${60 - (i % 3) * 12}%` }} />
        </div>
      ))}
    </div>
  );
}

export function ProblemNotice({ problem, onRetry }: { problem: Problem; onRetry: () => void }) {
  const { openSignInModal, refreshSession } = useAuth();
  return (
    <Callout tone="bad" role="alert" title={problem.message}>
      {problem.kind === 'signed_out' ? (
        // Learning that the session is gone closes this page, so it loads again after the sign-in.
        <Button onClick={() => void refreshSession().then(openSignInModal)}>Sign in</Button>
      ) : (
        <Button look="secondary" onClick={onRetry}>
          Try again
        </Button>
      )}
    </Callout>
  );
}

/** The end of a list: how much is shown, and a way to get more. */
export function ListEnd({
  text,
  hasMore,
  busy,
  onMore,
}: {
  text: string;
  hasMore: boolean;
  busy: boolean;
  onMore: () => void;
}) {
  const end = useRef<HTMLParagraphElement>(null);
  const asked = useRef(false);
  useLayoutEffect(() => {
    // The button goes away with the last page, so keyboard focus needs somewhere to stay.
    if (asked.current && !busy && !hasMore) end.current?.focus();
    if (!busy) asked.current = false;
  }, [busy, hasMore]);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-1">
      <p ref={end} tabIndex={-1} aria-live="polite" className="text-sm text-[var(--text-muted)] focus:outline-none">
        {text}
      </p>
      {hasMore ? (
        <Button
          look="secondary"
          onClick={() => {
            if (busy) return;
            asked.current = true;
            onMore();
          }}
        >
          {busy ? 'Loading…' : 'Show more'}
        </Button>
      ) : null}
    </div>
  );
}

export interface Confirmation {
  title: string;
  /** What will happen, in a sentence or two. */
  effect: string;
  /** The button repeats the action, such as "Suspend account". */
  action: string;
  danger?: boolean;
  needsReason?: boolean;
  /** Sends it. An empty answer means it is done. */
  run: (reason: string) => Promise<{ ok: boolean; cancelled?: boolean; error?: string }>;
}

/** Names the action and what it does, and only then lets it happen. */
export function ConfirmDialog({ confirmation, onClose }: { confirmation: Confirmation; onClose: () => void }) {
  const { title, effect, action, danger, needsReason, run } = confirmation;
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Closing before React removes it gives focus back to the button that opened it.
  useLayoutEffect(() => {
    const el = dialog.current;
    el?.showModal();
    cancel.current?.focus();
    return () => el?.close();
  }, []);

  async function confirm() {
    if (busy) return;
    if (needsReason && !reason.trim()) return setError('Write a short reason first.');
    setError(null);
    setBusy(true);
    const res = await run(reason.trim());
    if (res.ok) return onClose();
    setBusy(false);
    if (!res.cancelled) setError(res.error ?? 'That did not work. Try again.');
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-effect`}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-[var(--text)] shadow-2xl backdrop:bg-black/60"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void confirm();
        }}
      >
        <h2 id={`${id}-title`} className="text-xl font-bold tracking-[-0.025em] [overflow-wrap:anywhere]">
          {title}
        </h2>
        <p id={`${id}-effect`} className="mt-1.5 text-sm text-[var(--text-muted)]">
          {effect}
        </p>
        {needsReason ? (
          <div className="mt-4 grid gap-1.5">
            <label htmlFor={`${id}-reason`} className="text-sm font-semibold">
              Reason
            </label>
            <input
              id={`${id}-reason`}
              className="wb-input"
              maxLength={200}
              value={reason}
              aria-describedby={`${id}-hint`}
              onChange={(e) => setReason(e.target.value)}
            />
            <p id={`${id}-hint`} className="text-xs text-[var(--text-muted)]">
              Other admins can read this. Auditors and the account’s owner cannot.
            </p>
          </div>
        ) : null}
        {error ? (
          <p role="alert" className="mt-4 rounded-xl bg-[var(--bad-soft)] p-3 text-sm text-[var(--bad)]">
            {error}
          </p>
        ) : null}
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button
            ref={cancel}
            type="button"
            className="inline-flex min-h-10 cursor-pointer items-center rounded-full bg-[var(--fill)] px-4 text-sm font-medium hover:bg-[var(--fill-hover)]"
            onClick={() => {
              if (!busy) onClose();
            }}
          >
            Cancel
          </button>
          <Button type="submit" look={danger ? 'danger' : 'primary'} aria-disabled={busy}>
            {busy ? 'Working…' : action}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
