import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Check, CheckCircle2, Copy, Download, Info, MinusCircle, XCircle } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { SPRING } from '../lib/motion';

/** Copy text to the clipboard with zero-jitter width locking and spring icon morph. */
export function CopyButton({
  text,
  label = 'Copy',
  dark = false,
  className,
}: {
  text: string;
  label?: string;
  dark?: boolean;
  className?: string;
}) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState('copied');
    } catch {
      setState('failed');
    }
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState('idle'), 1800);
  }

  const baseClass =
    className ??
    (dark
      ? 'inline-flex items-center gap-1.5 rounded-md border border-white/12 bg-white/5 px-2.5 py-1 text-xs font-medium text-neutral-200 transition hover:bg-white/10 hover:text-white active:scale-[0.985] cursor-pointer'
      : 'inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--text)] transition hover:bg-[var(--surface-2)] active:scale-[0.985] cursor-pointer');

  return (
    <button
      type="button"
      className={baseClass}
      onClick={copy}
      aria-label={`${label}${state === 'copied' ? ' (copied)' : ''}`}
    >
      <span className="relative inline-flex h-3.5 w-3.5 items-center justify-center">
        <AnimatePresence mode="wait" initial={false}>
          {state === 'copied' ? (
            <motion.span
              key="check"
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.6 }}
              transition={SPRING.snappy}
              className="inline-flex"
            >
              <Check className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
            </motion.span>
          ) : (
            <motion.span
              key="copy"
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              transition={{ duration: 0.1 }}
              className="inline-flex"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            </motion.span>
          )}
        </AnimatePresence>
      </span>
      {/* Overlay grid reserves exact max width between label and Copied so sibling layout never shifts */}
      <span className="inline-grid place-items-center" aria-live="polite">
        <span className="invisible col-start-1 row-start-1 select-none" aria-hidden="true">
          {label}
        </span>
        <span className="invisible col-start-1 row-start-1 select-none" aria-hidden="true">
          Copied
        </span>
        <span className="col-start-1 row-start-1">
          {state === 'copied' ? 'Copied' : state === 'failed' ? 'Copy blocked' : label}
        </span>
      </span>
    </button>
  );
}

/** Offer a text file to save. Nothing leaves the browser. */
export function DownloadButton({
  text,
  filename,
  label = 'Download',
  dark = false,
}: {
  text: string;
  filename: string;
  label?: string;
  dark?: boolean;
}) {
  function save() {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <button
      type="button"
      className={
        dark
          ? 'inline-flex items-center gap-1.5 rounded-md border border-white/12 bg-white/5 px-2.5 py-1 text-xs font-medium text-neutral-200 transition hover:bg-white/10 hover:text-white cursor-pointer'
          : 'inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--text)] transition hover:bg-[var(--surface-2)] cursor-pointer'
      }
      onClick={save}
    >
      <Download className="h-3.5 w-3.5" />
      {label}
    </button>
  );
}

export function CodeBlock({
  title,
  code,
  wrap = false,
  download,
  copyLabel,
  dark = false,
}: {
  title: string;
  code: string;
  wrap?: boolean;
  download?: string;
  copyLabel?: string;
  dark?: boolean;
}) {
  return (
    <div
      className={
        dark
          ? 'min-w-0 overflow-hidden rounded-xl border border-white/10 bg-[#0d0d0f]'
          : 'min-w-0 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-2)]'
      }
    >
      <div
        className={
          dark
            ? 'flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-white/[0.03] px-3 py-2 text-xs font-medium text-neutral-400'
            : 'flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-3 py-2 text-xs font-semibold text-[var(--text-muted)]'
        }
      >
        <span className="font-mono">{title}</span>
        <span className="flex items-center gap-1.5">
          {download ? <DownloadButton text={code} filename={download} dark={dark} /> : null}
          <CopyButton text={code} label={copyLabel ?? `Copy ${title.toLowerCase()}`} dark={dark} />
        </span>
      </div>
      <pre
        className={`m-0 max-h-[380px] overflow-x-auto p-3.5 text-xs leading-relaxed font-mono ${
          wrap ? 'whitespace-pre-wrap break-all' : ''
        } ${dark ? 'text-neutral-200' : 'text-[var(--text)]'}`}
        tabIndex={0}
        aria-label={title}
      >
        <code>{code}</code>
      </pre>
    </div>
  );
}

/** Label, hint and error wired to one control by id. */
export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  children: (ids: { id: string; describedBy?: string; invalid: boolean }) => ReactNode;
}) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;
  return (
    <div className="grid min-w-0 gap-1.5">
      <label htmlFor={id} className="text-[0.83rem] font-semibold text-[var(--text)]">
        {label}
      </label>
      {children({ id, describedBy, invalid: Boolean(error) })}
      {hint ? (
        <p className="text-xs leading-relaxed text-[var(--text-muted)]" id={hintId}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p className="text-xs font-medium text-[var(--bad)]" id={errorId}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

export type BadgeKind = 'local' | 'recorded' | 'contract' | 'alpha';

const BADGE_TEXT: Record<BadgeKind, string> = {
  local: 'Offline · zero network calls',
  recorded: 'Recorded Testnet evidence',
  contract: 'Contract-only check',
  alpha: '0.x Alpha · Testnet only · unaudited',
};

const BADGE_STYLES: Record<BadgeKind, string> = {
  local: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/25 dark:text-emerald-400',
  recorded: 'bg-[#0070F3]/10 text-[#0052CC] border-[#0070F3]/25',
  contract: 'bg-[var(--surface-2)] text-[var(--text-muted)] border-[var(--border)]',
  alpha: 'bg-amber-500/10 text-amber-800 border-amber-500/25',
};

const DOT_STYLES: Record<BadgeKind, string> = {
  local: 'bg-emerald-500',
  recorded: 'bg-[#0070F3]',
  contract: 'bg-neutral-400',
  alpha: 'bg-amber-500',
};

export function Badge({ kind, children }: { kind: BadgeKind; children?: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-tight ${BADGE_STYLES[kind]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${DOT_STYLES[kind]}`} aria-hidden="true" />
      {children ?? BADGE_TEXT[kind]}
    </span>
  );
}

export function Callout({
  tone = 'info',
  title,
  children,
  role,
}: {
  tone?: 'info' | 'warn' | 'bad' | 'ok';
  title?: ReactNode;
  children?: ReactNode;
  role?: 'status' | 'alert';
}) {
  const styles = {
    info: 'border-[var(--border)] border-l-[#0070F3] bg-[var(--accent-soft)] text-[var(--text)]',
    warn: 'border-amber-500/30 border-l-amber-500 bg-[var(--warn-soft)] text-[var(--text)]',
    bad: 'border-rose-500/30 border-l-rose-500 bg-[var(--bad-soft)] text-[var(--text)]',
    ok: 'border-emerald-500/30 border-l-emerald-500 bg-[var(--ok-soft)] text-[var(--text)]',
  }[tone];

  const IconComp = tone === 'ok' ? CheckCircle2 : tone === 'bad' ? XCircle : tone === 'warn' ? AlertTriangle : Info;
  const iconColor =
    tone === 'ok'
      ? 'text-[var(--ok)]'
      : tone === 'bad'
        ? 'text-[var(--bad)]'
        : tone === 'warn'
          ? 'text-[var(--warn)]'
          : 'text-[#0070F3]';

  return (
    <div className={`grid gap-1.5 rounded-xl border border-l-4 p-3.5 text-sm ${styles}`} role={role}>
      {title ? (
        <p className="flex items-start gap-2 font-semibold leading-snug">
          <IconComp className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} aria-hidden="true" />
          <span>{title}</span>
        </p>
      ) : null}
      {children ? <div className="space-y-1.5 text-[0.84rem] leading-relaxed">{children}</div> : null}
    </div>
  );
}

export function Status({
  kind,
  children,
  dark = false,
}: {
  kind: 'pass' | 'fail' | 'warn' | 'skip';
  children: ReactNode;
  dark?: boolean;
}) {
  const color =
    kind === 'pass'
      ? dark
        ? 'text-emerald-400'
        : 'text-[var(--ok)]'
      : kind === 'fail'
        ? dark
          ? 'text-rose-400'
          : 'text-[var(--bad)]'
        : kind === 'warn'
          ? dark
            ? 'text-amber-400'
            : 'text-[var(--warn)]'
          : dark
            ? 'text-neutral-400'
            : 'text-[var(--text-muted)]';

  const IconComp =
    kind === 'pass' ? CheckCircle2 : kind === 'fail' ? XCircle : kind === 'warn' ? AlertTriangle : MinusCircle;

  return (
    <span className={`inline-flex items-start gap-1.5 text-[0.82rem] font-semibold ${color}`}>
      <IconComp className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span className="min-w-0 break-words">{children}</span>
    </span>
  );
}

export function PageHeader({
  eyebrow,
  title,
  lede,
  children,
}: {
  eyebrow?: string;
  title: string;
  lede: ReactNode;
  children?: ReactNode;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  // Move focus to the page title on in-app nav transitions without stealing initial load focus from the skip link.
  useEffect(() => {
    if (!document.activeElement?.closest('nav')) return;
    ref.current?.focus({ preventScroll: true });
  }, []);
  return (
    <header className="grid gap-2 border-b border-dashed border-[var(--border)] pb-5">
      {eyebrow ? (
        <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#0070F3]">
          {eyebrow}
        </span>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1
          ref={ref}
          tabIndex={-1}
          className="text-2xl font-bold tracking-[-0.03em] text-[var(--text)] focus:outline-none md:text-3xl"
        >
          {title}
        </h1>
        {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
      </div>
      <p className="max-w-3xl text-sm leading-relaxed text-[var(--text-muted)]">{lede}</p>
    </header>
  );
}
