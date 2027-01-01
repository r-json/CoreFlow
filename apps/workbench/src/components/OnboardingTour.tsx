import { useState, type ReactNode } from 'react';
import { useAuth } from '../auth';
import { REAL_WORLD_PRESETS, type PresetId } from '../lib/presets';
import { navigate } from '../lib/router';
import { useHandoff } from '../state';
import { Button } from './kit';
import { Modal } from './Modal';

export function OnboardingTour() {
  const { tutorialOpen } = useAuth();
  return tutorialOpen ? <Tour /> : null;
}

const CHECKS = [
  'The signer is one your contract trusts.',
  'The claim is for this network and this contract.',
  'The claim has not expired.',
  'The claim has not been used before.',
  'The signature matches every byte.',
];

function Tour() {
  const {
    authenticated,
    tutorialStep,
    setTutorialStep,
    closeTutorial,
    completeTutorial,
    setExperienceMode,
    markChecklist,
    openSignInModal,
  } = useAuth();
  const { openInCompose } = useHandoff();
  const [preset, setPreset] = useState<PresetId>('kyc');

  const steps: { title: string; body: ReactNode }[] = [
    {
      title: 'What CoreFlow does',
      body: (
        <>
          <p>
            A smart contract cannot see the outside world. CoreFlow lets your server sign a fact, called a claim, and
            lets your contract verify it before it acts.
          </p>
          <p>Your server needs no wallet balance and pays no network fee.</p>
          {authenticated ? null : (
            <Button
              look="secondary"
              onClick={() => {
                closeTutorial();
                openSignInModal();
              }}
            >
              Sign in to save your work
            </Button>
          )}
        </>
      ),
    },
    {
      title: 'Pick an example',
      body: (
        <fieldset className="m-0 grid gap-2 border-0 p-0">
          <legend className="mb-3 p-0">Choose the one closest to what you are building.</legend>
          {REAL_WORLD_PRESETS.map((p) => (
            <label
              key={p.id}
              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 ${
                preset === p.id ? 'border-[var(--accent)] bg-[var(--accent-soft)]' : 'border-[var(--border)]'
              }`}
            >
              <input
                type="radio"
                name="tutorial-example"
                className="mt-1 h-4 w-4 accent-[var(--accent)]"
                checked={preset === p.id}
                onChange={() => setPreset(p.id)}
              />
              <span>
                <span className="block font-medium text-[var(--text)]">{p.label}</span>
                <span className="block text-sm">{p.story}</span>
              </span>
            </label>
          ))}
        </fieldset>
      ),
    },
    {
      title: 'Sign and verify a claim',
      body: (
        <>
          <p>
            Compose signs the claim in your browser, then runs the same five checks as your contract, in the same order:
          </p>
          <ol className="m-0 grid list-decimal gap-1.5 pl-5">
            {CHECKS.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ol>
        </>
      ),
    },
    {
      title: 'Try to break it',
      body: (
        <>
          <p>Compose has buttons that attack your own claim. Each one shows which check stops it.</p>
          <ul className="m-0 grid list-disc gap-1.5 pl-5">
            <li>Change one byte, and the signature no longer matches.</li>
            <li>Use the claim twice, and the second use is refused with error 1106.</li>
          </ul>
        </>
      ),
    },
    {
      title: 'Start building',
      body: (
        <>
          <p>Open your example in Compose, or go to Developers for the commands that generate a contract with tests.</p>
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => {
                completeTutorial();
                setExperienceMode('guided');
                markChecklist('triedGuidedCompose');
                openInCompose(preset);
              }}
            >
              Open in Compose
            </Button>
            <Button
              look="secondary"
              onClick={() => {
                completeTutorial();
                navigate('developers');
              }}
            >
              Go to Developers
            </Button>
          </div>
        </>
      ),
    },
  ];
  const last = steps.length - 1;
  const at = Math.min(Math.max(tutorialStep, 0), last);
  const step = steps[at]!;

  return (
    <Modal wide title="Tutorial" onClose={closeTutorial}>
      <div aria-live="polite" className="mt-5 min-h-72">
        <p className="text-sm tabular-nums text-[var(--text-muted)]">
          Step {at + 1} of {steps.length}
        </p>
        <h3 className="mt-1 text-2xl font-bold tracking-[-0.025em]">{step.title}</h3>
        <div className="mt-3 grid justify-items-start gap-4 text-[var(--text-muted)]">{step.body}</div>
      </div>
      <div className="mt-6 flex items-center justify-between gap-3 border-t border-[var(--border)] pt-5">
        {/* Always there, so the keyboard keeps its place from step to step. */}
        <Button look="secondary" onClick={() => (at > 0 ? setTutorialStep(at - 1) : closeTutorial())}>
          {at > 0 ? 'Back' : 'Not now'}
        </Button>
        <Button
          look={at < last ? 'primary' : 'secondary'}
          onClick={() => (at < last ? setTutorialStep(at + 1) : completeTutorial())}
        >
          {at < last ? 'Next' : 'Finish'}
        </Button>
      </div>
    </Modal>
  );
}
