import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from '../src/auth';
import { StepUpDialog } from '../src/components/StepUpDialog';

vi.mock('../src/lib/varial', () => ({
  connectVarialWallet: async () => ({ ok: true, address: 'GWALLET' }),
  signVarialSep53Challenge: async () => ({ ok: true, signedMessageBase64: 'signature' }),
}));

type Sent = { url: string; body: Record<string, unknown> };

let result: { ok: boolean; secretKey?: string; error?: string } | null;

function Probe() {
  const { refreshSession, exportSecretKey, linkVarialWallet } = useAuth();
  return (
    <>
      <button onClick={() => void refreshSession()}>load</button>
      <button onClick={() => void exportSecretKey().then((r) => (result = r))}>export</button>
      <button onClick={() => void linkVarialWallet()}>link</button>
    </>
  );
}

describe('Confirm it’s you', () => {
  let sent: Sent[];
  let fresh: boolean;
  let confirmOk: boolean;
  let usedElsewhere: boolean;
  let provider: 'google' | 'varial';
  let google: { callback: (r: { credential?: string }) => void } | null;

  beforeEach(() => {
    sent = [];
    result = null;
    fresh = false;
    confirmOk = true;
    usedElsewhere = false;
    provider = 'google';
    google = null;
    window.google = {
      accounts: { id: { initialize: (o) => void (google = o as typeof google), renderButton: () => {} } },
    };
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      const json = (body: unknown, status = 200) =>
        new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
      const body = init?.body ? (JSON.parse(init.body as string) as Record<string, unknown>) : {};
      if (init?.method) sent.push({ url, body });
      if (url.includes('mode=nonce')) return json({ ok: true, clientId: 'client', nonce: 'nonce' });
      if (url.includes('/auth/session')) {
        return json({
          ok: true,
          authenticated: true,
          capabilities: { network: 'testnet', googleAuthMode: 'gis', devAuthMode: false },
          user: { id: 'u', authProvider: provider, checklist: {} },
          wallets: [],
        });
      }
      if (body.action === 'challenge') return json({ ok: true, challengeId: 'chg_1', message: 'm' });
      if (url.includes('/auth/google/callback') || body.action === 'verify') {
        if (!confirmOk) return json({ ok: false, error: { message: 'That is a different Google account.' } }, 403);
        fresh = !usedElsewhere;
        return json({ ok: true });
      }
      if (url.includes('/account/wallet')) {
        return fresh
          ? json({ ok: true, publicKey: 'G', secretKey: 'S-secret' })
          : json({ ok: false, error: { code: 'FRESH_SIGN_IN_REQUIRED', message: 'Please confirm it is you.' } }, 403);
      }
      return json({ ok: true, drafts: [] });
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete window.google;
  });

  async function askForKey() {
    render(
      <AuthProvider>
        <Probe />
        <StepUpDialog />
      </AuthProvider>,
    );
    await act(async () => screen.getByText('load').click());
    await act(async () => screen.getByText('export').click());
    return screen.findByRole('dialog', { name: 'Confirm it’s you' });
  }
  const exports = () => sent.filter((s) => s.body.action === 'export_secret').length;

  it('asks for a new Google sign-in, then finishes what was asked for', async () => {
    const dialog = await askForKey();
    expect(dialog).toHaveAccessibleDescription('Sign in again to show your secret key.');
    expect(result).toBeNull();
    await waitFor(() => expect(google).not.toBeNull());
    await act(async () => google!.callback({ credential: 'token' }));
    await waitFor(() => expect(result?.secretKey).toBe('S-secret'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(sent.find((s) => s.url.includes('/google/callback'))?.body).toEqual({
      credential: 'token',
      purpose: 'step_up',
    });
    expect(exports()).toBe(2);
  });

  it('says so when another tab used the new sign-in first', async () => {
    usedElsewhere = true;
    await askForKey();
    await waitFor(() => expect(google).not.toBeNull());
    await act(async () => google!.callback({ credential: 'token' }));
    await waitFor(() => expect(result).toEqual({ ok: false, error: 'Please confirm it is you.' }));
  });

  it('stays open and explains when it was a different account', async () => {
    confirmOk = false;
    await askForKey();
    await waitFor(() => expect(google).not.toBeNull());
    await act(async () => google!.callback({ credential: 'token' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('That is a different Google account.');
    expect(result).toBeNull();
    expect(exports()).toBe(1);
  });

  it.each(['button', 'Escape'])('stops when cancelled with the %s', async (how) => {
    const dialog = await askForKey();
    const close = vi.spyOn(HTMLDialogElement.prototype, 'close').mockImplementation(function (this: HTMLDialogElement) {
      attached = this.isConnected;
    });
    let attached = false;
    await act(async () => {
      if (how === 'button') screen.getByText('Cancel').click();
      else fireEvent(dialog, new Event('cancel', { cancelable: true }));
    });
    await waitFor(() => expect(result).toEqual({ ok: false, cancelled: true }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(exports()).toBe(1);
    // Closed while still on the page, which is what lets the browser give focus back.
    expect(attached).toBe(true);
    close.mockRestore();
  });

  it('asks wallet users for a signature instead', async () => {
    provider = 'varial';
    await askForKey();
    await act(async () => screen.getByText('Sign with Varial').click());
    await waitFor(() => expect(result?.secretKey).toBe('S-secret'));
    expect(sent.find((s) => s.body.action === 'challenge')?.body.purpose).toBe('step_up');
  });

  it('links a wallet by signature', async () => {
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await act(async () => screen.getByText('link').click());
    await waitFor(() => expect(sent.map((s) => s.body.action)).toEqual(['challenge', 'verify']));
    expect(sent[0]!.body.purpose).toBe('link_address');
  });
});
