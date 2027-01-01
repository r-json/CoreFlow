import { Tag } from '../kit';
import { useId, useState } from 'react';
import { adminFetch, usePages, type LogCheck, type SecurityEvent } from '../../lib/adminApi';
import { Callout, CopyButton } from '../ui';
import { ListEnd, ProblemNotice, ROLE_NAMES, When } from './parts';
import { LoadingRows } from '../LoadingRows';

/** Every event the server writes (api/_lib/audit.ts and migrate-sql.ts). */
const EVENTS: Record<string, string> = {
  'admin.bootstrapped': 'First admin set',
  'account.role_changed': 'Role changed',
  'account.status_changed': 'Account suspended or reactivated',
  'account.email_revealed': 'Email revealed',
  'account.setup_retried': 'Stellar set-up retried',
  'account.erased': 'Account deleted',
  'wallet.key_exported': 'Secret key exported',
  'sign_in.refused': 'Sign-in refused',
  'proof.exported': 'Sign-up records downloaded',
  'sponsorship.paused': 'New accounts paused',
  'sponsorship.resumed': 'New accounts resumed',
};

const VALUES: Record<string, string> = { ...ROLE_NAMES, ACTIVE: 'Active', SUSPENDED: 'Suspended' };
const text = (v: unknown) => VALUES[String(v)] ?? String(v);

function details({ metadata }: SecurityEvent): string {
  const { from, to, ...rest } = metadata;
  const change = to === undefined ? [] : [from === undefined ? text(to) : `${text(from)} to ${text(to)}`];
  const others = Object.entries(rest).map(
    ([key, value]) => `${key.replace(/([A-Z])/g, ' $1').toLowerCase()}: ${text(value)}`,
  );
  return [...change, ...others].join(', ');
}

interface Page {
  events: SecurityEvent[];
  nextCursor: string | null;
  log?: LogCheck;
}

function Integrity({ log }: { log: LogCheck }) {
  if (!log.intact) {
    return (
      <Callout tone="bad" role="alert" title={`Record ${log.brokenAt} was changed, or one before it is missing`}>
        <p>
          Nobody should be able to do that from CoreFlow, so treat it as an incident. Change the database password, and
          compare this log with your last saved count and fingerprint.
        </p>
      </Callout>
    );
  }
  if (!log.lastHash) return null;
  return (
    <Callout tone="ok" title={log.count === 1 ? 'The 1 record is intact' : `All ${log.count} records are intact`}>
      <p>
        Each record carries a fingerprint of the one before it, so a change or a gap shows up here. Records cut from the
        very end do not, so save the count and fingerprint somewhere else from time to time.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-xs [overflow-wrap:anywhere]">{log.lastHash}</span>
        <CopyButton text={`${log.count} ${log.lastHash}`} label="Copy count and fingerprint" />
      </div>
    </Callout>
  );
}

export function AdminLog() {
  const [action, setAction] = useState('');
  const id = useId();
  const list = usePages<SecurityEvent, Page>(
    action,
    (cursor) => {
      const query = new URLSearchParams();
      if (action) query.set('action', action);
      if (cursor) query.set('cursor', cursor);
      return adminFetch<Page>(`audit?${query.toString()}`);
    },
    (page) => page.events,
  );
  const shown = list.items?.length ?? 0;
  const who = (person: SecurityEvent['actor']) => person?.label ?? 'a deleted account';

  return (
    <div className="grid gap-4">
      {list.first?.log ? <Integrity log={list.first.log} /> : null}
      <div className="grid max-w-xs gap-1.5">
        <label htmlFor={id} className="text-sm font-semibold">
          Show
        </label>
        <select id={id} className="wb-select" value={action} onChange={(e) => setAction(e.target.value)}>
          <option value="">Everything</option>
          {Object.entries(EVENTS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {list.problem ? <ProblemNotice problem={list.problem} onRetry={list.reload} /> : null}
      {!list.items && list.busy ? <LoadingRows label="Loading the security log" rows={8} /> : null}
      {list.items && shown === 0 ? (
        <p role="status" className="rounded-2xl bg-[var(--surface)] px-4 py-12 text-center font-medium">
          {action ? 'Nothing like that has happened yet.' : 'The log is empty.'}
        </p>
      ) : null}
      {list.items && shown > 0 ? (
        <>
          <ol aria-label="Security log" className="m-0 list-none overflow-hidden rounded-2xl bg-[var(--surface)] p-0">
            {list.items.map((event) => {
              const more = details(event);
              return (
                <li
                  key={event.seq}
                  className="group-row grid gap-x-6 gap-y-1 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto]"
                >
                  <p className="m-0 flex flex-wrap items-center gap-2 font-medium">
                    {EVENTS[event.action] ?? event.action}
                    {event.outcome === 'ALLOWED' ? null : <Tag tone="warn">Refused</Tag>}
                  </p>
                  <p className="m-0 text-sm tabular-nums text-[var(--text-muted)] sm:text-right">
                    <When iso={event.occurredAt} />
                  </p>
                  <p className="m-0 text-sm text-[var(--text-muted)] [overflow-wrap:anywhere]">
                    {event.actor ? `By ${who(event.actor)}` : 'No signed-in account'}
                    {event.target ? `, on ${who(event.target)}` : ''}
                    {more ? `. ${more}` : ''}
                  </p>
                  <p className="m-0 font-mono text-xs text-[var(--text-muted)] sm:text-right">#{event.seq}</p>
                </li>
              );
            })}
          </ol>
          <ListEnd
            text={list.hasMore ? `${shown} records shown` : shown === 1 ? '1 record' : `${shown} records, all shown`}
            hasMore={list.hasMore}
            busy={list.busy}
            onMore={list.loadMore}
          />
        </>
      ) : null}
    </div>
  );
}
