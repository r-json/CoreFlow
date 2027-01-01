import { REPO_URL, repoLink } from '../lib/data';
import { hrefFor } from '../lib/router';

export type Theme = 'system' | 'light' | 'dark';

const LINKS = [
  { href: REPO_URL, label: 'GitHub' },
  { href: repoLink('docs/kit/security-model.md'), label: 'Security' },
  { href: repoLink('docs/kit/claim-format.md'), label: 'Claim format' },
];

export function SiteFooter({ theme, onThemeChange }: { theme: Theme; onThemeChange: (t: Theme) => void }) {
  return (
    <footer className="border-t border-[var(--border)] text-sm text-[var(--text-muted)]">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-8 gap-y-4 px-4 py-6 sm:px-6">
        <p className="max-w-md">
          CoreFlow is unaudited and runs on Stellar Testnet only. Do not use it with real money.
        </p>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <a href={hrefFor('research')} className="text-[var(--text-muted)] no-underline hover:text-[var(--text)]">
            Research
          </a>
          <a href={hrefFor('brand')} className="text-[var(--text-muted)] no-underline hover:text-[var(--text)]">
            Brand
          </a>
          {[
            ['Privacy', './privacy.html'],
            ['Terms', './terms.html'],
          ].map(([label, href]) => (
            <a key={label} href={href} className="text-[var(--text-muted)] no-underline hover:text-[var(--text)]">
              {label}
            </a>
          ))}
          {LINKS.map((l) => (
            <a
              key={l.label}
              href={l.href}
              target="_blank"
              rel="noreferrer"
              className="text-[var(--text-muted)] no-underline hover:text-[var(--text)]"
            >
              {l.label}
            </a>
          ))}
          <div className="inline-flex rounded-lg bg-[var(--fill)] p-0.5" role="group" aria-label="Colour theme">
            {(['system', 'light', 'dark'] as Theme[]).map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={theme === t}
                onClick={() => onThemeChange(t)}
                className={`cursor-pointer rounded-md px-2.5 py-1 text-xs ${
                  theme === t ? 'bg-[var(--surface)] font-medium text-[var(--text)] shadow-sm' : ''
                }`}
              >
                {t[0]!.toUpperCase() + t.slice(1)}
              </button>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
