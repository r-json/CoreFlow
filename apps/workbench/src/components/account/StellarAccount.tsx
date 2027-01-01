import { useRef, useState, type ReactNode } from 'react';
import { useAuth } from '../../auth';
import { middleTruncate } from '../../lib/format';
import { ExplorerLink } from '../ExplorerLink';
import { Button, Group, SETUP, Tag } from '../kit';
import { Callout, CopyButton } from '../ui';

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="group-row grid gap-1.5 px-4 py-3.5">
      <dt className="text-sm text-[var(--text-muted)]">{label}</dt>
      <dd className="m-0 flex flex-wrap items-center gap-x-4 gap-y-2">{children}</dd>
    </div>
  );
}

/** The person's Stellar account: its address, its sign-up transaction, and a way to finish an interrupted set-up. */
export function StellarAccount() {
  const { primaryWallet: wallet, retrySponsor, markChecklist } = useAuth();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const result = useRef<HTMLParagraphElement>(null);
  if (!wallet) return null;
  const [state, tone] = SETUP[wallet.provisioningStatus];
  const own = wallet.custodyMode === 'VARIAL_SELF_CUSTODY';
  const unfinished = !wallet.signupTxHash;

  async function finish() {
    if (busy) return;
    setBusy(true);
    setError(null);
    const res = await retrySponsor();
    setBusy(false);
    if (!res.ok) return setError(res.error ?? 'Could not finish the set-up. Try again.');
    if (!res.ready)
      return setError('We tried again and set-up is still not finished. Please wait a minute, then try once more.');
    setDone(true);
    // The button goes away, so keyboard focus needs somewhere to stay.
    requestAnimationFrame(() => result.current?.focus());
  }

  return (
    <div className="grid gap-4">
      {unfinished ? (
        <Callout tone="warn" role="status" title="Your Stellar account is not ready yet">
          <p>{wallet.provisioningError ?? 'Set-up has not finished. Your details are saved.'}</p>
          <p>You can use every other part of CoreFlow in the meantime.</p>
          {error ? (
            <p role="alert" className="font-medium">
              {error}
            </p>
          ) : null}
          <Button look="secondary" onClick={() => void finish()} className="mt-1">
            {busy ? 'Setting up…' : 'Finish set-up'}
          </Button>
        </Callout>
      ) : done ? (
        <p ref={result} tabIndex={-1} role="status" className="text-sm text-[var(--ok)] focus:outline-none">
          Your Stellar account is ready.
        </p>
      ) : null}
      <Group title="Your Stellar account">
        <dl className="m-0">
          <Fact label="Address">
            <code className="min-w-0 font-mono text-sm [overflow-wrap:anywhere]">{wallet.publicKey}</code>
            <CopyButton text={wallet.publicKey} label="Copy address" />
            {unfinished ? null : (
              <ExplorerLink href={wallet.accountExplorerUrl} onClick={() => markChecklist('viewedReceipt')}>
                View account on Stellar Expert
              </ExplorerLink>
            )}
          </Fact>
          {wallet.signupTxHash ? (
            <Fact label="Sign-up transaction">
              <code className="font-mono text-sm" title={wallet.signupTxHash}>
                {middleTruncate(wallet.signupTxHash, 8)}
              </code>
              {wallet.signupLedger ? (
                <span className="text-sm tabular-nums text-[var(--text-muted)]">Ledger {wallet.signupLedger}</span>
              ) : null}
              <CopyButton text={wallet.signupTxHash} label="Copy transaction ID" />
              {wallet.explorerUrl ? (
                <ExplorerLink href={wallet.explorerUrl} onClick={() => markChecklist('viewedReceipt')}>
                  View transaction on Stellar Expert
                </ExplorerLink>
              ) : null}
            </Fact>
          ) : null}
          <Fact label="Status">
            <Tag tone={tone}>{state}</Tag>
            <span className="text-sm text-[var(--text-muted)]">
              {wallet.network === 'mainnet' ? 'Mainnet' : 'Testnet. Test funds only, with no real value.'}
            </span>
          </Fact>
          <Fact label="Who holds the key">
            <span className="text-sm">
              {own
                ? 'You do, in your Varial wallet. CoreFlow never sees it.'
                : 'CoreFlow stores it encrypted. You can copy it out from Settings.'}
            </span>
          </Fact>
        </dl>
      </Group>
    </div>
  );
}
