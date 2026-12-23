import { motion } from 'framer-motion';
import { ArrowRight, CheckCircle2, KeyRound, ShieldCheck, UserCheck } from 'lucide-react';
import { useAuth } from '../../auth';
import { DURATION, EASE, VIEWPORT_ONCE } from '../../lib/motion';
import { navigate } from '../../lib/router';

const STEPS = [
  {
    num: '01',
    icon: UserCheck,
    title: 'Google or Varial authentication',
    body: 'Sign in with Google to auto-provision a managed Testnet Stellar account, or connect your existing Varial wallet using SEP-53 message signing.',
  },
  {
    num: '02',
    icon: CheckCircle2,
    title: 'On-chain registration receipt',
    body: 'Every new account creation records a verifiable transaction on Stellar Testnet with a salted SHA-256 memo commitment and Horizon receipt.',
  },
  {
    num: '03',
    icon: KeyRound,
    title: 'Full custody and data control',
    body: 'Save and edit claim drafts, export account data as JSON, move managed keys into Varial, or permanently delete your account and shred keys.',
  },
];

export function OnboardingStrip() {
  const { authenticated, openSignInModal, openTutorial } = useAuth();

  return (
    <section
      id="onboarding"
      aria-labelledby="onboarding-heading"
      className="border-b border-dashed border-[var(--border)] bg-[var(--bg-subtle)] py-16 md:py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.12em] text-[#0070F3]">
            Workspace &amp; Account Architecture
          </p>
          <h2
            id="onboarding-heading"
            className="mt-2 text-2xl font-bold tracking-[-0.03em] text-[var(--text)] sm:text-3xl"
          >
            Start with Google or bring your Varial wallet.
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-muted)] sm:text-[15px]">
            Both sign-in paths create a verifiable Stellar registration transaction without placing personal email data
            on the public ledger.
          </p>
        </div>

        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {STEPS.map(({ num, icon: Icon, title, body }, idx) => (
            <motion.div
              key={num}
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={VIEWPORT_ONCE}
              transition={{ duration: DURATION.slow, delay: idx * 0.05, ease: EASE.outExpo }}
              className="grid gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#0070F3]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="font-mono text-xs font-bold text-[var(--text-muted)]">{num}</span>
              </div>
              <h3 className="text-base font-bold tracking-tight text-[var(--text)]">{title}</h3>
              <p className="text-xs leading-relaxed text-[var(--text-muted)] sm:text-[13px]">{body}</p>
            </motion.div>
          ))}
        </div>

        {/* Security & Protocol 30 Post-Quantum Note */}
        <div className="mt-6 grid gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 md:grid-cols-2">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600">
              <KeyRound className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-[var(--text)]">User Safety &amp; Data Sovereignty</h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                Varial sign-in uses single-use SEP-53 message verification (no balance-moving transaction prompts).
                Google-provisioned seeds use AES-256-GCM envelope encryption and can be exported or shredded on demand.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-500/10 text-[#A800D0]">
              <ShieldCheck className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-[var(--text)]">
                Stellar Protocol 30 Post-Quantum Readiness (CAP-87)
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                Aligned with the official{' '}
                <a
                  href="https://github.com/stellar/stellar-dev-skill/tree/main/skills/stellar-post-quantum"
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-[#0070F3] underline"
                >
                  stellar-post-quantum
                </a>{' '}
                specification: multi-scheme wallet schema and client-side <strong>FIPS 204 ML-DSA-65</strong>{' '}
                verification lab preparing accounts for Stage 1 smart accounts and Stage 2 classic upgrades.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          {authenticated ? (
            <button
              type="button"
              onClick={() => navigate('workspace')}
              className="inline-flex items-center gap-2 rounded-full bg-[#0070F3] px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#0058CC] cursor-pointer sm:text-sm"
            >
              Open Workspace
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={openSignInModal}
              className="inline-flex items-center gap-2 rounded-full bg-[#0070F3] px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#0058CC] cursor-pointer sm:text-sm"
            >
              Sign in with Google or Varial
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={() => openTutorial(0)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-2.5 text-xs font-semibold text-[var(--text)] transition hover:bg-[var(--surface-2)] cursor-pointer sm:text-sm"
          >
            Open Interactive Walkthrough
          </button>
        </div>
      </div>
    </section>
  );
}
