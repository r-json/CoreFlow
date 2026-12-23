import { ArrowUpRight } from 'lucide-react';
import { REPO_URL, repoLink } from '../lib/data';
import { hrefFor, type Route } from '../lib/router';
import { CoreFlowMark } from './BrandMark';

export type Theme = 'system' | 'light' | 'dark';

const FOOTER_ROUTES: { route: Route; label: string }[] = [
  { route: 'overview', label: 'Overview' },
  { route: 'workspace', label: 'Workspace' },
  { route: 'compose', label: 'Compose & sign' },
  { route: 'verify', label: 'Verify' },
  { route: 'inspect', label: 'Inspect & diff' },
  { route: 'vectors', label: 'Test vectors' },
  { route: 'errors', label: 'Error codes' },
  { route: 'evidence', label: 'Testnet evidence' },
  { route: 'account', label: 'Account & PQ' },
];

export function SiteFooter({
  route,
  theme,
  onThemeChange,
  showWorkbenchNav = false,
  darkSurface = false,
}: {
  route: Route;
  theme: Theme;
  onThemeChange: (t: Theme) => void;
  showWorkbenchNav?: boolean;
  darkSurface?: boolean;
}) {
  return (
    <footer
      className={
        darkSurface
          ? 'border-t border-white/10 bg-black text-neutral-400'
          : 'border-t border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)]'
      }
    >
      <div className="mx-auto max-w-[1360px] px-4 py-10 sm:px-6">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="grid gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <CoreFlowMark className={darkSurface ? 'h-6' : 'h-4.5'} onDark={darkSurface} />
              <span
                className={`text-sm font-bold tracking-[-0.02em] ${darkSurface ? 'text-white' : 'text-[var(--text)]'}`}
              >
                CoreFlow
              </span>
              <span
                className={`rounded-full border px-2 py-0.5 font-mono text-[10.5px] font-medium ${
                  darkSurface
                    ? 'border-white/15 bg-white/5 text-neutral-300'
                    : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)]'
                }`}
              >
                Apache-2.0 · Unaudited 0.x Alpha · Stellar Testnet Only
              </span>
            </div>
            <p className="max-w-2xl text-xs leading-relaxed">
              Offline Browser Workbench · Zero network calls · Never asks for a real secret key. Do not use CoreFlow 0.x
              alpha to protect real Mainnet value.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <a
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              className={`inline-flex items-center gap-1 font-mono text-xs font-medium no-underline transition ${
                darkSurface ? 'text-neutral-300 hover:text-white' : 'text-[var(--text)] hover:text-[#0070F3]'
              }`}
            >
              github.com/r-json/CoreFlow
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
            <span className="opacity-30">·</span>
            <a
              href={repoLink('docs/kit/claim-format.md')}
              target="_blank"
              rel="noreferrer"
              className={`text-xs font-medium no-underline transition ${
                darkSurface ? 'text-neutral-300 hover:text-white' : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              Claim Format Spec
            </a>
            <span className="opacity-30">·</span>
            <a
              href={repoLink('docs/kit/security-model.md')}
              target="_blank"
              rel="noreferrer"
              className={`text-xs font-medium no-underline transition ${
                darkSurface ? 'text-neutral-300 hover:text-white' : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              Security Model
            </a>
            <div
              className={`ml-1 inline-flex items-center gap-0.5 rounded-lg border p-0.5 ${
                darkSurface ? 'border-white/15 bg-white/5' : 'border-[var(--border)] bg-[var(--surface-2)]'
              }`}
              role="group"
              aria-label="Colour theme"
            >
              {(['system', 'light', 'dark'] as Theme[]).map((t) => {
                const active = theme === t;
                return (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onThemeChange(t)}
                    className={`rounded-md px-2 py-1 text-[11px] font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-[#0070F3] text-white'
                        : darkSurface
                          ? 'text-neutral-400 hover:text-white'
                          : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    {t[0]!.toUpperCase() + t.slice(1)}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {showWorkbenchNav ? (
          <nav
            id="primary-nav"
            aria-label="Workbench"
            className={`mt-6 flex flex-wrap items-center gap-2 border-t pt-5 text-xs ${
              darkSurface ? 'border-white/10' : 'border-dashed border-[var(--border)]'
            }`}
          >
            <span className="mr-1 font-mono text-[10.5px] uppercase tracking-wider opacity-60">Workbench routes:</span>
            {FOOTER_ROUTES.map((item) => (
              <a
                key={item.route}
                href={hrefFor(item.route)}
                aria-current={route === item.route ? 'page' : undefined}
                className={`rounded-md px-2.5 py-1 font-medium no-underline transition ${
                  route === item.route
                    ? 'bg-[#0070F3]/15 font-semibold text-[#0070F3]'
                    : darkSurface
                      ? 'text-neutral-400 hover:bg-white/5 hover:text-white'
                      : 'text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]'
                }`}
              >
                {item.label}
              </a>
            ))}
          </nav>
        ) : null}
      </div>
    </footer>
  );
}
