import { ArrowRight, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useAuth, type ClaimDraftClient } from '../auth';
import { StellarAccount } from '../components/account/StellarAccount';
import { SignInPrompt } from '../components/account/SignInPrompt';
import { LoadingRows } from '../components/LoadingRows';
import { OnboardingChecklist } from '../components/OnboardingChecklist';
import { Button, Group, Row, Title } from '../components/kit';
import { useToast } from '../components/Toast';
import { REAL_WORLD_PRESETS } from '../lib/presets';
import { hrefFor } from '../lib/router';
import { useHandoff } from '../state';

const DATE = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const ICON_BUTTON =
  'inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--fill)] hover:text-[var(--text)]';

export function Workspace() {
  const { authenticated, loading, openTutorial } = useAuth();
  return (
    <div className="mx-auto grid max-w-[920px] gap-8 px-4 py-8 sm:px-8">
      <Title
        lede="Your Stellar account, first steps and saved drafts."
        actions={
          <Button look="secondary" onClick={() => openTutorial(0)}>
            Open tutorial
          </Button>
        }
      >
        Workspace
      </Title>
      {loading ? (
        <LoadingRows label="Loading your account" rows={3} />
      ) : authenticated ? (
        <StellarAccount />
      ) : (
        <SignInPrompt title="Save your work">
          Sign in with Google or your Varial wallet to save drafts and get a Stellar Testnet account. Every tool also
          works without an account.
        </SignInPrompt>
      )}
      <OnboardingChecklist />
      <Drafts />
      <Group>
        <Row
          href={hrefFor('account', 'lab')}
          title="Post-quantum lab"
          detail="Try a signature designed to resist quantum computers"
        />
      </Group>
    </div>
  );
}

function Drafts() {
  const { authenticated, drafts } = useAuth();
  const { openInCompose } = useHandoff();
  if (drafts.length === 0) {
    return (
      <section className="grid gap-4" aria-labelledby="drafts">
        <div className="px-1">
          <h2 id="drafts" className="text-xl font-bold tracking-[-0.018em]">
            {authenticated ? 'No drafts yet' : 'Start from an example'}
          </h2>
          <p className="mt-1 text-[var(--text-muted)]">
            A claim is a fact your server signs for a contract. Open an example in Compose, change it
            {authenticated ? ', and save it here.' : ' and check it.'}
          </p>
        </div>
        <div className="group-list overflow-hidden rounded-2xl bg-[var(--surface)]">
          {REAL_WORLD_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => openInCompose(p.id)}
              className="group-row flex w-full cursor-pointer items-center gap-4 px-4 py-3.5 text-left transition-colors hover:bg-[var(--surface-2)]"
            >
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{p.label}</span>
                <span className="block text-sm text-[var(--text-muted)]">{p.story}</span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
            </button>
          ))}
        </div>
      </section>
    );
  }
  return (
    <section className="grid gap-3" aria-labelledby="drafts">
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <h2 id="drafts" tabIndex={-1} className="text-xl font-bold tracking-[-0.018em] focus:outline-none">
          Saved drafts
        </h2>
        <Button look="secondary" onClick={() => openInCompose('kyc')}>
          New claim
        </Button>
      </div>
      <ul className="group-list m-0 list-none overflow-hidden rounded-2xl bg-[var(--surface)] p-0">
        {drafts.map((d) => (
          <DraftRow key={d.id} draft={d} />
        ))}
      </ul>
    </section>
  );
}

function DraftRow({ draft }: { draft: ClaimDraftClient }) {
  const { updateDraft, deleteDraft } = useAuth();
  const { openDraftInCompose } = useHandoff();
  const { toast } = useToast();
  const [title, setTitle] = useState<string | null>(null);

  async function rename() {
    const next = title?.trim();
    if (!next) return;
    const res = await updateDraft(draft.id, { title: next });
    if (res.ok) setTitle(null);
    else toast({ title: 'Could not rename the draft', description: res.error ?? 'Try again.', tone: 'bad' });
  }

  async function remove() {
    const res = await deleteDraft(draft.id);
    if (res.ok) {
      document.getElementById('drafts')?.focus();
      toast({ title: 'Draft deleted', description: draft.title, tone: 'info' });
    } else toast({ title: 'Could not delete the draft', description: res.error ?? 'Try again.', tone: 'bad' });
  }

  return (
    <li className="group-row flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
      {title === null ? (
        <>
          <span className="min-w-0 flex-1 basis-48">
            <span className="block font-medium [overflow-wrap:anywhere]">{draft.title}</span>
            <span className="block text-sm text-[var(--text-muted)] [overflow-wrap:anywhere]">
              {draft.claimTypeName}, updated{' '}
              <time dateTime={draft.updatedAt}>{DATE.format(new Date(draft.updatedAt))}</time>
            </span>
          </span>
          <span className="flex items-center gap-1">
            <Button look="secondary" aria-label={`Open ${draft.title}`} onClick={() => openDraftInCompose(draft)}>
              Open
            </Button>
            <button
              type="button"
              aria-label={`Rename ${draft.title}`}
              className={ICON_BUTTON}
              onClick={() => setTitle(draft.title)}
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={`Delete ${draft.title}`}
              className={ICON_BUTTON}
              onClick={() => void remove()}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </span>
        </>
      ) : (
        <form
          className="flex w-full flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void rename();
          }}
        >
          <input
            autoFocus
            type="text"
            aria-label="Draft name"
            className="wb-input min-w-0 flex-1 basis-48"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Button type="submit">Save name</Button>
          <Button look="secondary" onClick={() => setTitle(null)}>
            Cancel
          </Button>
        </form>
      )}
    </li>
  );
}
