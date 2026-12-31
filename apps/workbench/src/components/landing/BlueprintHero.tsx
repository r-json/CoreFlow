import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  BadgeCheck,
  BookOpen,
  Check,
  Copy,
  KeyRound,
  Landmark,
  SlidersHorizontal,
  Terminal,
  UserCheck,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../auth';
import { SCAFFOLD_CMD } from '../../lib/cli';
import { DURATION, EASE, SPRING } from '../../lib/motion';
import { REAL_WORLD_PRESETS, type PresetId } from '../../lib/presets';
import { navigate } from '../../lib/router';
import { useHandoff } from '../../state';
import { SparkleStar } from '../BrandMark';
import { CliNpmNote } from '../CliNpmNote';
import { useToast } from '../Toast';

const PRESET_ICONS: Record<PresetId, typeof BadgeCheck> = {
  kyc: BadgeCheck,
  settlement: Landmark,
  quote: SlidersHorizontal,
};

export function BlueprintHero() {
  const { openInCompose } = useHandoff();
  const { authenticated, authError, signInWithGoogle, openSignInModal, openTutorial } = useAuth();
  const { toast } = useToast();
  const [selectedId, setSelectedId] = useState<PresetId>('kyc');
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const activePreset = REAL_WORLD_PRESETS.find((p) => p.id === selectedId) ?? REAL_WORLD_PRESETS[0]!;
  const ActiveIcon = PRESET_ICONS[activePreset.id];

  async function copyScaffold() {
    try {
      await navigator.clipboard.writeText(SCAFFOLD_CMD);
      setCopied(true);
      toast({ title: 'CLI command copied (not on npm yet)', description: SCAFFOLD_CMD });
      window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in some headless browsers; ignore cleanly.
    }
  }

  return (
    <section className="relative overflow-hidden border-b border-dashed border-[var(--border)] pb-14 pt-7 md:pb-16 md:pt-10">
      {/* Blueprint Grid Canvas */}
      <div className="blueprint-grid pointer-events-none absolute inset-0 opacity-95" aria-hidden="true" />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: 'radial-gradient(ellipse 84% 74% at 50% 42%, transparent 0%, var(--bg) 96%)',
        }}
        aria-hidden="true"
      />

      {/* Lower-Edge Dot-Matrix Flanks */}
      <div
        className="blueprint-dot-flank pointer-events-none absolute bottom-0 left-0 hidden h-32 w-64 opacity-60 lg:block"
        style={{ maskImage: 'linear-gradient(to top right, black, transparent 78%)' }}
        aria-hidden="true"
      />
      <div
        className="blueprint-dot-flank pointer-events-none absolute bottom-0 right-0 hidden h-32 w-64 opacity-60 lg:block"
        style={{ maskImage: 'linear-gradient(to top left, black, transparent 78%)' }}
        aria-hidden="true"
      />

      {/* Monospace Corner Blueprint Tags */}
      <div
        className="pointer-events-none mx-auto hidden max-w-6xl items-center justify-between px-6 font-mono text-[10.5px] font-medium tracking-[0.14em] text-[var(--text-muted)]/75 lg:flex"
        aria-hidden="true"
      >
        <span>[ 256 BYTES ]</span>
        <span>[ ED25519 ]</span>
      </div>

      <div className="pointer-events-none absolute left-[11%] top-32 hidden lg:block" aria-hidden="true">
        <SparkleStar className="h-4 w-4" />
      </div>
      <div className="pointer-events-none absolute right-[11%] top-32 hidden lg:block" aria-hidden="true">
        <SparkleStar className="h-4 w-4" />
      </div>

      <div className="relative z-10 mx-auto max-w-4xl px-4 text-center sm:px-6">
        {/* Top Pill */}
        <a
          href="#how-it-works"
          onClick={(e) => {
            e.preventDefault();
            document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' });
          }}
          className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)]/95 px-3.5 py-1 text-xs font-medium text-[var(--text-muted)] no-underline shadow-xs transition hover:border-[var(--border-strong)] hover:text-[var(--text)]"
        >
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#0070F3]" aria-hidden="true" />
          <span>Soroban attestation primitive · Rust + TypeScript byte-identical</span>
          <ArrowRight className="h-3 w-3 shrink-0 text-[#0070F3]" aria-hidden="true" />
        </a>

        {/* Centered Headline */}
        <h1 className="mx-auto mt-4 max-w-3xl text-4xl font-bold tracking-[-0.04em] leading-[1.05] text-[var(--text)] sm:text-5xl md:text-6xl">
          Let your Soroban contract trust{' '}
          <span className="whitespace-nowrap bg-gradient-to-r from-[#0070F3] via-[#5B3DF5] to-[#B000C0] bg-clip-text text-transparent">
            off-chain
          </span>{' '}
          facts.
        </h1>

        {/* Direct Technical Subtitle */}
        <p className="mx-auto mt-3.5 max-w-2xl text-[15px] leading-relaxed text-[var(--text-muted)] md:text-[16.5px]">
          Your API signs a 256-byte authorization — a KYC check, a settled bank webhook, or a short-lived rate quote —
          with Ed25519. Your Soroban contract verifies issuer, contract binding, expiry, and replay state in one call.
        </p>

        {/* Positioning Sub-line */}
        <p className="mx-auto mt-2 max-w-2xl font-mono text-xs text-[var(--text-muted)]">
          No oracle network to maintain · Zero XLM required on the signing server.
        </p>

        {/* Clean Dual Account Entry (Google + Varial Wallet) */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          {authenticated ? (
            <button
              type="button"
              onClick={() => navigate('workspace')}
              className="inline-flex items-center gap-2 rounded-full bg-[#0070F3] px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#0058CC] cursor-pointer sm:text-sm"
            >
              Open Workspace
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => signInWithGoogle('/#/workspace')}
                className="inline-flex items-center gap-2 rounded-full bg-[#0070F3] px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#0058CC] cursor-pointer sm:text-sm"
              >
                <UserCheck className="h-4 w-4" aria-hidden="true" />
                Continue with Google
              </button>
              <button
                type="button"
                onClick={openSignInModal}
                className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-2.5 text-xs font-semibold text-[var(--text)] shadow-xs transition hover:bg-[var(--surface-2)] cursor-pointer sm:text-sm"
              >
                <KeyRound className="h-4 w-4 text-[#0070F3]" aria-hidden="true" />
                Connect Varial Wallet
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => openTutorial(0)}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium text-[var(--text-muted)] transition hover:text-[var(--text)] cursor-pointer"
          >
            <BookOpen className="h-3.5 w-3.5 text-[#0070F3]" aria-hidden="true" />
            Walkthrough
          </button>
        </div>

        {authError ? (
          <p
            role="alert"
            className="mx-auto mt-3 max-w-md rounded-xl border border-rose-500/30 bg-[var(--bad-soft)] px-3 py-2 text-xs font-medium text-[var(--bad)]"
          >
            {authError}
          </p>
        ) : null}

        {/* Copyable Scaffold Pill */}
        <div className="mt-4 flex justify-center">
          <div className="inline-flex max-w-full flex-wrap items-center justify-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] p-1.5 pl-4 shadow-sm">
            <span className="inline-flex items-center gap-2 font-mono text-xs font-medium text-[var(--text)] sm:text-[13px]">
              <Terminal className="h-3.5 w-3.5 shrink-0 text-[#0070F3]" aria-hidden="true" />
              <code>{SCAFFOLD_CMD}</code>
            </span>
            <button
              type="button"
              onClick={copyScaffold}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0A0A0A] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#27272A] active:scale-[0.985] cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              <span className="inline-grid place-items-center" aria-live="polite">
                <span className="invisible col-start-1 row-start-1 select-none" aria-hidden="true">
                  Copy command
                </span>
                <span className="col-start-1 row-start-1">{copied ? 'Copied' : 'Copy command'}</span>
              </span>
            </button>
          </div>
        </div>
        <CliNpmNote className="mx-auto mt-2 max-w-md text-[var(--text-muted)]" />

        {/* Interactive Claim Preview Card (fixed min-h prevents CLS across presets) */}
        <div className="mx-auto mt-6 max-w-2xl rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 text-left shadow-[0_12px_40px_-12px_rgba(0,0,0,0.12)]">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-3.5">
            <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text)]">
                <ActiveIcon className="h-3.5 w-3.5 text-[#0070F3]" aria-hidden="true" />
                LIVE CLAIM PREVIEW
              </span>
              <span className="rounded bg-emerald-500/12 px-2 py-0.5 font-semibold text-emerald-700">
                256 B · Ed25519 · {activePreset.replayMode}
              </span>
            </div>

            <div className="min-h-[108px]">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activePreset.id}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: DURATION.fast, ease: EASE.outExpo }}
                  className="mt-2.5 grid gap-1.5"
                >
                  <p className="text-sm font-semibold tracking-[-0.015em] text-[var(--text)] sm:text-[15px]">
                    {activePreset.heroTitle}
                  </p>
                  <p className="text-xs leading-relaxed text-[var(--text-muted)]">{activePreset.story}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-[var(--text-muted)]">
                    <span className="rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5">
                      type: {activePreset.claimTypeName}
                    </span>
                    <span className="rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5">
                      subject: {activePreset.subject}
                    </span>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          <div className="mt-3 flex flex-col justify-between gap-2.5 sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Choose a contract pattern">
              {REAL_WORLD_PRESETS.map((preset) => {
                const isSelected = preset.id === activePreset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedId(preset.id)}
                    className={`relative rounded-full border px-3 py-1.5 text-xs transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[#0070F3]/45 font-semibold text-[#0052CC]'
                        : 'border-[var(--border)] bg-[var(--surface)] font-medium text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text)]'
                    }`}
                  >
                    {isSelected ? (
                      <motion.span
                        layoutId="hero-preset-pill"
                        transition={SPRING.snappy}
                        className="absolute inset-0 rounded-full bg-[#EFF6FF] dark:bg-[#0070F3]/18"
                      />
                    ) : null}
                    <span className="relative z-10">{preset.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => openInCompose(activePreset.id)}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#0070F3] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#0058CC] active:scale-[0.985] cursor-pointer"
            >
              Inspect &amp; Verify
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Corner Blueprint Tags */}
      <div
        className="pointer-events-none mx-auto mt-10 hidden max-w-6xl items-center justify-between px-6 font-mono text-[10.5px] font-medium tracking-[0.14em] text-[var(--text-muted)]/70 lg:flex"
        aria-hidden="true"
      >
        <span>[ 1106 REPLAY ]</span>
        <span>[ NO-ORACLE ]</span>
      </div>
    </section>
  );
}
