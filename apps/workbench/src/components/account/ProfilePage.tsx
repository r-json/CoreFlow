import { useEffect, useState, type FormEvent } from 'react';
import { useAuth, type ExperienceMode, type ScenarioPreset } from '../../auth';
import { REAL_WORLD_PRESETS } from '../../lib/presets';
import { Button } from '../kit';
import { Callout, Field } from '../ui';
import { SignInPrompt } from './SignInPrompt';

export function ProfilePage() {
  const { authenticated, user, experienceMode, setExperienceMode, updateAccount } = useAuth();
  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [handle, setHandle] = useState(user?.handle ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [preferredPreset, setPreferredPreset] = useState<ScenarioPreset>(user?.preferredPreset ?? 'kyc');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!user) return;
    setDisplayName(user.displayName);
    setHandle(user.handle ?? '');
    setBio(user.bio ?? '');
    setPreferredPreset(user.preferredPreset);
  }, [user]);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setResult(null);
    const res = await updateAccount({
      displayName: displayName.trim(),
      handle: handle.trim() || null,
      bio: bio.trim() || null,
      experienceMode,
      preferredPreset,
    });
    setBusy(false);
    setResult({ ok: res.ok, text: res.ok ? 'Your changes are saved.' : (res.error ?? 'Could not save. Try again.') });
  }

  const modeField = (
    <Field label="Detail in Compose" hint="Guided explains each field. Pro shows every byte.">
      {({ id, describedBy }) => (
        <select
          id={id}
          aria-describedby={describedBy}
          className="wb-select"
          value={experienceMode}
          onChange={(e) => setExperienceMode(e.target.value as ExperienceMode)}
        >
          <option value="guided">Guided</option>
          <option value="pro">Pro</option>
        </select>
      )}
    </Field>
  );

  if (!authenticated) {
    return (
      <>
        <SignInPrompt title="Create your profile">
          Sign in to save drafts and get a Stellar Testnet account. You can use the tools without an account.
        </SignInPrompt>
        <section className="wb-card grid max-w-xl">{modeField}</section>
      </>
    );
  }

  return (
    <form onSubmit={(e) => void save(e)} className="wb-card grid gap-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Name">
          {({ id }) => (
            <input
              id={id}
              type="text"
              autoComplete="name"
              className="wb-input"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          )}
        </Field>
        <Field label="Handle (optional)" hint="Letters, numbers, dots, dashes and underscores.">
          {({ id, describedBy }) => (
            <input
              id={id}
              aria-describedby={describedBy}
              type="text"
              className="wb-input"
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
            />
          )}
        </Field>
      </div>
      <Field label="What you are building (optional)">
        {({ id }) => (
          <textarea id={id} rows={3} className="wb-textarea" value={bio} onChange={(e) => setBio(e.target.value)} />
        )}
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        {modeField}
        <Field label="Example to start with">
          {({ id }) => (
            <select
              id={id}
              className="wb-select"
              value={preferredPreset}
              onChange={(e) => setPreferredPreset(e.target.value as ScenarioPreset)}
            >
              {REAL_WORLD_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      {result ? (
        <Callout role={result.ok ? 'status' : 'alert'} tone={result.ok ? 'ok' : 'bad'} title={result.text} />
      ) : null}
      <div>
        <Button type="submit">{busy ? 'Saving…' : 'Save changes'}</Button>
      </div>
    </form>
  );
}
