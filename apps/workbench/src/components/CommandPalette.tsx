import { AnimatePresence, motion } from 'framer-motion';
import {
  BadgeCheck,
  Binary,
  BookCheck,
  BookOpen,
  CheckSquare,
  Compass,
  Copy,
  FileWarning,
  Home,
  KeyRound,
  Landmark,
  Layers,
  LayoutDashboard,
  Moon,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Terminal,
  User,
  ChartNoAxesColumn,
  CircleCheck,
  GraduationCap,
  Microscope,
  Code2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../auth';
import { SCAFFOLD_CMD } from '../lib/cli';
import { MODAL_BACKDROP_VARIANTS, MODAL_CARD_VARIANTS, SPRING } from '../lib/motion';
import { navigate } from '../lib/router';
import { useHandoff } from '../state';
import type { Theme } from './SiteFooter';
import { useToast } from './Toast';

interface CommandAction {
  id: string;
  group: 'Navigate' | 'Load Pattern in Compose' | 'Quick Actions';
  label: string;
  hint?: string;
  keywords: string;
  icon: typeof Home;
  run: () => void;
}

const COMMAND_OPEN_EVENT = 'coreflow:open-command-palette';

export function dispatchOpenCommandPalette(): void {
  window.dispatchEvent(new CustomEvent(COMMAND_OPEN_EVENT));
}

export function CommandPalette({ theme, onThemeChange }: { theme: Theme; onThemeChange: (next: Theme) => void }) {
  const { authenticated, permissions, experienceMode, setExperienceMode, openSignInModal, openTutorial } = useAuth();
  const { openInCompose } = useHandoff();
  const { toast } = useToast();

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);

  const closePalette = useCallback(() => {
    setOpen(false);
    setQuery('');
    setActiveIndex(0);
    window.requestAnimationFrame(() => {
      restoreFocusRef.current?.focus();
    });
  }, []);

  const openPalette = useCallback(() => {
    restoreFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setQuery('');
    setActiveIndex(0);
    setOpen(true);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => {
          if (prev) {
            window.requestAnimationFrame(() => restoreFocusRef.current?.focus());
            return false;
          }
          restoreFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          setQuery('');
          setActiveIndex(0);
          return true;
        });
      }
    };
    const onCustomOpen = () => openPalette();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener(COMMAND_OPEN_EVENT, onCustomOpen);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener(COMMAND_OPEN_EVENT, onCustomOpen);
    };
  }, [openPalette]);

  useEffect(() => {
    if (open) {
      window.requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const actions = useMemo<CommandAction[]>(
    () => [
      // Navigate
      {
        id: 'nav-overview',
        group: 'Navigate',
        label: 'Home page',
        hint: '#/',
        keywords: 'home landing overview start',
        icon: Home,
        run: () => navigate('overview'),
      },
      {
        id: 'nav-programs',
        group: 'Navigate',
        label: 'Programs',
        hint: '#/programs',
        keywords: 'scholarship tuition aid stipend people list hold',
        icon: GraduationCap,
        run: () => navigate('programs'),
      },
      {
        id: 'nav-confirm',
        group: 'Navigate',
        label: 'Confirm',
        hint: '#/confirm',
        keywords: 'school clinic proof approve release sign',
        icon: CircleCheck,
        run: () => navigate('confirm'),
      },
      {
        id: 'nav-report',
        group: 'Navigate',
        label: 'Report',
        hint: '#/report',
        keywords: 'paid export csv history proof audit',
        icon: ChartNoAxesColumn,
        run: () => navigate('report'),
      },
      {
        id: 'nav-research',
        group: 'Navigate',
        label: 'Research',
        hint: '#/research',
        keywords: 'compare projects philippines gaps sources',
        icon: Microscope,
        run: () => navigate('research'),
      },
      {
        id: 'nav-developers',
        group: 'Navigate',
        label: 'Developers',
        hint: '#/developers',
        keywords: 'developer sdk cli api code',
        icon: Code2,
        run: () => navigate('developers'),
      },
      {
        id: 'nav-workspace',
        group: 'Navigate',
        label: 'Workspace',
        hint: '#/workspace',
        keywords: 'workspace dashboard checklist drafts stellar address',
        icon: LayoutDashboard,
        run: () => navigate('workspace'),
      },
      {
        id: 'nav-compose',
        group: 'Navigate',
        label: 'Compose & Sign',
        hint: '#/compose',
        keywords: 'compose sign claim create attack replay tamper',
        icon: ShieldCheck,
        run: () => navigate('compose'),
      },
      {
        id: 'nav-verify',
        group: 'Navigate',
        label: 'Verify Claim',
        hint: '#/verify',
        keywords: 'verify check signature preimage contract',
        icon: Layers,
        run: () => navigate('verify'),
      },
      {
        id: 'nav-inspect',
        group: 'Navigate',
        label: 'Inspect & 256-Byte Diff',
        hint: '#/inspect',
        keywords: 'inspect xray diff hex bytes 256',
        icon: Binary,
        run: () => navigate('inspect'),
      },
      {
        id: 'nav-vectors',
        group: 'Navigate',
        label: 'Test Vectors (16 Canonical)',
        hint: '#/vectors',
        keywords: 'vectors canonical conformance parity',
        icon: CheckSquare,
        run: () => navigate('vectors'),
      },
      {
        id: 'nav-errors',
        group: 'Navigate',
        label: 'Error Codes (1101–1109)',
        hint: '#/errors',
        keywords: 'errors 1101 1103 1106 claim expired already used',
        icon: FileWarning,
        run: () => navigate('errors'),
      },
      {
        id: 'nav-evidence',
        group: 'Navigate',
        label: 'Testnet Evidence (Offline)',
        hint: '#/evidence',
        keywords: 'evidence testnet offline proof',
        icon: BookCheck,
        run: () => navigate('evidence'),
      },
      {
        id: 'nav-account',
        group: 'Navigate',
        label: 'Settings',
        hint: '#/account',
        keywords: 'account profile keys export delete post quantum ml-dsa protocol 30',
        icon: User,
        run: () => navigate('account'),
      },
      ...(permissions.includes('overview:read')
        ? [
            {
              id: 'nav-admin',
              group: 'Navigate' as const,
              label: 'Admin',
              hint: '#/admin',
              keywords: 'admin console accounts security log treasury sponsorship',
              icon: ShieldCheck,
              run: () => navigate('admin'),
            },
          ]
        : []),

      // Load Pattern in Compose
      {
        id: 'preset-kyc',
        group: 'Load Pattern in Compose',
        label: 'Compliance Gate',
        hint: 'compliance.kyc.v1',
        keywords: 'kyc compliance sep-12 vault deposit gate',
        icon: BadgeCheck,
        run: () => openInCompose('kyc'),
      },
      {
        id: 'preset-settlement',
        group: 'Load Pattern in Compose',
        label: 'Webhook Settlement',
        hint: 'payments.settlement.v1',
        keywords: 'webhook settlement fiat usdc escrow instapay payment',
        icon: Landmark,
        run: () => openInCompose('settlement'),
      },
      {
        id: 'preset-quote',
        group: 'Load Pattern in Compose',
        label: 'Signed Quote & Limit',
        hint: 'risk.policy.quote.v1',
        keywords: 'quote rate fx spend cap limit monotonic sequence',
        icon: SlidersHorizontal,
        run: () => openInCompose('quote'),
      },

      // Quick Actions
      ...(!authenticated
        ? [
            {
              id: 'act-signin',
              group: 'Quick Actions' as const,
              label: 'Sign in with Google or Varial Wallet',
              hint: 'Auth',
              keywords: 'login signin google varial sep-53 wallet',
              icon: KeyRound,
              run: () => openSignInModal(),
            },
          ]
        : []),
      {
        id: 'act-walkthrough',
        group: 'Quick Actions',
        label: 'Open Interactive Walkthrough',
        hint: '5 steps',
        keywords: 'tutorial walkthrough guide onboarding help',
        icon: BookOpen,
        run: () => openTutorial(0),
      },
      {
        id: 'act-mode',
        group: 'Quick Actions',
        label: experienceMode === 'guided' ? 'Switch Compose to Pro Mode' : 'Switch Compose to Guided Mode',
        hint: experienceMode === 'guided' ? 'Pro' : 'Guided',
        keywords: 'mode guided pro toggle beginner',
        icon: Compass,
        run: () => {
          const next = experienceMode === 'guided' ? 'pro' : 'guided';
          setExperienceMode(next);
          toast({ title: `Switched to ${next === 'pro' ? 'Pro Mode' : 'Guided Mode'}`, tone: 'info' });
        },
      },
      {
        id: 'act-theme',
        group: 'Quick Actions',
        label: theme === 'dark' ? 'Switch Theme to Light' : 'Switch Theme to Dark',
        hint: theme === 'dark' ? 'Light' : 'Dark',
        keywords: 'theme dark light appearance',
        icon: theme === 'dark' ? Sun : Moon,
        run: () => {
          const next: Theme = theme === 'dark' ? 'light' : 'dark';
          onThemeChange(next);
          toast({ title: `Theme set to ${next === 'dark' ? 'Dark' : 'Light'}`, tone: 'info' });
        },
      },
      {
        id: 'act-copy-cli',
        group: 'Quick Actions',
        label: 'Copy CLI Scaffold Command',
        hint: SCAFFOLD_CMD,
        keywords: 'copy cli scaffold npx create command',
        icon: Terminal,
        run: () => {
          void navigator.clipboard?.writeText(SCAFFOLD_CMD).then(
            () => toast({ title: 'CLI command copied (not on npm yet)', description: SCAFFOLD_CMD }),
            () => toast({ title: 'Copy blocked by browser', tone: 'bad' }),
          );
        },
      },
    ],
    [
      authenticated,
      experienceMode,
      onThemeChange,
      openInCompose,
      openSignInModal,
      openTutorial,
      permissions,
      setExperienceMode,
      theme,
      toast,
    ],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    const terms = q.split(/\s+/);
    return actions.filter((a) => {
      const hay = `${a.label} ${a.hint ?? ''} ${a.group} ${a.keywords}`.toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
  }, [actions, query]);

  const boundedIndex = filtered.length === 0 ? 0 : Math.min(activeIndex, filtered.length - 1);

  const grouped = useMemo(() => {
    const order: CommandAction['group'][] = ['Navigate', 'Load Pattern in Compose', 'Quick Actions'];
    const map = new Map<CommandAction['group'], { item: CommandAction; flatIndex: number }[]>();
    filtered.forEach((item, flatIndex) => {
      const list = map.get(item.group) ?? [];
      list.push({ item, flatIndex });
      map.set(item.group, list);
    });
    return order.filter((g) => map.has(g)).map((group) => ({ group, entries: map.get(group)! }));
  }, [filtered]);

  function execute(item: CommandAction) {
    closePalette();
    item.run();
  }

  function onInputKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape') {
      e.preventDefault();
      closePalette();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filtered.length > 0) setActiveIndex((i) => (i + 1) % filtered.length);
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filtered.length > 0) setActiveIndex((i) => (i - 1 + filtered.length) % filtered.length);
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const target = filtered[boundedIndex];
      if (target) execute(target);
    }
  }

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="command-palette-backdrop"
          variants={MODAL_BACKDROP_VARIANTS}
          initial="hidden"
          animate="visible"
          exit="exit"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closePalette();
          }}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 px-4 pt-[12vh] backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Command palette"
        >
          <motion.div
            variants={MODAL_CARD_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="w-full max-w-xl overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] shadow-2xl"
          >
            {/* Search Bar */}
            <div className="flex items-center gap-2.5 border-b border-[var(--border)] px-4 py-3">
              <Search className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={onInputKeyDown}
                placeholder="Jump to page, load Soroban pattern, or run action…"
                aria-label="Search commands"
                className="w-full border-0 bg-transparent text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              <kbd className="wb-kbd shrink-0">Esc</kbd>
            </div>

            {/* Filtered Results */}
            <div className="max-h-[56vh] overflow-y-auto p-2" role="listbox" aria-label="Available commands">
              {grouped.length === 0 ? (
                <div className="px-3 py-8 text-center text-xs text-[var(--text-muted)]">
                  No matching commands for &ldquo;{query}&rdquo;.
                </div>
              ) : (
                grouped.map(({ group, entries }) => (
                  <div key={group} className="mb-2 last:mb-0">
                    <p className="m-0 px-2.5 py-1.5 text-xs font-semibold text-[var(--text-muted)]">{group}</p>
                    <div className="grid gap-0.5">
                      {entries.map(({ item, flatIndex }) => {
                        const Icon = item.icon;
                        const active = flatIndex === boundedIndex;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            role="option"
                            aria-selected={active}
                            onMouseEnter={() => setActiveIndex(flatIndex)}
                            onClick={() => execute(item)}
                            className="relative flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-left text-xs transition-colors cursor-pointer"
                          >
                            {active ? (
                              <motion.span
                                layoutId="cmd-active-row"
                                transition={SPRING.snappy}
                                className="absolute inset-0 rounded-xl bg-[var(--surface-2)] ring-1 ring-[var(--border)]"
                              />
                            ) : null}
                            <span className="relative z-10 flex min-w-0 items-center gap-2.5">
                              <Icon
                                className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-[var(--accent-text)]' : 'text-[var(--text-muted)]'}`}
                                aria-hidden="true"
                              />
                              <span className="truncate font-medium text-[var(--text)]">{item.label}</span>
                            </span>
                            {item.hint ? (
                              <span className="relative z-10 shrink-0 font-mono text-xs text-[var(--text-muted)]">
                                {item.hint}
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Footer Hints */}
            <div className="flex items-center justify-between border-t border-[var(--border)] bg-[var(--surface-2)]/60 px-4 py-2 text-xs text-[var(--text-muted)]">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <kbd className="wb-kbd">↑</kbd>
                  <kbd className="wb-kbd">↓</kbd>
                  <span>Navigate</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <kbd className="wb-kbd">↵</kbd>
                  <span>Select</span>
                </span>
              </div>
              <span className="inline-flex items-center gap-1 font-mono text-xs">
                <Copy className="h-3 w-3 opacity-60" aria-hidden="true" />
                CoreFlow Command
              </span>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
