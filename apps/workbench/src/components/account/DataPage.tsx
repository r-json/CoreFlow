import { useRef, useState } from 'react';
import { useAuth } from '../../auth';
import { Button, Group, LinkButton, Tag } from '../kit';
import { Callout, Field } from '../ui';
import { SignInPrompt } from './SignInPrompt';

const WHEN = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function DataPage({ onDeleted }: { onDeleted: (notice: string) => void }) {
  const { authenticated } = useAuth();
  if (!authenticated) {
    return (
      <SignInPrompt title="Manage your data">
        Sign in to download your data, sign out other devices or delete your account.
      </SignInPrompt>
    );
  }
  return (
    <>
      <section className="wb-card grid justify-items-start gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-[-0.018em]">Download your data</h2>
          <p className="mt-1 text-[var(--text-muted)]">
            One JSON file with your profile, drafts, account activity and sign-up transaction. Your secret key is not
            included.
          </p>
        </div>
        <LinkButton look="secondary" href="/api/account?export=1" download>
          Download data
        </LinkButton>
      </section>
      <Sessions />
      <DeleteAccount onDeleted={onDeleted} />
    </>
  );
}

function Sessions() {
  const { sessions, revokeOtherSessions } = useAuth();
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <div className="grid gap-3">
      <Group title="Where you are signed in">
        {sessions.map((s) => (
          <div key={s.id} className="group-row flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <span>
              <span className="block font-medium">{s.isCurrent ? 'This device' : 'Another device'}</span>
              <span className="block text-sm text-[var(--text-muted)]">
                Last active <time dateTime={s.lastSeenAt}>{WHEN.format(new Date(s.lastSeenAt))}</time>, network{' '}
                <span className="font-mono">{s.ipPrefix}</span>
              </span>
            </span>
            {s.isCurrent ? <Tag tone="ok">Active now</Tag> : null}
          </div>
        ))}
      </Group>
      {sessions.length > 1 ? (
        <div>
          <Button
            look="secondary"
            onClick={() =>
              void revokeOtherSessions().then((res) =>
                setResult(
                  res.ok
                    ? { ok: true, text: 'Every other device is signed out.' }
                    : { ok: false, text: res.error ?? 'Could not sign out the other devices. Try again.' },
                ),
              )
            }
          >
            Sign out other devices
          </Button>
        </div>
      ) : null}
      {result ? (
        <Callout role={result.ok ? 'status' : 'alert'} tone={result.ok ? 'ok' : 'bad'} title={result.text} />
      ) : null}
    </div>
  );
}

function DeleteAccount({ onDeleted }: { onDeleted: (notice: string) => void }) {
  const { deleteAccount, primaryWallet } = useAuth();
  const [word, setWord] = useState('');
  const [wordError, setWordError] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const working = useRef(false);

  async function remove() {
    if (working.current) return;
    setError(null);
    if (word.trim() !== 'DELETE') {
      setWordError('Type DELETE in capital letters to confirm.');
      input.current?.focus();
      return;
    }
    setWordError(undefined);
    working.current = true;
    const res = await deleteAccount();
    working.current = false;
    if (res.ok) onDeleted(res.notice ?? 'Your profile, drafts, sessions and stored keys are deleted from CoreFlow.');
    else if (!res.cancelled) setError(res.error ?? 'Could not delete your account. Nothing was changed. Try again.');
  }

  return (
    <section className="wb-card grid gap-4">
      <div>
        <h2 className="text-xl font-bold tracking-[-0.018em]">Delete your account</h2>
        <p className="mt-1 text-[var(--text-muted)]">
          This deletes your profile, sign-in link, drafts, sessions and stored key. You cannot undo it.
        </p>
      </div>
      {primaryWallet?.canExportSecret ? (
        <Callout tone="warn" title="Copy your secret key first if you want to keep using this Stellar address." />
      ) : null}
      <div>
        <h3 className="font-medium">What remains</h3>
        <ul className="m-0 mt-1 grid list-disc gap-1 pl-5 text-sm text-[var(--text-muted)]">
          <li>
            Your sign-up transaction stays on Stellar, where nothing can be removed. It shows your Stellar address, not
            your name or email.
          </li>
          <li>Database backups can hold a copy for a limited time, until they expire. Stored keys stay encrypted.</li>
          <li>Security log entries remain, without any link to you.</li>
        </ul>
      </div>
      <div className="max-w-xs">
        <Field label="Type DELETE to confirm" error={wordError}>
          {({ id, describedBy, invalid }) => (
            <input
              ref={input}
              id={id}
              aria-describedby={describedBy}
              aria-invalid={invalid}
              type="text"
              autoComplete="off"
              className="wb-input"
              value={word}
              onChange={(e) => setWord(e.target.value)}
            />
          )}
        </Field>
      </div>
      <div>
        <Button look="danger" onClick={() => void remove()}>
          Delete account
        </Button>
      </div>
      {error ? <Callout role="alert" tone="bad" title={error} /> : null}
    </section>
  );
}
