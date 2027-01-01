import { Loader2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { loadGoogleIdentityServices } from '../lib/googleGis';

/**
 * Google's own sign-in button. Each one carries a one-time code from our server, so after a failed
 * attempt it asks for a new code and draws the button again.
 */
export function GoogleButton({
  onCredential,
  onError,
}: {
  onCredential: (credential: string) => Promise<{ ok: boolean; error?: string }>;
  onError: (message: string | null) => void;
}) {
  const container = useRef<HTMLDivElement | null>(null);
  const handlers = useRef({ onCredential, onError });
  handlers.current = { onCredential, onError };
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setReady(false);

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
        if (cancelled || !container.current) return;

        container.current.innerHTML = '';
        gis.initialize({
          client_id: data.clientId,
          nonce: data.nonce,
          ux_mode: 'popup',
          callback: (resp) => {
            if (!resp.credential) {
              handlers.current.onError('Google Sign-In did not return a credential.');
              return;
            }
            handlers.current.onError(null);
            setBusy(true);
            void handlers.current.onCredential(resp.credential).then((result) => {
              if (cancelled) return;
              setBusy(false);
              if (!result.ok) {
                handlers.current.onError(result.error ?? 'Google Sign-In verification failed.');
                // The server consumed this nonce, so the current button can only fail again.
                setAttempt((n) => n + 1);
              }
            });
          },
        });

        gis.renderButton(container.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'pill',
          width: 300,
        });
        setReady(true);
      } catch (err) {
        if (!cancelled) {
          handlers.current.onError(err instanceof Error ? err.message : 'Unable to initialize Google Sign-In.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [attempt]);

  return (
    <div className="flex min-h-[44px] items-center justify-center pt-1" aria-busy={busy || loading}>
      <div ref={container} className={busy ? 'pointer-events-none opacity-60' : ''} />
      {loading && !ready ? (
        <span className="inline-flex items-center gap-2 text-xs text-[var(--text-muted)]" role="status">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-text)]" aria-hidden="true" />
          Loading Google Sign-In…
        </span>
      ) : null}
    </div>
  );
}
