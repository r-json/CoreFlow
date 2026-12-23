import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, BookOpen, ExternalLink, Menu, Search, X } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../../auth';
import { REPO_URL, repoLink } from '../../lib/data';
import { POPOVER_VARIANTS } from '../../lib/motion';
import { hrefFor, navigate } from '../../lib/router';
import { CoreFlowMark } from '../BrandMark';
import { dispatchOpenCommandPalette } from '../CommandPalette';

const NAV_LINKS: { label: string; href: string; external?: boolean }[] = [
  { label: 'How It Works', href: '#how-it-works' },
  { label: 'Use Cases', href: '#use-cases' },
  { label: 'Developer Experience', href: '#dx' },
  { label: 'Security', href: '#security' },
  { label: 'GitHub', href: REPO_URL, external: true },
];

export function LandingNavbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { authenticated, user, openSignInModal, openTutorial } = useAuth();

  function jumpToSection(e: React.MouseEvent<HTMLAnchorElement>, href: string) {
    if (!href.startsWith('#')) return;
    e.preventDefault();
    setMobileOpen(false);
    const id = href.slice(1);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <>
      {/* Slim Announcement Ribbon */}
      <div className="flex min-h-9 w-full flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-black px-4 py-2 text-center text-xs text-neutral-300">
        <span className="font-medium text-neutral-200">
          CoreFlow <span className="mx-1 text-neutral-600">·</span> Apache-2.0{' '}
          <span className="mx-1 text-neutral-600">·</span> Stellar Testnet{' '}
          <span className="text-amber-400">(Unaudited Alpha)</span> <span className="mx-1 text-neutral-600">·</span>{' '}
          <span className="text-violet-300">Protocol 30 ML-DSA Ready</span>
        </span>
        <span className="hidden text-neutral-700 sm:inline" aria-hidden="true">
          |
        </span>
        <a
          href={hrefFor('compose')}
          className="inline-flex items-center gap-1 font-semibold text-white no-underline transition hover:text-[#0070F3]"
        >
          Open Offline Workbench
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </div>

      {/* Floating Centered Navbar */}
      <div className="sticky top-4 z-50 mx-auto mt-4 w-full max-w-[1140px] px-4">
        <header className="flex h-14 items-center justify-between gap-2 rounded-2xl border border-neutral-200/80 bg-[var(--surface)]/88 px-3 shadow-[0_2px_12px_rgba(0,0,0,0.06)] backdrop-blur-md sm:gap-3 sm:px-3.5">
          {/* Left: Brand */}
          <a
            href={hrefFor('overview')}
            className="flex shrink-0 items-center gap-2 text-[var(--text)] no-underline sm:gap-2.5"
          >
            <CoreFlowMark className="h-5" />
            <span className="whitespace-nowrap text-sm font-bold tracking-[-0.025em]">CoreFlow</span>
            <span className="hidden items-center gap-1 whitespace-nowrap rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-muted)] lg:inline-flex">
              <span>v0.2</span>
              <span className="text-[#0070F3]">alpha</span>
            </span>
          </a>

          {/* Center: Section & GitHub Links */}
          <nav aria-label="Primary" className="hidden items-center gap-0.5 md:flex lg:gap-1">
            {NAV_LINKS.map((item) =>
              item.external ? (
                <a
                  key={item.label}
                  href={item.href}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1.5 text-[13px] font-medium text-[var(--text-muted)] no-underline transition hover:bg-[var(--surface-2)] hover:text-[var(--text)] lg:px-2.5"
                >
                  {item.label}
                  <ExternalLink className="h-3 w-3 opacity-60" aria-hidden="true" />
                </a>
              ) : (
                <a
                  key={item.label}
                  href={item.href}
                  onClick={(e) => jumpToSection(e, item.href)}
                  className="shrink-0 whitespace-nowrap rounded-lg px-2 py-1.5 text-[13px] font-medium text-[var(--text-muted)] no-underline transition hover:bg-[var(--surface-2)] hover:text-[var(--text)] lg:px-2.5"
                >
                  {item.label}
                </a>
              ),
            )}
          </nav>

          {/* Right: Command Palette + Guide + Sign in (Google / Varial) + Workbench */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={dispatchOpenCommandPalette}
              aria-label="Open command palette"
              className="hidden items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/70 px-2 py-1 text-xs font-medium text-[var(--text-muted)] transition hover:border-[var(--border-strong)] hover:text-[var(--text)] xl:inline-flex cursor-pointer"
            >
              <Search className="h-3 w-3" aria-hidden="true" />
              <kbd className="font-mono text-[10.5px]">⌘K</kbd>
            </button>

            <button
              type="button"
              onClick={() => openTutorial(0)}
              className="hidden items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-[var(--text-muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)] lg:inline-flex cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5 text-[#0070F3]" aria-hidden="true" />
              Guide
            </button>

            {authenticated && user ? (
              <button
                type="button"
                onClick={() => navigate('workspace')}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#0070F3] px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#0058CC] cursor-pointer sm:px-3.5"
              >
                <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-white/20 text-[10px] font-bold">
                  {user.displayName.slice(0, 1).toUpperCase()}
                </span>
                Workspace
              </button>
            ) : (
              <button
                type="button"
                onClick={openSignInModal}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#0070F3] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#0058CC] cursor-pointer"
              >
                Sign in
              </button>
            )}

            <a
              href={hrefFor('compose')}
              className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#0A0A0A] px-3 py-1.5 text-xs font-semibold text-white no-underline shadow-xs transition hover:bg-[#27272A] sm:inline-flex sm:px-3.5"
            >
              Open Workbench
              <ArrowRight className="h-3.5 w-3.5 text-[#0070F3]" aria-hidden="true" />
            </a>

            <button
              type="button"
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen((o) => !o)}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text)] md:hidden cursor-pointer"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Mobile Drawer */}
        <AnimatePresence>
          {mobileOpen ? (
            <motion.div
              key="mobile-nav-drawer"
              variants={POPOVER_VARIANTS}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="mt-2 grid gap-1 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-lg md:hidden"
            >
              {NAV_LINKS.map((item) =>
                item.external ? (
                  <a
                    key={item.label}
                    href={item.href}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-[var(--text)] no-underline hover:bg-[var(--surface-2)]"
                  >
                    {item.label}
                    <ExternalLink className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
                  </a>
                ) : (
                  <a
                    key={item.label}
                    href={item.href}
                    onClick={(e) => jumpToSection(e, item.href)}
                    className="rounded-lg px-3 py-2 text-sm font-medium text-[var(--text)] no-underline hover:bg-[var(--surface-2)]"
                  >
                    {item.label}
                  </a>
                ),
              )}
              <a
                href={hrefFor('compose')}
                className="rounded-lg px-3 py-2 text-sm font-semibold text-[#0070F3] no-underline hover:bg-[var(--surface-2)]"
              >
                Open Workbench
              </a>
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  openTutorial(0);
                }}
                className="rounded-lg px-3 py-2 text-left text-sm font-medium text-[var(--text)] hover:bg-[var(--surface-2)] cursor-pointer"
              >
                Interactive Walkthrough
              </button>
              <a
                href={repoLink('docs/kit/claim-format.md')}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg px-3 py-2 text-sm font-medium text-[var(--text-muted)] no-underline hover:bg-[var(--surface-2)]"
              >
                Docs (Claim Format Spec)
              </a>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </>
  );
}
