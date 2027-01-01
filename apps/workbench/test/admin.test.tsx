import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from '../src/auth';
import { AppShell } from '../src/components/AppShell';
import { HandoffProvider } from '../src/state';
import { StepUpDialog } from '../src/components/StepUpDialog';
import { ToastProvider } from '../src/components/Toast';
import { Account } from '../src/pages/Account';
import Admin from '../src/pages/Admin';
import { ProgramsProvider } from '../src/programsStore';

const READS = ['overview:read', 'users:read', 'proof:export', 'audit:read'];
const ACTIONS = [
  'users:reveal_pii',
  'users:retry_provisioning',
  'users:set_status',
  'users:set_role',
  'sponsorship:pause',
];

const account = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  email: `${id.slice(-1)}•••@example.com`,
  authProvider: 'google',
  role: 'USER',
  status: 'ACTIVE',
  statusChangedAt: null,
  createdAt: '2027-01-01T10:00:00.000Z',
  isYou: false,
  wallet: {
    publicKey: `G${id.slice(-1).toUpperCase().repeat(55)}`,
    network: 'testnet',
    provisioningStatus: 'CONFIRMED',
    provisioningError: null,
    explorerUrl: 'https://stellar.expert/explorer/testnet/tx/abc',
    canRetry: false,
  },
  ...over,
});

function Load() {
  const { refreshSession } = useAuth();
  return <button onClick={() => void refreshSession()}>load</button>;
}

describe('Admin Console', () => {
  let permissions: string[];
  let signedIn: boolean;
  let people: ReturnType<typeof account>[];
  let paused: boolean;
  let sent: { url: string; body?: Record<string, unknown> }[];
  let refuse: Record<string, [number, string]>;
  let nextCursor: string | null;
  let log: Record<string, unknown>;

  beforeEach(() => {
    permissions = [...READS, ...ACTIONS];
    signedIn = true;
    people = [account('usr_a'), account('usr_b')];
    paused = false;
    sent = [];
    refuse = {};
    nextCursor = null;
    log = { intact: true, count: 2, lastHash: 'f'.repeat(64) };
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      const body = init?.body ? (JSON.parse(init.body as string) as Record<string, unknown>) : undefined;
      const json = (reply: unknown, status = 200) =>
        new Response(JSON.stringify(reply), { status, headers: { 'content-type': 'application/json' } });
      if (url.includes('/auth/session')) {
        return json({
          ok: true,
          authenticated: signedIn,
          capabilities: { network: 'testnet' },
          ...(signedIn
            ? {
                user: { id: 'usr_me', authProvider: 'google', displayName: 'Me', checklist: {} },
                permissions,
                wallets: [],
              }
            : {}),
        });
      }
      if (!url.startsWith('/api/admin/')) return json({ ok: true, drafts: [] });
      sent.push({ url, body });
      const refusal = refuse[(body?.action as string) ?? url.split('?')[0]!.split('/').at(-1)!];
      if (refusal)
        return json({ ok: false, error: { code: refusal[1], message: `Refused: ${refusal[1]}` } }, refusal[0]);
      if (url.includes('/overview')) {
        return json({
          ok: true,
          network: 'testnet',
          accounts: { total: 1234, confirmed: 1230, needsAttention: 4, suspended: 1, admins: 1 },
          sponsorship: { paused, last24h: { used: 12, max: 200, walletUsed: 3, walletMax: 100 } },
          treasury: {
            state: 'ok',
            spendableXlm: '9997',
            checkedAt: '2027-01-01T10:00:00.000Z',
            publicKey: 'GTREASURY',
            floorXlm: 25,
          },
          setup: { walletKey: 'derived', sessionSecret: 'dedicated', sponsorKey: 'stored', earlierWalletKeys: 0 },
        });
      }
      if (url.includes('/audit')) {
        return json({
          ok: true,
          events: [
            {
              seq: 2,
              occurredAt: '2027-01-01T10:00:00.000Z',
              action: 'account.role_changed',
              outcome: 'ALLOWED',
              actor: { label: 'm•••@example.com' },
              target: { label: null },
              metadata: { from: 'USER', to: 'ADMIN' },
            },
            {
              seq: 1,
              occurredAt: '2027-01-01T09:00:00.000Z',
              action: 'something.new',
              outcome: 'DENIED',
              actor: null,
              target: null,
              metadata: { reason: 'suspended' },
            },
          ],
          nextCursor: null,
          ...(url.includes('cursor') ? {} : { log }),
        });
      }
      if (url.includes('/sponsorship')) {
        paused = body?.action === 'pause';
        return json({ ok: true, changed: true });
      }
      if (body?.action === 'search') {
        return json({ ok: true, accounts: people.filter((p) => p.id === body.q), nextCursor: null });
      }
      if (body?.action === 'reveal') return json({ ok: true, email: 'anna@example.com' });
      if (body?.action === 'retry') {
        return json({ ok: true, wallet: { ...people[0]!.wallet, provisioningStatus: 'CONFIRMED', canRetry: false } });
      }
      if (body?.action === 'set_status' || body?.action === 'set_role') {
        people = people.map(
          (p) =>
            (p.id === body.userId
              ? { ...p, ...(body.role ? { role: body.role } : { status: body.status }) }
              : p) as typeof p,
        );
        return json({ ok: true, changed: true });
      }
      if (url.includes('cursor=')) return json({ ok: true, accounts: [account('usr_c')], nextCursor: null });
      return json({ ok: true, accounts: people, nextCursor });
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  async function open(hash: string) {
    window.location.hash = hash;
    render(
      <AuthProvider>
        <ToastProvider>
          <ProgramsProvider>
            <Load />
            <HandoffProvider>
              <AppShell route="admin">
                <Admin />
              </AppShell>
            </HandoffProvider>
            <StepUpDialog />
          </ProgramsProvider>
        </ToastProvider>
      </AuthProvider>,
    );
    await act(async () => fireEvent.click(screen.getByText('load')));
  }
  const person = async (name: string) => {
    fireEvent.click(await screen.findByRole('button', { name: new RegExp(name) }));
  };
  const click = (name: string | RegExp, within_: HTMLElement = document.body) =>
    act(async () => fireEvent.click(within(within_).getByRole('button', { name })));
  const posts = (action: string) => sent.filter((s) => s.body?.action === action);

  it('asks for nothing and links nowhere for someone without access', async () => {
    permissions = [];
    await open('#/admin');
    expect(screen.getByRole('heading', { name: 'You don’t have access' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Admin' })).toBeNull();
    expect(sent).toEqual([]);
  });

  it('asks a visitor to sign in', async () => {
    signedIn = false;
    await open('#/admin/accounts');
    expect(screen.getByRole('heading', { name: 'Sign in to continue' })).toBeInTheDocument();
    expect(sent).toEqual([]);
  });

  it('shows the overview and keeps the Testnet notice', async () => {
    await open('#/admin');
    expect(await screen.findByText('1,234')).toBeInTheDocument();
    expect(screen.getByText('Testnet, unaudited')).toBeInTheDocument();
    expect(screen.getByRole('meter', { name: 'Used in the last 24 hours' })).toHaveAttribute(
      'aria-valuetext',
      '12 of 200',
    );
    expect(screen.getByText(/Give it its own value before Mainnet, and follow/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Admin' })).toHaveAttribute('aria-current', 'page');
  });

  it('pauses only after a confirmation that starts on Cancel', async () => {
    await open('#/admin');
    await screen.findByText('1,234');
    await click('Pause');
    const dialog = screen.getByRole('dialog', { name: 'Pause new accounts?' });
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus();
    expect(posts('pause')).toEqual([]);
    await click('Pause new accounts', dialog);
    expect(posts('pause')).toHaveLength(1);
    expect(await screen.findByRole('button', { name: 'Resume' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('gives an auditor the same pages without any action', async () => {
    permissions = READS;
    people = [
      account('usr_a', {
        wallet: { ...account('usr_a').wallet, provisioningStatus: 'FAILED_RETRYABLE', canRetry: true },
      }),
    ];
    await open('#/admin/accounts');
    expect(screen.getByText('Read-only')).toBeInTheDocument();
    await person('a•••@example.com');
    expect(screen.getByText('usr_a')).toBeInTheDocument();
    for (const name of [/Reveal/, /Suspend/, /Make/, /Try set-up/]) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
  });

  it('suspends with a reason, and shows what the server then says', async () => {
    await open('#/admin/accounts');
    await person('a•••@example.com');
    await click('Suspend account');
    const dialog = screen.getByRole('dialog', { name: 'Suspend a•••@example.com?' });
    await click('Suspend account', dialog);
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Write a short reason first.');
    expect(posts('set_status')).toEqual([]);
    fireEvent.change(within(dialog).getByLabelText('Reason'), { target: { value: ' Spam ' } });
    await click('Suspend account', dialog);
    expect(posts('set_status')[0]!.body).toEqual({
      action: 'set_status',
      userId: 'usr_a',
      status: 'SUSPENDED',
      reason: 'Spam',
    });
    expect(await screen.findByRole('button', { name: 'Reactivate account' })).toBeInTheDocument();
  });

  it('keeps the dialog open with the server’s words when an action is refused', async () => {
    refuse.set_role = [409, 'CANNOT_CHANGE_SELF'];
    await open('#/admin/accounts');
    await person('a•••@example.com');
    await click('Make admin');
    const dialog = screen.getByRole('dialog', { name: 'Make a•••@example.com an admin?' });
    await click('Make admin', dialog);
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Refused: CANNOT_CHANGE_SELF');
  });

  it('asks for a fresh sign-in, and cancelling it changes nothing', async () => {
    refuse.reveal = [403, 'FRESH_SIGN_IN_REQUIRED'];
    await open('#/admin/accounts');
    await person('a•••@example.com');
    await click('Reveal email');
    const dialog = await screen.findByRole('dialog', { name: 'Confirm it’s you' });
    await click('Cancel', dialog);
    expect(screen.queryByText('anna@example.com')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    refuse = {};
    await click('Reveal email');
    expect(await screen.findByText('anna@example.com')).toBeInTheDocument();
  });

  it('retries a failed set-up', async () => {
    people = [
      account('usr_a', {
        wallet: { ...account('usr_a').wallet, provisioningStatus: 'FAILED_RETRYABLE', canRetry: true },
      }),
    ];
    await open('#/admin/accounts');
    await person('a•••@example.com');
    await click('Try set-up again');
    expect(posts('retry')).toHaveLength(1);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Try set-up again' })).toBeNull());
  });

  it('does not offer to change your own account', async () => {
    people = [account('usr_a', { isYou: true, role: 'ADMIN' })];
    await open('#/admin/accounts');
    await person('a•••@example.com');
    expect(screen.getByText(/Only another admin can change your role/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Suspend|Make/ })).toBeNull();
  });

  it('searches without putting the email in the address, and explains an empty answer', async () => {
    await open('#/admin/accounts');
    await screen.findByRole('button', { name: /a•••@example.com/ });
    fireEvent.change(screen.getByLabelText('Find an account'), { target: { value: 'nobody@example.com' } });
    await click('Find');
    expect(await screen.findByText('No account matches that.')).toBeInTheDocument();
    expect(posts('search')[0]!.body).toEqual({ action: 'search', q: 'nobody@example.com' });
    expect(sent.some((s) => s.url.includes('nobody'))).toBe(false);
    await click('Show all accounts');
    expect(await screen.findByRole('button', { name: /a•••@example.com/ })).toBeInTheDocument();
  });

  it('opens a filtered list from a link, and adds the next page', async () => {
    nextCursor = 'next';
    await open('#/admin/accounts?show=attention');
    expect(await screen.findByText('2 accounts shown')).toBeInTheDocument();
    expect(sent[0]!.url).toContain('setup=needs_attention');
    await click('Show more');
    expect(await screen.findByText('3 accounts, all shown')).toHaveFocus();
    expect(sent.at(-1)!.url).toContain('setup=needs_attention&cursor=next');
  });

  it('says so when the session has ended, and can try again after a failure', async () => {
    refuse.users = [401, 'UNAUTHENTICATED'];
    await open('#/admin/accounts');
    expect(await screen.findByText('Your session has ended. Sign in again to continue.')).toBeInTheDocument();
    signedIn = false;
    await click('Sign in', screen.getByRole('alert'));
    expect(screen.getByRole('heading', { name: 'Sign in to continue' })).toBeInTheDocument();
    signedIn = true;
    await act(async () => fireEvent.click(screen.getByText('load')));
    refuse.audit = [500, 'ADMIN_REQUEST_FAILED'];
    await act(async () => void (window.location.hash = '#/admin/audit'));
    expect(await screen.findByText('Refused: ADMIN_REQUEST_FAILED')).toBeInTheDocument();
    refuse = {};
    await click('Try again');
    expect(await screen.findByText('All 2 records are intact')).toBeInTheDocument();
  });

  it('reads the security log in plain words, including events it does not know', async () => {
    await open('#/admin/audit');
    const rows = within(await screen.findByRole('list', { name: 'Security log' })).getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('Role changed');
    expect(rows[0]).toHaveTextContent('By m•••@example.com, on a deleted account. User to Admin');
    expect(rows[1]).toHaveTextContent('something.new');
    expect(rows[1]).toHaveTextContent('Refused');
    expect(rows[1]).toHaveTextContent('No signed-in account. reason: suspended');
  });

  it('warns loudly when the log was tampered with', async () => {
    log = { intact: false, brokenAt: 7 };
    await open('#/admin/audit');
    expect(await screen.findByRole('alert')).toHaveTextContent('Record 7 was changed, or one before it is missing');
  });

  it('links to the console from Settings for approved roles only, which is how phones reach it', async () => {
    render(
      <AuthProvider>
        <ToastProvider>
          <Load />
          <Account />
        </ToastProvider>
      </AuthProvider>,
    );
    expect(screen.queryByRole('link', { name: /^Admin/ })).toBeNull();
    await act(async () => fireEvent.click(screen.getByText('load')));
    expect(screen.getByRole('link', { name: /^Admin/ })).toHaveAttribute('href', '#/admin');
    permissions = [];
    await act(async () => fireEvent.click(screen.getByText('load')));
    expect(screen.queryByRole('link', { name: /^Admin/ })).toBeNull();
  });
});
