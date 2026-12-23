import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Binary,
  BookCheck,
  CheckSquare,
  Compass,
  FileWarning,
  GitCompareArrows,
  LayoutDashboard,
  Layers,
  ShieldCheck,
  User,
  UserCheck,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../auth';
import { REAL_WORLD_PRESETS, type PresetId } from '../lib/presets';
import { hrefFor, navigate, type Route } from '../lib/router';
import { useHandoff } from '../state';
import { CoreFlowMark } from './BrandMark';

type ModeKey = 'sign-verify' | 'xray' | 'diff' | 'vectors';

const MODES: { key: ModeKey; label: string; route: Route; focus?: 'xray' | 'diff'; icon: typeof ShieldCheck }[] = [
  { key: 'sign-verify', label: '1. Sign & Verify', route: 'compose', icon: ShieldCheck },
  { key: 'xray', label: '2. 256-Byte X-Ray', route: 'inspect', focus: 'xray', icon: Binary },
  { key: 'diff', label: '3. Byte-by-Byte Diff', route: 'inspect', focus: 'diff', icon: GitCompareArrows },
  { key: 'vectors', label: '4. 16 Canonical Vectors', route: 'vectors', icon: CheckSquare },
];

export function WorkbenchChrome({ route }: { route: Route }) {
  const { composePreset, inspectFocus, setInspectFocus, openInCompose } = useHandoff();
  const { authenticated, user, primaryWallet, openSignInModal, openTutorial } = useAuth();

  const activeMode: ModeKey | null =
    route === 'compose'
      ? 'sign-verify'
      : route === 'inspect'
        ? inspectFocus === 'diff'
          ? 'diff'
          : 'xray'
        : route === 'vectors'
          ? 'vectors'
          : null;

  const activePresetId: PresetId | null = route === 'compose' ? (composePreset?.presetId ?? 'kyc') : null;

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--surface)]/92 backdrop-blur-md">
      {/* Honest Alpha Strip */}
      <div className="bg-black px-4 py-1.5 text-center font-mono text-[11px] font-medium tracking-tight text-neutral-300">
        <span className="text-white">CoreFlow Workbench</span>
        <span className="mx-2 text-neutral-600">·</span>
        <span>0.x Alpha</span>
        <span className="mx-2 text-neutral-600">·</span>
        <span className="text-amber-400">Unaudited</span>
        <span className="mx-2 text-neutral-600">·</span>
        <span>Stellar Testnet Only</span>
        <span className="mx-2 text-neutral-600">·</span>
        <span className="text-violet-300">Protocol 30 Post-Quantum Ready</span>
      </div>

      <div className="mx-auto max-w-[1360px] px-4 py-3 sm:px-6">
        {/* Top Row: Overview link + Brand + Offline badge + Identity & Quick Presets */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <a
              href={hrefFor('overview')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text)] no-underline transition hover:border-[var(--border-strong)] hover:bg-[var(--surface-2)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Overview</span>
            </a>
            <span className="hidden h-4 w-px bg-[var(--border)] sm:inline-block" aria-hidden="true" />
            <div className="flex items-center gap-2">
              <CoreFlowMark className="h-4.5" />
              <span className="text-sm font-bold tracking-[-0.02em] text-[var(--text)]">CoreFlow Workbench</span>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10.5px] font-semibold tracking-tight text-emerald-700">
              <WifiOff className="h-3 w-3" aria-hidden="true" />
              OFFLINE MODE · ZERO NETWORK CALLS
            </span>
          </div>

          {/* Right Controls: Tutorial + User Identity / Sign in with Google + Quick Presets */}
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Quick real-world presets">
            <span className="mr-1 hidden font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)] xl:inline">
              Presets:
            </span>
            {REAL_WORLD_PRESETS.map((preset) => {
              const selected = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => openInCompose(preset.id)}
                  className={`rounded-full border px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                    selected
                      ? 'border-[#0070F3]/50 bg-[#EFF6FF] text-[#0052CC] font-semibold'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text)]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => openTutorial(0)}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-semibold text-[var(--text)] transition hover:border-[#0070F3]/40 hover:text-[#0070F3] cursor-pointer"
            >
              <Compass className="h-3.5 w-3.5 text-[#0070F3]" aria-hidden="true" />
              Tutorial
            </button>

            {authenticated && user ? (
              <button
                type="button"
                onClick={() => navigate('account')}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#0070F3]/35 bg-[#EFF6FF] px-2.5 py-1 text-xs font-semibold text-[#0052CC] transition hover:bg-[#DBEAFE] cursor-pointer"
                title={primaryWallet ? `Stellar: ${primaryWallet.publicKey}` : (user.email ?? user.displayName)}
              >
                <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#0070F3] text-[10px] font-bold text-white">
                  {user.displayName.slice(0, 1).toUpperCase()}
                </span>
                <span>{user.displayName.split(' ')[0]}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={openSignInModal}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0070F3] px-3 py-1 text-xs font-semibold text-white transition hover:bg-[#0058CC] cursor-pointer"
              >
                <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Sign in
              </button>
            )}
          </div>
        </div>

        {/* Bottom Row: Framer Motion Mode Switcher + Workspace / Account & Reference Routes */}
        <nav
          id="primary-nav"
          aria-label="Workbench"
          className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-[var(--border)] pt-3"
        >
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-1">
            {MODES.map((m) => {
              const IconComp = m.icon;
              const isActive = activeMode === m.key;
              return (
                <a
                  key={m.key}
                  href={hrefFor(m.route)}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={(e) => {
                    if (m.focus) {
                      e.preventDefault();
                      setInspectFocus(m.focus);
                      navigate('inspect');
                    }
                  }}
                  className={`relative inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold no-underline transition ${
                    isActive ? 'text-[var(--text)]' : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {isActive ? (
                    <motion.span
                      layoutId="wb-mode-pill"
                      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                      className="absolute inset-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-xs"
                    />
                  ) : null}
                  <IconComp
                    className={`relative z-10 h-3.5 w-3.5 ${isActive ? 'text-[#0070F3]' : ''}`}
                    aria-hidden="true"
                  />
                  <span className="relative z-10">{m.label}</span>
                </a>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1 text-xs">
            <a href={hrefFor('overview')} aria-current={route === 'overview' ? 'page' : undefined} className="sr-only">
              Overview
            </a>
            <a
              href={hrefFor('workspace')}
              aria-current={route === 'workspace' ? 'page' : undefined}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium no-underline transition ${
                route === 'workspace'
                  ? 'bg-[#EFF6FF] font-semibold text-[#0070F3]'
                  : 'text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]'
              }`}
            >
              <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" />
              Workspace
            </a>
            <a
              href={hrefFor('verify')}
              aria-current={route === 'verify' ? 'page' : undefined}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium no-underline transition ${
                route === 'verify'
                  ? 'bg-[#EFF6FF] font-semibold text-[#0070F3]'
                  : 'text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              Verify
            </a>
            <a
              href={hrefFor('errors')}
              aria-current={route === 'errors' ? 'page' : undefined}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium no-underline transition ${
                route === 'errors'
                  ? 'bg-[#EFF6FF] font-semibold text-[#0070F3]'
                  : 'text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]'
              }`}
            >
              <FileWarning className="h-3.5 w-3.5" aria-hidden="true" />
              Error codes
            </a>
            <a
              href={hrefFor('evidence')}
              aria-current={route === 'evidence' ? 'page' : undefined}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium no-underline transition ${
                route === 'evidence'
                  ? 'bg-[#EFF6FF] font-semibold text-[#0070F3]'
                  : 'text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]'
              }`}
            >
              <BookCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Testnet evidence
            </a>
            <a
              href={hrefFor('account')}
              aria-current={route === 'account' ? 'page' : undefined}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium no-underline transition ${
                route === 'account'
                  ? 'bg-[#EFF6FF] font-semibold text-[#0070F3]'
                  : 'text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]'
              }`}
            >
              <User className="h-3.5 w-3.5" aria-hidden="true" />
              Account &amp; PQ
            </a>
          </div>
        </nav>
      </div>
    </header>
  );
}
