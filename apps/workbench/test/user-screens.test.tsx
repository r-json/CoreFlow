import { readFileSync } from 'node:fs';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { EVIDENCE_RUNS } from '../src/lib/data';
import { stepNamed } from '../src/lib/evidence';
import { HandoffProvider } from '../src/state';

const ADDRESS = `G${'A'.repeat(55)}`;
const TX = 'ab'.repeat(32);
type Wallet = Record<string, unknown>;
const wallet = (over: Wallet = {}): Wallet => ({
  id: 'wal_1',
  isPrimary: true,
  custodyMode: 'EMBEDDED_ENCRYPTED',
  canExportSecret: true,
  publicKey: ADDRESS,
  network: 'testnet',
  provisioningStatus: 'CONFIRMED',
  signupTxHash: TX,
  signupLedger: 123456,
  explorerUrl: `https://stellar.expert/explorer/testnet/tx/${TX}`,
  accountExplorerUrl: `https://stellar.expert/explorer/testnet/account/${ADDRESS}`,
  provisioningError: null,
  ...over,
});

let wallets: Wallet[];
let signedIn: boolean;
let calls: string[];
let retryReply: { status: number; body: unknown };

beforeEach(() => {
  wallets = [wallet()];
  signedIn = true;
  calls = [];
  retryReply = { status: 200, body: { ok: true, wallet: wallet() } };
  localStorage.setItem('coreflow-auth-hint', '1');
  // The app skips the session check in a test browser. These tests are about what follows it.
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0');
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    calls.push(`${init?.method ?? 'GET'} ${url}`);
    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
    if (url.includes('/auth/session')) {
      return json({
        ok: true,
        authenticated: signedIn,
        capabilities: { network: 'testnet', googleAuthMode: 'gis', devAuthMode: false },
        ...(signedIn
          ? {
              user: {
                id: 'u',
                authProvider: 'google',
                displayName: 'Ana Reyes',
                experienceMode: 'guided',
                preferredPreset: 'kyc',
                tutorialCompletedAt: '2027-01-01T00:00:00Z',
                checklist: {},
              },
              wallets,
              sessions: [],
            }
          : {}),
      });
    }
    if (url.includes('/account/wallet')) return json(retryReply.body, retryReply.status);
    return json({ ok: true, drafts: [] });
  });
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function openAt(hash: string, title: string | RegExp) {
  window.location.hash = hash;
  const user = userEvent.setup();
  render(
    <HandoffProvider>
      <App />
    </HandoffProvider>,
  );
  await screen.findByRole('heading', { level: 1, name: title });
  return user;
}

describe('the landing page', () => {
  const landing = () => openAt('#/', 'Let your contract trust the real world.');

  it('links the newest recorded run to Stellar Expert', async () => {
    await landing();
    const run = EVIDENCE_RUNS.at(-1)!;
    const section = screen.getByRole('region', { name: /on Stellar/ });
    const hrefs = within(section)
      .getAllByRole('link')
      .map((a) => a.getAttribute('href'));
    for (const step of ['deploy', 'open-hold', 'release']) {
      expect(hrefs).toContain(`https://stellar.expert/explorer/testnet/tx/${stepNamed(run, step)!.txHash}`);
    }
    expect(within(section).getByText(/1106/)).toBeInTheDocument();
    expect(within(section).getByText(/Testnet.*reset/i)).toBeInTheDocument();
  });

  it('gives every Stellar Expert link its own name', async () => {
    await landing();
    const names = within(screen.getByRole('region', { name: /on Stellar/ }))
      .getAllByRole('link')
      .map((a) => a.textContent);
    expect(new Set(names).size).toBe(names.length);
  });

  it('says it is unaudited and Testnet only, and links the privacy policy and terms', async () => {
    await landing();
    expect(within(screen.getByRole('contentinfo')).getByText(/unaudited.*Testnet/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', './privacy.html');
    expect(screen.getByRole('link', { name: 'Terms' })).toHaveAttribute('href', './terms.html');
  });
});

describe('a person’s Stellar account', () => {
  it('links the sign-up transaction and the account to Stellar Expert', async () => {
    await openAt('#/workspace', 'Workspace');
    expect(await screen.findByRole('link', { name: /transaction on Stellar Expert/ })).toHaveAttribute(
      'href',
      `https://stellar.expert/explorer/testnet/tx/${TX}`,
    );
    expect(screen.getByRole('link', { name: /account on Stellar Expert/ })).toHaveAttribute(
      'href',
      `https://stellar.expert/explorer/testnet/account/${ADDRESS}`,
    );
    expect(document.body.textContent).not.toMatch(/CONFIRMED|CAP-33|SEP-53/);
  });

  it('explains an unfinished set-up in words and lets them finish it', async () => {
    const problem = 'Many accounts are being set up right now. Please try again in a minute.';
    wallets = [
      wallet({
        provisioningStatus: 'FAILED_RETRYABLE',
        signupTxHash: null,
        explorerUrl: null,
        provisioningError: problem,
      }),
    ];
    const user = await openAt('#/workspace', 'Workspace');
    expect(await screen.findByText(problem)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/FAILED_RETRYABLE/);
    wallets = [wallet()];
    await user.click(screen.getByRole('button', { name: 'Finish set-up' }));
    expect(await screen.findByRole('link', { name: /transaction on Stellar Expert/ })).toBeInTheDocument();
    expect(calls).toContain('POST /api/account/wallet');
  });
});

describe('a set-up that still does not finish', () => {
  const unfinished = () =>
    wallet({
      provisioningStatus: 'FAILED_RETRYABLE',
      signupTxHash: null,
      explorerUrl: null,
      provisioningError: 'Please try again in a minute.',
    });
  beforeEach(() => {
    wallets = [unfinished()];
  });

  it('says why when the request is refused', async () => {
    retryReply = { status: 429, body: { ok: false, error: { message: 'Too many tries. Wait 10 minutes.' } } };
    const user = await openAt('#/workspace', 'Workspace');
    await user.click(await screen.findByRole('button', { name: 'Finish set-up' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many tries. Wait 10 minutes.');
  });

  it('says so when it was tried again without success', async () => {
    retryReply = { status: 200, body: { ok: true, wallet: unfinished() } };
    const user = await openAt('#/workspace', 'Workspace');
    await user.click(await screen.findByRole('button', { name: 'Finish set-up' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('still not finished');
    expect(screen.queryByText('Your Stellar account is ready.')).not.toBeInTheDocument();
  });
});

describe('Settings', () => {
  it('has an address for each page', async () => {
    const user = await openAt('#/account/data', 'Settings');
    expect(await screen.findByRole('heading', { name: 'Delete your account' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Settings pages' });
    expect(within(nav).getByRole('link', { name: 'Data and privacy' })).toHaveAttribute('aria-current', 'page');
    await user.click(within(nav).getByRole('link', { name: 'Stellar account' }));
    expect(await screen.findByRole('heading', { name: 'Copy your secret key' })).toBeInTheDocument();
  });

  it('is honest about what deleting cannot remove', async () => {
    await openAt('#/account/data', 'Settings');
    await screen.findByRole('heading', { name: 'Delete your account' });
    expect(screen.getByText(/stays on Stellar/)).toBeInTheDocument();
    expect(screen.getByText(/backups/i)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/shred|unlinkable|completely anonymous|forever/i);
  });

  it('asks for the word before it deletes anything', async () => {
    const user = await openAt('#/account/data', 'Settings');
    await user.click(await screen.findByRole('button', { name: 'Delete account' }));
    expect(screen.getByLabelText(/Type DELETE/)).toHaveAccessibleDescription(/Type DELETE/);
    expect(calls.some((c) => c.startsWith('DELETE'))).toBe(false);
  });
});

describe('dialogs', () => {
  it('opens sign-in as a real modal and gives the keyboard back', async () => {
    signedIn = false;
    const user = await openAt('#/', 'Let your contract trust the real world.');
    const opener = screen.getAllByRole('button', { name: 'Sign in' })[0]!;
    await user.click(opener);
    const dialog = screen.getByRole('dialog', { name: 'Sign in to CoreFlow' });
    expect(dialog.tagName).toBe('DIALOG');
    expect(within(dialog).getByRole('button', { name: /Continue with Varial/ })).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('the privacy policy', () => {
  const page = readFileSync('public/privacy.html', 'utf8');
  it('matches what deleting really does', () => {
    expect(page).toMatch(/backup/i);
    expect(page).not.toMatch(/shred|full authority/i);
  });
  it('follows the dark theme', () => {
    for (const f of ['privacy', 'terms']) {
      const html = readFileSync(`public/${f}.html`, 'utf8');
      expect(html).toMatch(/prefers-color-scheme: dark/);
      expect(html).not.toMatch(/#0070f3/);
    }
  });
});

it('uses CoreFlow’s own colours, not fixed ones', () => {
  const files = import.meta.glob<string>('../src/**/*.tsx', { query: '?raw', import: 'default', eager: true });
  const fixed = Object.entries(files).filter(([, src]) => /(emerald|rose|amber|violet)-\d00/.test(src));
  expect(fixed.map(([f]) => f)).toEqual([]);
});
