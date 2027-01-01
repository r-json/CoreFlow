import { ChevronDown, Search } from 'lucide-react';
import { useId, useState } from 'react';
import { useAuth } from '../../auth';
import { adminFetch, usePages, type AdminAccount, type AdminRole } from '../../lib/adminApi';
import { hashQueryParams } from '../../lib/router';
import { Button } from '../kit';
import { useToast } from '../Toast';
import { CopyButton } from '../ui';
import {
  ConfirmDialog,
  ListEnd,
  LoadingRows,
  ProblemNotice,
  ROLE_NAMES,
  Tag,
  When,
  type Confirmation,
  type Tone,
} from './parts';

const FILTERS = {
  all: { label: 'All accounts', query: '' },
  attention: { label: 'Need attention', query: 'setup=needs_attention' },
  suspended: { label: 'Suspended', query: 'status=SUSPENDED' },
  admins: { label: 'Admins', query: 'role=ADMIN' },
  auditors: { label: 'Auditors', query: 'role=AUDITOR' },
} as const;
type Filter = keyof typeof FILTERS;

const SETUP: Record<NonNullable<AdminAccount['wallet']>['provisioningStatus'], [string, Tone]> = {
  CONFIRMED: ['On Stellar', 'ok'],
  PENDING: ['Not set up yet', 'warn'],
  SUBMITTED: ['Setting up', 'neutral'],
  FAILED_RETRYABLE: ['Set-up failed', 'bad'],
  EXTERNAL: ['Own wallet', 'neutral'],
};

const short = (address: string) => `${address.slice(0, 4)}…${address.slice(-4)}`;
/** What to call an account without showing who it belongs to. */
const nameOf = (a: AdminAccount) => a.email ?? (a.wallet ? short(a.wallet.publicKey) : a.id);

interface Page {
  accounts: AdminAccount[];
  nextCursor: string | null;
}

export function AdminAccounts() {
  const given = hashQueryParams().get('show') ?? 'all';
  const [filter, setFilter] = useState<Filter>(given in FILTERS ? (given as Filter) : 'all');
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const searchId = useId();

  const list = usePages<AdminAccount, Page>(
    search ? `search:${search}` : `filter:${filter}`,
    (cursor) => {
      if (search) return adminFetch<Page>('users', { action: 'search', q: search });
      const query = new URLSearchParams(FILTERS[filter].query);
      if (cursor) query.set('cursor', cursor);
      return adminFetch<Page>(`users?${query.toString()}`);
    },
    (page) => page.accounts,
  );

  const clear = () => {
    setTyped('');
    setSearch('');
    setFilter('all');
  };
  const shown = list.items?.length ?? 0;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <form
          role="search"
          className="flex min-w-0 flex-[1_1_20rem] items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setSearch(typed.trim());
          }}
        >
          <div className="grid min-w-0 flex-1 gap-1.5">
            <label htmlFor={searchId} className="text-sm font-semibold">
              Find an account
            </label>
            <input
              id={searchId}
              type="search"
              className="wb-input"
              placeholder="Full email, Stellar address or ID"
              autoComplete="off"
              spellCheck={false}
              maxLength={320}
              value={typed}
              onChange={(e) => {
                setTyped(e.target.value);
                if (!e.target.value) setSearch('');
              }}
            />
          </div>
          <Button type="submit" look="secondary" className="min-h-12">
            <Search className="h-4 w-4" aria-hidden="true" />
            Find
          </Button>
        </form>
        <div className="grid flex-[0_1_13rem] gap-1.5">
          <label htmlFor={`${searchId}-show`} className="text-sm font-semibold">
            Show
          </label>
          <select
            id={`${searchId}-show`}
            className="wb-select"
            value={filter}
            onChange={(e) => {
              setTyped('');
              setSearch('');
              setFilter(e.target.value as Filter);
            }}
          >
            {(Object.keys(FILTERS) as Filter[]).map((key) => (
              <option key={key} value={key}>
                {FILTERS[key].label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {list.problem ? <ProblemNotice problem={list.problem} onRetry={list.reload} /> : null}
      {!list.items && list.busy ? <LoadingRows label="Loading accounts" rows={6} /> : null}
      {list.items && shown === 0 ? (
        <div
          role="status"
          className="grid justify-items-center gap-3 rounded-2xl bg-[var(--surface)] px-4 py-12 text-center"
        >
          <p className="font-medium">
            {search ? 'No account matches that.' : `Nothing under “${FILTERS[filter].label}”.`}
          </p>
          {search ? (
            <p className="max-w-sm text-sm text-[var(--text-muted)]">
              Search needs the whole email, address or ID. Check it for typos.
            </p>
          ) : null}
          {search || filter !== 'all' ? (
            <Button look="secondary" onClick={clear}>
              Show all accounts
            </Button>
          ) : null}
        </div>
      ) : null}
      {list.items && shown > 0 ? (
        <>
          <ul aria-label="Accounts" className="m-0 list-none overflow-hidden rounded-2xl bg-[var(--surface)] p-0">
            {list.items.map((account) => (
              <AccountItem
                key={account.id}
                account={account}
                onChange={(next) => list.replace((a) => a.id === next.id, next)}
              />
            ))}
          </ul>
          <ListEnd
            text={list.hasMore ? `${shown} accounts shown` : shown === 1 ? '1 account' : `${shown} accounts, all shown`}
            hasMore={list.hasMore}
            busy={list.busy}
            onMore={list.loadMore}
          />
        </>
      ) : null}
    </div>
  );
}

function AccountItem({ account, onChange }: { account: AdminAccount; onChange: (next: AdminAccount) => void }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const setup = account.wallet && SETUP[account.wallet.provisioningStatus];
  return (
    <li className="group-row">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className="flex min-h-16 w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--surface-2)]"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
          <span className="min-w-0 flex-1">
            <span className="block font-medium [overflow-wrap:anywhere]">
              {nameOf(account)}
              {account.isYou ? <span className="text-[var(--text-muted)]"> (you)</span> : null}
            </span>
            <span className="block text-sm text-[var(--text-muted)]">
              {account.authProvider === 'google' ? 'Google' : 'Varial'}, joined{' '}
              <When iso={account.createdAt} dateOnly />
            </span>
          </span>
          <span className="flex flex-wrap gap-1.5 empty:hidden sm:justify-end">
            {account.role !== 'USER' ? <Tag>{ROLE_NAMES[account.role]}</Tag> : null}
            {account.status === 'SUSPENDED' ? <Tag tone="bad">Suspended</Tag> : null}
            {setup ? <Tag tone={setup[1]}>{setup[0]}</Tag> : null}
          </span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>
      <div id={id} hidden={!open}>
        {open ? <AccountDetails account={account} onChange={onChange} /> : null}
      </div>
    </li>
  );
}

const SIGN_IN_REASON = {
  reveal: 'Sign in again to see this person’s email. It is written to the security log.',
  change: 'Sign in again to change someone’s account.',
  retry: 'Sign in again to retry this set-up.',
};

function AccountDetails({ account, onChange }: { account: AdminAccount; onChange: (next: AdminAccount) => void }) {
  const { permissions, sendAdminAction } = useAuth();
  const { toast } = useToast();
  const [email, setEmail] = useState<string | null>(null);
  const [busy, setBusy] = useState<'reveal' | 'retry' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<Confirmation | null>(null);
  const name = nameOf(account);
  const suspended = account.status === 'SUSPENDED';
  const { wallet } = account;

  /** Shows what the server holds now, not what the action was meant to do. */
  async function refresh() {
    const res = await adminFetch<Page>('users', { action: 'search', q: account.id });
    if (res.ok && res.data.accounts[0]) onChange(res.data.accounts[0]);
  }

  async function reveal() {
    if (busy) return;
    setBusy('reveal');
    setError(null);
    const res = await sendAdminAction<{ email: string | null }>(
      'users',
      { action: 'reveal', userId: account.id },
      SIGN_IN_REASON.reveal,
    );
    setBusy(null);
    if (res.ok) setEmail(res.data?.email ?? null);
    else if (!res.cancelled) setError(res.error ?? null);
  }

  async function retry() {
    if (busy) return;
    setBusy('retry');
    setError(null);
    const res = await sendAdminAction<{ wallet: AdminAccount['wallet'] }>(
      'users',
      { action: 'retry', userId: account.id },
      SIGN_IN_REASON.retry,
    );
    setBusy(null);
    if (res.ok && res.data?.wallet) {
      onChange({ ...account, wallet: res.data.wallet });
      if (res.data.wallet.provisioningStatus === 'CONFIRMED')
        toast({ title: `${name} is set up on Stellar`, tone: 'ok' });
      else setError(res.data.wallet.provisioningError ?? 'It is not finished yet. Try again in a few minutes.');
    } else if (!res.cancelled) setError(res.error ?? null);
  }

  const change = (body: Record<string, unknown>, done: string) => async () => {
    const res = await sendAdminAction('users', { userId: account.id, ...body }, SIGN_IN_REASON.change);
    if (!res.ok) return res;
    await refresh();
    toast({ title: done, tone: 'ok' });
    return res;
  };

  const ROLE_EFFECT: Record<AdminRole, string> = {
    USER: 'They lose access to the admin pages and keep their own account.',
    AUDITOR: 'They can see the overview, masked accounts and the security log, but cannot change anything.',
    ADMIN: 'They can reveal emails, suspend people, change roles and pause new accounts, the same as you.',
  };
  const askRole = (role: AdminRole) =>
    setConfirming({
      title: `Make ${name} ${role === 'USER' ? 'a regular user' : role === 'ADMIN' ? 'an admin' : 'an auditor'}?`,
      effect: ROLE_EFFECT[role],
      action: `Make ${ROLE_NAMES[role].toLowerCase()}`,
      run: change(
        { action: 'set_role', role },
        `${name} is now ${role === 'USER' ? 'a user' : role === 'ADMIN' ? 'an admin' : 'an auditor'}`,
      ),
    });
  const askStatus = () =>
    setConfirming(
      suspended
        ? {
            title: `Reactivate ${name}?`,
            effect: 'They can sign in again. Their account, wallet and drafts are as they left them.',
            action: 'Reactivate account',
            run: change({ action: 'set_status', status: 'ACTIVE' }, `${name} is active again`),
          }
        : {
            title: `Suspend ${name}?`,
            effect: 'They are signed out everywhere and cannot sign in or export their key. Nothing is deleted.',
            action: 'Suspend account',
            danger: true,
            needsReason: true,
            run: (reason) => change({ action: 'set_status', status: 'SUSPENDED', reason }, `${name} is suspended`)(),
          },
    );

  const canChange = permissions.includes('users:set_role') && !account.isYou;
  const row = 'grid gap-1 sm:grid-cols-[10rem_minmax(0,1fr)] sm:items-baseline sm:gap-4';
  const term = 'text-sm text-[var(--text-muted)]';
  const value = 'm-0 flex min-w-0 flex-wrap items-center gap-2 text-sm [overflow-wrap:anywhere]';

  return (
    <div className="grid gap-5 bg-[var(--surface-2)] px-4 py-5">
      <dl className="m-0 grid gap-3">
        {account.email ? (
          <div className={row}>
            <dt className={term}>Email</dt>
            <dd className={value}>
              <span>{email ?? account.email}</span>
              {permissions.includes('users:reveal_pii') && !email ? (
                <Button look="plain" onClick={() => void reveal()}>
                  {busy === 'reveal' ? 'Asking…' : 'Reveal email'}
                </Button>
              ) : null}
            </dd>
          </div>
        ) : null}
        <div className={row}>
          <dt className={term}>Account ID</dt>
          <dd className={value}>
            <span className="font-mono">{account.id}</span>
            <CopyButton text={account.id} label="Copy ID" />
          </dd>
        </div>
        {wallet ? (
          <>
            <div className={row}>
              <dt className={term}>Stellar address</dt>
              <dd className={value}>
                <span className="font-mono">{wallet.publicKey}</span>
                <CopyButton text={wallet.publicKey} label="Copy address" />
              </dd>
            </div>
            <div className={row}>
              <dt className={term}>Stellar set-up</dt>
              <dd className={value}>
                <span>{SETUP[wallet.provisioningStatus][0]}</span>
                {wallet.explorerUrl ? (
                  <a
                    className="py-1 text-[var(--accent-text)]"
                    href={wallet.explorerUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    View sign-up transaction<span className="visually-hidden">, opens a new tab</span>
                  </a>
                ) : null}
                {wallet.provisioningError ? (
                  <span className="w-full text-[var(--text-muted)]">{wallet.provisioningError}</span>
                ) : null}
              </dd>
            </div>
          </>
        ) : null}
        {account.statusChangedAt ? (
          <div className={row}>
            <dt className={term}>{suspended ? 'Suspended' : 'Reactivated'}</dt>
            <dd className={value}>
              <When iso={account.statusChangedAt} />
              {suspended && account.statusReason ? <span className="w-full">{account.statusReason}</span> : null}
            </dd>
          </div>
        ) : null}
      </dl>

      {error ? (
        <p role="alert" className="m-0 rounded-xl bg-[var(--bad-soft)] p-3 text-sm text-[var(--bad)]">
          {error}
        </p>
      ) : null}

      {account.isYou && permissions.includes('users:set_role') ? (
        <p className="m-0 text-sm text-[var(--text-muted)]">
          This is your account. Only another admin can change your role or suspend you.
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2 empty:hidden">
        {permissions.includes('users:retry_provisioning') && wallet?.canRetry && !suspended ? (
          <Button onClick={() => void retry()}>{busy === 'retry' ? 'Trying…' : 'Try set-up again'}</Button>
        ) : null}
        {canChange ? (
          <>
            {(['USER', 'AUDITOR', 'ADMIN'] as const)
              .filter((role) => role !== account.role)
              .map((role, slot) => (
                <Button key={slot} look="secondary" onClick={() => askRole(role)}>
                  Make {ROLE_NAMES[role].toLowerCase()}
                </Button>
              ))}
            <Button look="secondary" onClick={askStatus} className={suspended ? '' : 'text-[var(--bad)]'}>
              {suspended ? 'Reactivate account' : 'Suspend account'}
            </Button>
          </>
        ) : null}
      </div>
      {confirming ? <ConfirmDialog confirmation={confirming} onClose={() => setConfirming(null)} /> : null}
    </div>
  );
}
