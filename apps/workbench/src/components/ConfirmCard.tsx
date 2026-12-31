import { useState } from 'react';
import { confirmPeople, countOf, formatUsdc, type Program } from '../lib/programs';
import { Button } from './kit';

/** What the institution sees: tick who qualifies, press one button. Paid people can be retried, and are refused. */
export function ConfirmCard({
  program,
  onChange,
  preselect = [],
}: {
  program: Program;
  onChange: (program: Program) => void;
  preselect?: string[];
}) {
  const [picked, setPicked] = useState(() => new Set(preselect));
  const [notice, setNotice] = useState<{ ok: boolean; text: string }>();
  const waiting = program.people.filter((p) => p.status === 'waiting');
  const paid = program.people.filter((p) => p.status === 'paid');
  const chosen = waiting.filter((p) => picked.has(p.ref));

  function attempt(refs: string[], success?: string) {
    try {
      onChange(confirmPeople(program, refs));
      setPicked(new Set());
      setNotice({ ok: true, text: success ?? '' });
    } catch (e) {
      setNotice({ ok: false, text: (e as Error).message });
    }
  }

  const toggle = (ref: string) =>
    setPicked((now) => {
      const next = new Set(now);
      if (!next.delete(ref)) next.add(ref);
      return next;
    });

  return (
    <div className="grid gap-5">
      {waiting.length ? (
        <fieldset className="m-0 grid min-w-0 border-0 p-0">
          <legend className="mb-3 p-0 text-xl font-bold leading-snug tracking-[-0.018em]">
            Who {program.condition}?
          </legend>
          {waiting.map((p) => (
            <label
              key={p.ref}
              className="-mx-2 flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-[var(--surface-2)]"
            >
              <input
                type="checkbox"
                checked={picked.has(p.ref)}
                onChange={() => toggle(p.ref)}
                className="h-5 w-5 shrink-0 accent-[var(--accent)]"
              />
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{p.name}</span>
              <span className="text-sm tabular-nums text-[var(--text-muted)]">{p.ref}</span>
            </label>
          ))}
        </fieldset>
      ) : (
        <p className="text-xl font-bold tracking-[-0.018em]">Nobody is waiting.</p>
      )}
      <div aria-live="polite" className="empty:hidden">
        {notice ? (
          <p
            className={`rounded-xl px-4 py-3 text-sm ${
              notice.ok ? 'bg-[var(--ok-soft)] text-[var(--ok)]' : 'bg-[var(--bad-soft)] text-[var(--bad)]'
            }`}
          >
            {notice.ok ? notice.text : `Refused. ${notice.text} Nothing was sent.`}
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {waiting.length ? (
          <Button
            disabled={!chosen.length}
            onClick={() =>
              attempt(
                chosen.map((p) => p.ref),
                `${chosen.map((p) => p.name).join(', ')} ${chosen.length === 1 ? 'was' : 'were each'} paid ${formatUsdc(program.cents)}.`,
              )
            }
          >
            {chosen.length
              ? `Confirm ${chosen.length} and pay ${formatUsdc(chosen.length * program.cents)}`
              : 'Confirm'}
          </Button>
        ) : null}
        {countOf(program, 'paid') ? (
          <Button look="plain" onClick={() => attempt([paid[0]!.ref])}>
            Try to pay {paid[0]!.name} again
          </Button>
        ) : null}
      </div>
    </div>
  );
}
