import { AnimatePresence, motion } from 'framer-motion';
import { ExternalLink, KeyRound, Loader2, ShieldCheck, UserCheck, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../auth';
import { loadGoogleIdentityServices } from '../lib/googleGis';
import { MODAL_BACKDROP_VARIANTS, MODAL_CARD_VARIANTS, TRANSITION_FAST } from '../lib/motion';

export function SignInModal() {
  const {
    signInModalOpen,
    closeSignInModal,
    signInWithGoogle,
    completeGoogleGisLogin,
    signInWithVarial,
    capabilities,
    authError,
  } = useAuth();
  const [varialBusy, setVarialBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [gisReady, setGisReady] = useState(false);
  const [gisLoading, setGisLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [varialMissing, setVarialMissing] = useState(false);
  const [gisAttempt, setGisAttempt] = useState(0);
  const gisContainerRef = useRef<HTMLDivElement | null>(null);

  const useGis = capabilities.googleAuthMode === 'gis';

  useEffect(() => {
    if (!signInModalOpen) {
      setLocalError(null);
      setVarialMissing(false);
      setVarialBusy(false);
      setGoogleBusy(false);
      setGisReady(false);
      setGisLoading(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeSignInModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [signInModalOpen, closeSignInModal]);

  useEffect(() => {
    if (!signInModalOpen || !useGis) return;
    let cancelled = false;
    setGisLoading(true);
    setGisReady(false);

    (async () => {
      try {
        const res = await fetch('/api/auth/google/start?mode=nonce', { credentials: 'same-origin' });
        const data = (await res.json()) as {
          ok?: boolean;
          clientId?: string;
          nonce?: string;
          error?: { message?: string };
        };
        if (!res.ok || !data.clientId || !data.nonce) {
          throw new Error(data.error?.message ?? 'Could not initialize Google Sign-In challenge.');
        }

        const gis = await loadGoogleIdentityServices();
        if (cancelled || !gisContainerRef.current) return;

        gisContainerRef.current.innerHTML = '';
        gis.initialize({
          client_id: data.clientId,
          nonce: data.nonce,
          ux_mode: 'popup',
          callback: (resp) => {
            if (!resp.credential) {
              setLocalError('Google Sign-In did not return a credential.');
              return;
            }
            setLocalError(null);
            setGoogleBusy(true);
            void completeGoogleGisLogin(resp.credential, '/#/payments').then((result) => {
              setGoogleBusy(false);
              if (!result.ok) {
                setLocalError(result.error ?? 'Google Sign-In verification failed.');
                // The server consumed this nonce, so the current button can only fail again.
                setGisAttempt((n) => n + 1);
              }
            });
          },
        });

        gis.renderButton(gisContainerRef.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'pill',
          width: 340,
        });
        setGisReady(true);
      } catch (err) {
        if (!cancelled) {
          setLocalError(err instanceof Error ? err.message : 'Unable to initialize Google Sign-In.');
        }
      } finally {
        if (!cancelled) setGisLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [signInModalOpen, useGis, completeGoogleGisLogin, gisAttempt]);

  async function handleVarial() {
    setLocalError(null);
    setVarialMissing(false);
    setVarialBusy(true);
    const res = await signInWithVarial();
    setVarialBusy(false);
    if (!res.ok) {
      setLocalError(res.error ?? 'Varial authentication failed.');
      if (res.notInstalled) setVarialMissing(true);
    }
  }

  const displayedError = localError ?? authError;

  return (
    <AnimatePresence>
      {signInModalOpen ? (
        <motion.div
          key="signin-backdrop"
          variants={MODAL_BACKDROP_VARIANTS}
          initial="hidden"
          animate="visible"
          exit="exit"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeSignInModal();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="signin-modal-title"
        >
          <motion.div
            variants={MODAL_CARD_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="w-full max-w-md overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
              <div>
                <h2 id="signin-modal-title" className="text-base font-bold tracking-tight text-[var(--text)]">
                  Sign in to CoreFlow
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">Choose Google or your Varial Stellar wallet.</p>
              </div>
              <button
                type="button"
                onClick={closeSignInModal}
                aria-label="Close sign in dialog"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid gap-3 p-5">
              {/* Option 1: Google Account (GIS RS256 OIDC when active, PKCE redirect fallback) */}
              {useGis ? (
                <div className="grid gap-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
                    {googleBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-text)]" aria-hidden="true" />
                    ) : (
                      <UserCheck className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
                    )}
                    {googleBusy ? 'Verifying Google account & sponsoring Stellar address…' : 'Google Account'}
                  </div>
                  <p className="m-0 text-xs leading-relaxed text-[var(--text-muted)]">
                    Automatically provisions an encrypted Testnet Stellar account and records a CAP-33 registration
                    transaction. Export your key or delete your account at any time.
                  </p>
                  <div className="flex min-h-[44px] items-center justify-center pt-1">
                    <div ref={gisContainerRef} className={googleBusy ? 'pointer-events-none opacity-60' : ''} />
                    {gisLoading && !gisReady ? (
                      <span className="inline-flex items-center gap-2 text-xs text-[var(--text-muted)]">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-text)]" aria-hidden="true" />
                        Loading Google Sign-In…
                      </span>
                    ) : null}
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => signInWithGoogle('/#/payments')}
                  className="grid gap-1 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] p-4 text-left transition hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]/40 cursor-pointer"
                >
                  <span className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
                    <UserCheck className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
                    Continue with Google
                  </span>
                  <span className="text-xs leading-relaxed text-[var(--text-muted)]">
                    Automatically provisions an encrypted Testnet Stellar account and records a CAP-33 registration
                    transaction. Export your key or delete your account at any time.
                  </span>
                </button>
              )}

              {/* Option 2: Varial Wallet (SEP-53) */}
              <button
                type="button"
                disabled={varialBusy || googleBusy}
                onClick={() => void handleVarial()}
                className="grid gap-1 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] p-4 text-left transition hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]/40 cursor-pointer disabled:opacity-60"
              >
                <span className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
                  {varialBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-text)]" aria-hidden="true" />
                  ) : (
                    <KeyRound className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
                  )}
                  {varialBusy ? 'Waiting for Varial signature…' : 'Connect Varial Wallet'}
                </span>
                <span className="text-xs leading-relaxed text-[var(--text-muted)]">
                  Self-custodial sign-in via a single-use SEP-53 message challenge (proves key ownership without
                  spending XLM). First sign-in records a verifiable Stellar registration transaction.
                </span>
              </button>

              <AnimatePresence>
                {displayedError ? (
                  <motion.div
                    key="signin-error"
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={TRANSITION_FAST}
                    role="alert"
                    className="grid gap-1.5 rounded-xl border border-rose-500/30 bg-[var(--bad-soft)] p-3 text-xs text-[var(--bad)]"
                  >
                    <p className="m-0 font-medium">{displayedError}</p>
                    {varialMissing ? (
                      <a
                        href="https://www.varialwallet.com/"
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[var(--accent-text)] underline"
                      >
                        Install Varial Wallet
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    ) : null}
                  </motion.div>
                ) : null}
              </AnimatePresence>

              <div className="flex items-start gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs leading-relaxed text-[var(--text-muted)]">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ok)]" aria-hidden="true" />
                <span>
                  Security note: CoreFlow never writes email addresses on-chain and never asks Varial users to sign
                  balance-moving transactions during authentication.
                </span>
              </div>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
