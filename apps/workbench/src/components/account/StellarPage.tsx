import { useRef, useState } from 'react';
import { useAuth } from '../../auth';
import { Button, Group } from '../kit';
import { Callout, CopyButton } from '../ui';
import { SignInPrompt } from './SignInPrompt';
import { StellarAccount } from './StellarAccount';

export function StellarPage() {
  const { authenticated, primaryWallet } = useAuth();
  if (!authenticated || !primaryWallet) {
    return (
      <SignInPrompt title="Get a Stellar Testnet account">
        Sign in with Google and we create one for you, or sign in with your own Varial wallet.
      </SignInPrompt>
    );
  }
  return (
    <>
      <StellarAccount />
      {primaryWallet.canExportSecret ? <CopySecretKey /> : null}
      <LinkWallet />
    </>
  );
}

function CopySecretKey() {
  const { exportSecretKey } = useAuth();
  const [understood, setUnderstood] = useState(false);
  const [secret, setSecret] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // One at a time, so a double click cannot use up the fresh sign-in and then ask for another. The
  // button stays enabled because a disabled one cannot take focus back from the dialog.
  const working = useRef(false);

  async function reveal() {
    if (working.current) return;
    setError(null);
    if (!understood) return setError('Tick the box first to confirm that you understand.');
    working.current = true;
    const res = await exportSecretKey();
    working.current = false;
    if (res.ok && res.secretKey) setSecret(res.secretKey);
    else if (!res.cancelled) setError(res.error ?? 'Could not get your key. Try again.');
  }

  return (
    <section className="wb-card grid gap-4">
      <div>
        <h2 className="text-xl font-bold tracking-[-0.018em]">Copy your secret key</h2>
        <p className="mt-1 text-[var(--text-muted)]">
          Use it to move this account to your own wallet, such as Varial. We ask you to sign in again first.
        </p>
      </div>
      {secret ? (
        <div role="status" className="grid justify-items-start gap-3 rounded-xl bg-[var(--warn-soft)] p-4">
          <p className="text-sm font-medium text-[var(--warn)]">
            Keep this key private. Anyone who has it controls the account. CoreFlow will never ask you for it.
          </p>
          <code className="font-mono text-sm [overflow-wrap:anywhere]">{secret}</code>
          <div className="flex flex-wrap gap-2">
            <CopyButton text={secret} label="Copy secret key" />
            <Button look="secondary" onClick={() => setSecret(null)}>
              Hide key
            </Button>
          </div>
        </div>
      ) : (
        <>
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 accent-[var(--accent)]"
              checked={understood}
              onChange={(e) => setUnderstood(e.target.checked)}
            />
            <span>I understand that anyone with this key controls the account.</span>
          </label>
          <div>
            <Button look="secondary" onClick={() => void reveal()}>
              Show secret key
            </Button>
          </div>
        </>
      )}
      {error ? <Callout role="alert" tone="bad" title={error} /> : null}
    </section>
  );
}

function LinkWallet() {
  const { wallets, linkVarialWallet, updateAccount } = useAuth();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const linked = wallets.filter((w) => w.custodyMode === 'EXTERNAL_LINKED');

  async function link() {
    if (busy) return;
    setResult(null);
    setBusy(true);
    const res = await linkVarialWallet();
    setBusy(false);
    setResult({
      ok: res.ok,
      text: !res.ok
        ? (res.error ?? 'Could not link this address. Try again.')
        : res.alreadyLinked
          ? 'That address is already on your account.'
          : 'Address linked to your account.',
    });
  }

  return (
    <section className="grid gap-4">
      <div className="wb-card grid justify-items-start gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-[-0.018em]">Link another wallet</h2>
          <p className="mt-1 text-[var(--text-muted)]">
            Sign a message in Varial to show the address is yours. We save the public address only, and signing cannot
            move funds.
          </p>
        </div>
        <Button look="secondary" onClick={() => void link()}>
          {busy ? 'Waiting for Varial…' : 'Link with Varial'}
        </Button>
        {result ? (
          <Callout role={result.ok ? 'status' : 'alert'} tone={result.ok ? 'ok' : 'bad'} title={result.text} />
        ) : null}
      </div>
      {linked.length > 0 ? (
        <Group title="Linked wallets">
          {linked.map((w) => (
            <div key={w.id} className="group-row flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <code className="min-w-0 font-mono text-sm [overflow-wrap:anywhere]">{w.publicKey}</code>
              <Button
                look="secondary"
                aria-label={`Remove wallet ${w.publicKey.slice(0, 4)}…${w.publicKey.slice(-4)}`}
                onClick={() =>
                  void updateAccount({ unlinkExternalWalletId: w.id }).then((res) =>
                    setResult(
                      res.ok
                        ? { ok: true, text: 'Address removed from your account.' }
                        : { ok: false, text: res.error ?? 'Could not remove this address. Try again.' },
                    ),
                  )
                }
              >
                Remove
              </Button>
            </div>
          ))}
        </Group>
      ) : null}
    </section>
  );
}
