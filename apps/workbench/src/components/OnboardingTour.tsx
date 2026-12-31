import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Landmark,
  Lock,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../auth';
import { DURATION, EASE, MODAL_BACKDROP_VARIANTS, MODAL_CARD_VARIANTS, STEP_SLIDE_VARIANTS } from '../lib/motion';
import { REAL_WORLD_PRESETS, type PresetId } from '../lib/presets';
import { navigate } from '../lib/router';
import { useHandoff } from '../state';
import { CopyButton } from './ui';

const PRESET_ICONS: Record<PresetId, typeof BadgeCheck> = {
  kyc: BadgeCheck,
  settlement: Landmark,
  quote: SlidersHorizontal,
};

export function OnboardingTour() {
  const {
    authenticated,
    user,
    primaryWallet,
    tutorialOpen,
    tutorialStep,
    setTutorialStep,
    closeTutorial,
    completeTutorial,
    setExperienceMode,
    markChecklist,
    openSignInModal,
  } = useAuth();
  const { openInCompose } = useHandoff();
  const [chosenPreset, setChosenPreset] = useState<PresetId>('kyc');
  const prevStepRef = useRef(tutorialStep);
  const direction = tutorialStep >= prevStepRef.current ? 1 : -1;

  useEffect(() => {
    prevStepRef.current = tutorialStep;
  }, [tutorialStep]);

  useEffect(() => {
    if (!tutorialOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeTutorial();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tutorialOpen, closeTutorial]);

  const totalSteps = 5;
  const step = Math.min(Math.max(tutorialStep, 0), totalSteps - 1);

  return (
    <AnimatePresence>
      {tutorialOpen ? (
        <motion.div
          key="onboarding-tour-backdrop"
          variants={MODAL_BACKDROP_VARIANTS}
          initial="hidden"
          animate="visible"
          exit="exit"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeTutorial();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="onboarding-tour-title"
        >
          <motion.div
            variants={MODAL_CARD_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="relative w-full max-w-2xl overflow-hidden rounded-3xl border border-[var(--border-strong)] bg-[var(--surface)] shadow-2xl"
          >
            {/* GPU-composited scaleX progress bar */}
            <div className="h-1.5 w-full overflow-hidden bg-[var(--surface-2)]">
              <motion.div
                className="h-full w-full origin-left bg-[var(--accent)]"
                initial={false}
                animate={{ scaleX: (step + 1) / totalSteps }}
                transition={{ duration: DURATION.slow, ease: EASE.outExpo }}
              />
            </div>

            {/* Header */}
            <div className="flex items-center justify-between border-b border-[var(--border)] px-6 py-4">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)]">
                  <BookOpen className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-[var(--accent-text)]">
                    CoreFlow Walkthrough · Step {step + 1} of {totalSteps}
                  </p>
                  <h2 id="onboarding-tour-title" className="text-base font-bold tracking-tight text-[var(--text)]">
                    {step === 0 && 'Account & Stellar Registration'}
                    {step === 1 && 'Select an Application Pattern'}
                    {step === 2 && 'Sign & Verify in Guided Mode'}
                    {step === 3 && 'Verify Failure Modes: Break It on Purpose'}
                    {step === 4 && 'Data Authority & Protocol 30 Post-Quantum Lab'}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={closeTutorial}
                aria-label="Close walkthrough"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Body — directional horizontal slide per step */}
            <div className="overflow-hidden p-6">
              <AnimatePresence mode="wait" initial={false} custom={direction}>
                <motion.div
                  key={step}
                  custom={direction}
                  variants={STEP_SLIDE_VARIANTS}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  className="grid gap-4"
                >
                  {step === 0 ? (
                    <div className="grid gap-4">
                      <p className="text-sm leading-relaxed text-[var(--text-muted)]">
                        CoreFlow supports two authentication paths:{' '}
                        <strong className="text-[var(--text)]">Google Sign-In</strong> (automatically provisions an
                        encrypted Testnet Stellar account via CAP-33 sponsorship) and{' '}
                        <strong className="text-[var(--text)]">Varial Wallet</strong> (self-custodial SEP-53 message
                        authentication). Both paths record a verifiable registration transaction on Stellar Testnet.
                      </p>

                      {authenticated && primaryWallet ? (
                        <div className="rounded-2xl border border-emerald-500/30 bg-[var(--ok-soft)]/50 p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ok)]">
                              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                              {user?.displayName} (
                              {user?.authProvider === 'varial' ? 'Varial SEP-53' : 'Google Managed'} ·{' '}
                              {primaryWallet.network})
                            </span>
                            <span className="rounded-full bg-[var(--surface)] px-2 py-0.5 font-mono text-xs font-semibold text-[var(--text-muted)]">
                              {primaryWallet.provisioningStatus}
                            </span>
                          </div>
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <code className="break-all rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 font-mono text-xs text-[var(--text)]">
                              {primaryWallet.publicKey}
                            </code>
                            <CopyButton text={primaryWallet.publicKey} label="Copy Stellar address" />
                          </div>
                          {primaryWallet.explorerUrl ? (
                            <a
                              href={primaryWallet.explorerUrl}
                              target="_blank"
                              rel="noreferrer"
                              onClick={() => markChecklist('viewedReceipt')}
                              className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-text)] no-underline hover:underline"
                            >
                              Inspect registration transaction on Stellar Expert
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            </a>
                          ) : null}
                        </div>
                      ) : (
                        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-4">
                          <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                            You are currently in guest sandbox mode. Sign in with Google or connect Varial whenever you
                            want to save drafts and receive an on-chain registration receipt.
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              closeTutorial();
                              openSignInModal();
                            }}
                            className="mt-3 inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)] cursor-pointer"
                          >
                            Sign in with Google or Varial
                          </button>
                        </div>
                      )}
                    </div>
                  ) : null}

                  {step === 1 ? (
                    <div className="grid gap-3">
                      <p className="text-sm leading-relaxed text-[var(--text-muted)]">
                        CoreFlow verifies backend-signed 256-byte authorizations inside Soroban contracts without
                        running an oracle or keeping XLM on your signing server. Select a pattern to inspect in the
                        Workbench:
                      </p>
                      <div className="grid gap-2.5 sm:grid-cols-3">
                        {REAL_WORLD_PRESETS.map((preset) => {
                          const Icon = PRESET_ICONS[preset.id];
                          const active = chosenPreset === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              aria-pressed={active}
                              onClick={() => setChosenPreset(preset.id)}
                              className={`grid gap-2 rounded-2xl border p-3.5 text-left transition cursor-pointer ${
                                active
                                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]/60 shadow-xs'
                                  : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)]'
                              }`}
                            >
                              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--surface-2)] text-[var(--accent-text)]">
                                <Icon className="h-4 w-4" aria-hidden="true" />
                              </span>
                              <span className="text-xs font-bold text-[var(--text)]">{preset.label}</span>
                              <span className="text-xs leading-relaxed text-[var(--text-muted)]">{preset.story}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}

                  {step === 2 ? (
                    <div className="grid gap-4">
                      <p className="text-sm leading-relaxed text-[var(--text-muted)]">
                        Use <strong className="text-[var(--text)]">Guided Mode</strong> in Compose for readable field
                        labels and validity presets (<code className="font-mono">15 min</code>,{' '}
                        <code className="font-mono">1 hour</code>
                        ), or switch to <strong className="text-[var(--text)]">Pro Mode</strong> for byte-level
                        inspection and CLI JSON output.
                      </p>
                      <div className="grid gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-4 text-xs text-[var(--text-muted)]">
                        <div className="flex items-center gap-2 font-semibold text-[var(--text)]">
                          <ShieldCheck className="h-4 w-4 text-[var(--ok)]" aria-hidden="true" />5 Verification Checks
                          Enforced in Exact Contract Order:
                        </div>
                        <ol className="m-0 grid gap-1 pl-5">
                          <li>Issuer key registered in persistent contract registry (`CfaIssuer`)</li>
                          <li>Network passphrase and Soroban contract digest match</li>
                          <li>Current ledger timestamp falls inside signed `issued_at..expires_at`</li>
                          <li>Replay marker unused in persistent storage (`CfaUsed` / `CfaSeq`)</li>
                          <li>RFC 8032 Ed25519 signature verifies over the exact 256-byte preimage</li>
                        </ol>
                      </div>
                      <div>
                        <button
                          type="button"
                          onClick={() => {
                            setExperienceMode('guided');
                            markChecklist('triedGuidedCompose');
                            openInCompose(chosenPreset);
                            setTutorialStep(3);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)] cursor-pointer"
                        >
                          Open Pattern in Compose
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {step === 3 ? (
                    <div className="grid gap-4">
                      <p className="text-sm leading-relaxed text-[var(--text-muted)]">
                        Inside <strong className="text-[var(--text)]">Compose &amp; Sign</strong>, use the{' '}
                        <strong className="text-[var(--text)]">Break It on Purpose</strong> controls to verify how{' '}
                        <code className="font-mono">coreflow-attest</code> rejects malformed or replayed submissions:
                      </p>
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        <div className="rounded-2xl border border-rose-500/25 bg-[var(--bad-soft)]/50 p-3.5">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--bad)]">
                            <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                            Tamper 1 Byte
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                            Flips one bit in the subject hash at byte offset 150, immediately invalidating Ed25519
                            verification and highlighting the exact diff.
                          </p>
                        </div>
                        <div className="rounded-2xl border border-rose-500/25 bg-[var(--bad-soft)]/50 p-3.5">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--bad)]">
                            <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                            Simulate Replay (1106)
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                            Simulates resubmitting an already-consumed claim, returning contract error{' '}
                            <code className="font-mono">1106 · ClaimAlreadyUsed</code> before state changes.
                          </p>
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {step === 4 ? (
                    <div className="grid gap-4">
                      <p className="text-sm leading-relaxed text-[var(--text-muted)]">
                        Account settings give you direct control over stored data, signing keys, and post-quantum
                        testing:
                      </p>
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-3.5">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text)]">
                            <Lock className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
                            Data &amp; Key Authority
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                            Edit profile settings, manage saved drafts, export JSON archives, export managed Stellar
                            keys to Varial, revoke sessions, or delete your account permanently.
                          </p>
                        </div>
                        <div className="rounded-2xl border border-violet-500/30 bg-violet-500/5 p-3.5">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text)]">
                            <Sparkles className="h-4 w-4 text-[var(--purple)]" aria-hidden="true" />
                            Protocol 30 Post-Quantum Lab
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                            Test client-side <strong>FIPS 204 ML-DSA-65</strong> key generation and context-bound
                            verification under <strong>Account → Post-Quantum</strong> per Stellar CAP-87.
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            completeTutorial();
                            openInCompose(chosenPreset);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)] cursor-pointer"
                        >
                          Open Compose
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            completeTutorial();
                            navigate('account');
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-2 text-xs font-semibold text-[var(--text)] transition hover:bg-[var(--surface-2)] cursor-pointer"
                        >
                          Open Account &amp; Post-Quantum Lab
                        </button>
                      </div>
                    </div>
                  ) : null}
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between border-t border-[var(--border)] bg-[var(--surface-2)]/60 px-6 py-3.5">
              <button
                type="button"
                onClick={closeTutorial}
                className="text-xs font-medium text-[var(--text-muted)] transition hover:text-[var(--text)] cursor-pointer"
              >
                Dismiss
              </button>

              <div className="flex items-center gap-2">
                {step > 0 ? (
                  <button
                    type="button"
                    onClick={() => setTutorialStep(step - 1)}
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] transition hover:bg-[var(--surface-2)] cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    Back
                  </button>
                ) : null}
                {step < totalSteps - 1 ? (
                  <button
                    type="button"
                    onClick={() => setTutorialStep(step + 1)}
                    className="inline-flex items-center gap-1 rounded-full bg-[var(--fill)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text)] transition hover:bg-[var(--fill-hover)] cursor-pointer"
                  >
                    Next
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={completeTutorial}
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700 cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Finish Walkthrough
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
