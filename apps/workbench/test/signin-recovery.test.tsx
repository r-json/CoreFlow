import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from '../src/auth';
import { SignInModal } from '../src/components/SignInModal';

type GisOptions = { nonce?: string; callback: (r: { credential?: string }) => void };

const CAPABILITIES = {
  network: 'testnet',
  googleAuthConfigured: true,
  googleAuthMode: 'gis',
  googleClientId: 'client',
  devAuthMode: false,
  sponsorConfigured: true,
};

function Probe() {
  const { refreshSession, openSignInModal, tutorialOpen, authenticated } = useAuth();
  return (
    <>
      <button onClick={() => void refreshSession().then(openSignInModal)}>start</button>
      <output>{`auth:${authenticated} tour:${tutorialOpen}`}</output>
    </>
  );
}

describe('Google sign-in recovery', () => {
  let initialized: GisOptions[];
  let nonces: number;
  let signedIn: boolean;
  let isNewUser: boolean;
  let callbackOk: boolean;

  beforeEach(() => {
    initialized = [];
    nonces = 0;
    signedIn = false;
    isNewUser = true;
    callbackOk = true;
    window.google = {
      accounts: { id: { initialize: (o) => void initialized.push(o as GisOptions), renderButton: () => {} } },
    };
    vi.stubGlobal('fetch', async (url: string) => {
      const json = (body: unknown, status = 200) =>
        new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
      if (url.includes('mode=nonce')) return json({ ok: true, clientId: 'client', nonce: `nonce-${++nonces}` });
      if (url.includes('/auth/google/callback')) {
        if (!callbackOk) return json({ ok: false, error: { message: 'Sign-in nonce expired.' } }, 401);
        signedIn = true;
        return json({ ok: true, isNewUser });
      }
      if (url.includes('/auth/session')) {
        return json({
          ok: true,
          authenticated: signedIn,
          capabilities: CAPABILITIES,
          ...(signedIn
            ? { user: { id: 'u', tutorialStep: 0, tutorialCompletedAt: null, checklist: {} }, wallets: [] }
            : {}),
        });
      }
      return json({ ok: true, drafts: [] });
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete window.google;
  });

  async function openModal() {
    render(
      <AuthProvider>
        <Probe />
        <SignInModal />
      </AuthProvider>,
    );
    await act(async () => screen.getByText('start').click());
    await waitFor(() => expect(initialized).toHaveLength(1));
  }

  it('issues a fresh nonce after a failed attempt so the next click can succeed', async () => {
    callbackOk = false;
    await openModal();
    await act(async () => initialized[0]!.callback({ credential: 'token' }));

    await waitFor(() => expect(initialized).toHaveLength(2));
    expect(initialized[1]!.nonce).not.toBe(initialized[0]!.nonce);
    expect(screen.getByRole('alert')).toHaveTextContent('Sign-in nonce expired.');
  });

  it('lands a new account on Payments, not in the developer walkthrough', async () => {
    await openModal();
    await act(async () => initialized[0]!.callback({ credential: 'token' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('auth:true tour:false'));
    expect(window.location.hash).toBe('#/payments?welcome=1');
  });

  it('does not open the walkthrough for a returning account', async () => {
    isNewUser = false;
    await openModal();
    await act(async () => initialized[0]!.callback({ credential: 'token' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('auth:true tour:false'));
  });
});

describe('loadGoogleIdentityServices', () => {
  it('starts a new download after the script failed to load', async () => {
    vi.resetModules();
    delete window.google;
    const scripts: HTMLScriptElement[] = [];
    // Kept out of the document, where the test DOM would fire its own load errors.
    const head = document.createElement('div');
    vi.spyOn(document, 'querySelector').mockImplementation((selector: string) => head.querySelector(selector));
    vi.spyOn(document.head, 'appendChild').mockImplementation((node) => {
      scripts.push(node as unknown as HTMLScriptElement);
      return head.appendChild(node);
    });
    const { loadGoogleIdentityServices } = await import('../src/lib/googleGis');

    const first = loadGoogleIdentityServices();
    const failed = expect(first).rejects.toThrow(/Could not load Google Sign-In/);
    scripts[0]!.dispatchEvent(new Event('error'));
    await failed;

    const second = loadGoogleIdentityServices();
    expect(scripts).toHaveLength(2);
    const id = { initialize: () => {}, renderButton: () => {} };
    window.google = { accounts: { id } };
    scripts[1]!.dispatchEvent(new Event('load'));
    await expect(second).resolves.toBe(id);

    vi.restoreAllMocks();
    delete window.google;
  });
});
