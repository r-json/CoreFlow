import { HelpCircle, X } from 'lucide-react';
import { useState } from 'react';

export function HelpTip({ term, plainEnglish, detail }: { term: string; plainEnglish: string; detail?: string }) {
  const [open, setOpen] = useState(false);

  return (
    <span className="relative inline-flex items-center align-middle">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={`Explain ${term}`}
        className="ml-1 inline-flex h-4 w-4 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--surface-2)] hover:text-[#0070F3] cursor-pointer"
      >
        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      {open ? (
        <span
          role="dialog"
          aria-label={term}
          className="absolute bottom-full left-1/2 z-50 mb-2 w-72 -translate-x-1/2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] p-3 text-left text-xs font-normal text-[var(--text)] shadow-xl"
        >
          <span className="flex items-start justify-between gap-2">
            <span className="font-semibold text-[var(--text)]">{term}</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={`Close ${term} help`}
              className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          </span>
          <span className="mt-1 block leading-relaxed text-[var(--text-muted)]">{plainEnglish}</span>
          {detail ? (
            <span className="mt-1.5 block rounded-lg bg-[var(--surface-2)] px-2 py-1 font-mono text-[10.5px] text-[var(--text-muted)]">
              {detail}
            </span>
          ) : null}
        </span>
      ) : null}
    </span>
  );
}
