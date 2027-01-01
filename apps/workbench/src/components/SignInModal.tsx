import { KeyRound, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../auth';
import { GoogleButton } from './GoogleButton';
import { Button, LinkButton } from './kit';
import { Modal } from './Modal';

export function SignInModal() {
  const { signInModalOpen } = useAuth();
  return signInModalOpen ? <SignIn /> : null;
}

function SignIn() {
  const { capabilities, closeSignInModal, completeGoogleGisLogin, signInWithGoogle, signInWithVarial, authError } =
    useAuth();
  const [busy, setBusy] = useState<'google' | 'varial' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [varialMissing, setVarialMissing] = useState(false);
  const problem = error ?? authError;

  async function google(credential: string) {
    setBusy('google');
    const result = await completeGoogleGisLogin(credential, '/#/programs');
    setBusy(null);
    return result;
  }

  async function varial() {
    if (busy) return;
    setError(null);
    setVarialMissing(false);
    setBusy('varial');
    const res = await signInWithVarial();
    setBusy(null);
    if (res.ok) return;
    setError(res.error ?? 'Varial could not sign you in. Try again.');
    setVarialMissing(Boolean(res.notInstalled));
  }

  return (
    <Modal title="Sign in to CoreFlow" lede="New here? Signing in creates your account." onClose={closeSignInModal}>
      <div className="mt-6 grid gap-6">
        <div className="grid gap-2.5">
          {busy === 'google' ? (
            <p role="status" className="flex min-h-10 items-center justify-center gap-2 text-sm font-medium">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Signing you in…
            </p>
          ) : capabilities.googleAuthMode === 'gis' ? (
            <GoogleButton onCredential={google} onError={setError} />
          ) : (
            <Button look="secondary" large onClick={() => signInWithGoogle('/#/programs')}>
              Continue with Google
            </Button>
          )}
          <p className="text-sm text-[var(--text-muted)]">
            We create a Stellar Testnet account for you and store its key encrypted. You can copy the key out or delete
            your account at any time.
          </p>
        </div>
        <div className="grid gap-2.5 border-t border-[var(--border)] pt-6">
          <Button look="secondary" large onClick={() => void varial()}>
            {busy === 'varial' ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <KeyRound className="h-4 w-4" aria-hidden="true" />
            )}
            {busy === 'varial' ? 'Waiting for Varial…' : 'Continue with Varial'}
          </Button>
          <p className="text-sm text-[var(--text-muted)]">
            Use your own Stellar wallet. You sign a one-time message to show the address is yours. It cannot move funds.
          </p>
        </div>
        {problem ? (
          <div
            role="alert"
            className="grid justify-items-start gap-2 rounded-xl bg-[var(--bad-soft)] p-3.5 text-sm text-[var(--bad)]"
          >
            <p>{problem}</p>
            {varialMissing ? (
              <LinkButton look="secondary" href="https://www.varialwallet.com/" target="_blank" rel="noreferrer">
                Get Varial
              </LinkButton>
            ) : null}
          </div>
        ) : null}
        <p className="text-xs text-[var(--text-muted)]">
          Signing up records one transaction on Stellar Testnet. It never contains your name or email. Read the{' '}
          <a href="./privacy.html" className="text-[var(--accent-text)]">
            privacy policy
          </a>{' '}
          and{' '}
          <a href="./terms.html" className="text-[var(--accent-text)]">
            terms
          </a>
          .
        </p>
      </div>
    </Modal>
  );
}
