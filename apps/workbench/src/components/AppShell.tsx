import {
  ChartNoAxesColumn,
  CircleCheck,
  Code2,
  GraduationCap,
  LayoutList,
  Search,
  Settings,
  ShieldCheck,
  Signpost,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { useAuth } from '../auth';
import { countOf } from '../lib/programs';
import { hrefFor, navigate, type Route } from '../lib/router';
import { usePrograms } from '../programsStore';
import { useHandoff } from '../state';
import { Wordmark } from './BrandMark';
import { dispatchOpenCommandPalette } from './CommandPalette';
import { Button } from './kit';

const PLACES: { route: Route; label: string; icon: LucideIcon }[] = [
  { route: 'developers', label: 'Developers', icon: Code2 },
  { route: 'programs', label: 'Programs', icon: GraduationCap },
  { route: 'confirm', label: 'Confirm', icon: CircleCheck },
  { route: 'report', label: 'Report', icon: ChartNoAxesColumn },
  { route: 'account', label: 'Settings', icon: Settings },
];

const WORKSPACE: (typeof PLACES)[number] = { route: 'workspace', label: 'Workspace', icon: LayoutList };
const ADMIN: (typeof PLACES)[number] = { route: 'admin', label: 'Admin', icon: ShieldCheck };

export const TOOLS: { route: Route; label: string; focus?: 'xray' | 'diff' }[] = [
  { route: 'developers', label: 'Overview' },
  { route: 'compose', label: 'Compose' },
  { route: 'verify', label: 'Verify' },
  { route: 'inspect', label: 'Inspect', focus: 'xray' },
  { route: 'inspect', label: 'Compare', focus: 'diff' },
  { route: 'vectors', label: 'Test vectors' },
  { route: 'errors', label: 'Error codes' },
  { route: 'evidence', label: 'Testnet evidence' },
  { route: 'workspace', label: 'Workspace' },
];

const placesFor = (...routes: Route[]) => PLACES.filter((p) => routes.includes(p.route));

const isTool = (route: Route) => TOOLS.some((t) => t.route === route);
const placeOf = (route: Route): Route => (isTool(route) ? 'developers' : route);

/** The tools in a row, for screens too narrow for the sidebar. */
function DeveloperBar({ route }: { route: Route }) {
  const { inspectFocus, setInspectFocus } = useHandoff();
  const bar = useRef<HTMLElement>(null);
  useEffect(() => {
    const active = bar.current?.querySelector<HTMLElement>('[aria-current]');
    if (bar.current && active) bar.current.scrollLeft = active.offsetLeft - 16;
  }, [route, inspectFocus]);
  return (
    <div className="border-b border-[var(--border)] bg-[var(--surface)] lg:hidden">
      <div className="mx-auto flex max-w-[1240px] items-center gap-3 px-4 sm:px-8">
        <nav
          ref={bar}
          aria-label="Developer tools"
          className="relative -mx-1 flex min-w-0 flex-1 gap-1 overflow-x-auto px-1 py-2"
        >
          {TOOLS.map((t) => {
            const active = route === t.route && (!t.focus || t.focus === inspectFocus);
            return (
              <a
                key={t.label}
                href={hrefFor(t.route)}
                aria-current={active ? 'page' : undefined}
                onClick={() => t.focus && setInspectFocus(t.focus)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-sm no-underline transition-colors ${
                  active
                    ? 'bg-[var(--fill)] font-medium text-[var(--text)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                {t.label}
              </a>
            );
          })}
        </nav>
      </div>
    </div>
  );
}

const sidebarItem = (active: boolean) =>
  `flex min-h-9 items-center gap-3 rounded-lg px-3 text-sm no-underline transition-colors ${
    active
      ? 'bg-[var(--accent-soft)] font-medium text-[var(--accent-text)]'
      : 'text-[var(--text)] hover:bg-[var(--fill)]'
  }`;

const SidebarHeading = ({ children }: { children: ReactNode }) => (
  <p className="mb-1 mt-5 px-3 text-xs text-[var(--text-muted)]">{children}</p>
);

/** Every page in the sidebar on wide screens. Five places in a tab bar on phones, with the tools in a row on top. */
export function AppShell({ route, children }: { route: Route; children: ReactNode }) {
  const { programs } = usePrograms();
  const { authenticated, user, permissions, openSignInModal, openTutorial } = useAuth();
  const { inspectFocus, setInspectFocus } = useHandoff();
  const waiting = programs.reduce((n, p) => n + countOf(p, 'waiting'), 0);
  const place = placeOf(route);

  const link = (p: (typeof PLACES)[number], tab: boolean) => {
    // On phones the admin pages are reached through Settings.
    const active = (tab ? place : route) === p.route || (tab && place === 'admin' && p.route === 'account');
    const badge = p.route === 'confirm' && waiting > 0 ? waiting : null;
    const Icon = p.icon;
    return (
      <a
        key={p.route}
        href={hrefFor(p.route)}
        aria-current={active ? 'page' : undefined}
        className={
          tab
            ? `relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs no-underline ${
                active ? 'text-[var(--accent-text)]' : 'text-[var(--text-muted)]'
              }`
            : sidebarItem(active)
        }
      >
        <Icon className={tab ? 'h-5.5 w-5.5' : 'h-[1.125rem] w-[1.125rem]'} aria-hidden="true" />
        <span className={tab ? '' : 'flex-1'}>{p.label}</span>
        {badge ? (
          <span
            className={
              tab
                ? 'absolute left-1/2 top-1 ml-2 min-w-4.5 rounded-full bg-[#d70015] px-1 text-center text-xs font-medium leading-4.5 text-white'
                : 'text-sm tabular-nums text-[var(--text-muted)]'
            }
          >
            {badge}
            <span className="visually-hidden"> waiting</span>
          </span>
        ) : null}
      </a>
    );
  };

  return (
    <div className="flex min-h-screen flex-1 bg-[var(--bg-subtle)]">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-[var(--border)] bg-[var(--bg-subtle)] p-3 lg:flex">
        <a
          href={hrefFor('overview')}
          className="mb-4 flex items-center gap-2.5 rounded-lg px-2 py-2 text-[var(--text)] no-underline"
        >
          <Wordmark />
        </a>
        <nav aria-label="Main" className="-mx-1 grid min-h-0 flex-1 content-start gap-0.5 overflow-y-auto px-1 pb-4">
          <a
            href={hrefFor('developers')}
            aria-current={route === 'developers' ? 'page' : undefined}
            className={sidebarItem(route === 'developers')}
          >
            <Code2 className="h-[1.125rem] w-[1.125rem]" aria-hidden="true" />
            Developers
          </a>
          {TOOLS.filter((t) => t.route !== 'developers' && t.route !== 'workspace').map((t) => {
            const active = route === t.route && (!t.focus || t.focus === inspectFocus);
            return (
              <a
                key={t.label}
                href={hrefFor(t.route)}
                aria-current={active ? 'page' : undefined}
                onClick={() => t.focus && setInspectFocus(t.focus)}
                className={`${sidebarItem(active)} pl-[2.625rem]`}
              >
                {t.label}
              </a>
            );
          })}
          <SidebarHeading>Example app</SidebarHeading>
          {placesFor('programs', 'confirm', 'report').map((p) => link(p, false))}
          <SidebarHeading>Your account</SidebarHeading>
          {link(WORKSPACE, false)}
          {placesFor('account').map((p) => link(p, false))}
          {permissions.includes('overview:read') ? link(ADMIN, false) : null}
        </nav>
        <div className="grid gap-0.5 border-t border-[var(--border)] pt-3">
          <button type="button" onClick={() => openTutorial(0)} className={`${sidebarItem(false)} cursor-pointer`}>
            <Signpost className="h-[1.125rem] w-[1.125rem]" aria-hidden="true" />
            Tutorial
          </button>
          <button
            type="button"
            onClick={dispatchOpenCommandPalette}
            aria-label="Open command palette"
            className={`${sidebarItem(false)} cursor-pointer`}
          >
            <Search className="h-[1.125rem] w-[1.125rem]" aria-hidden="true" />
            Search
            <kbd className="ml-auto font-sans text-xs">⌘K</kbd>
          </button>
          {authenticated && user ? (
            <button
              type="button"
              onClick={() => navigate('account')}
              className={`${sidebarItem(false)} cursor-pointer text-left`}
            >
              <span
                className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[var(--accent)] text-xs font-medium text-white"
                aria-hidden="true"
              >
                {user.displayName.slice(0, 1).toUpperCase()}
              </span>
              <span className="truncate">{user.displayName}</span>
            </button>
          ) : (
            <Button look="secondary" className="mt-2" onClick={openSignInModal}>
              Sign in
            </Button>
          )}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col pb-[calc(3.5rem+env(safe-area-inset-bottom))] lg:pb-0">
        <header className="flex items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-2 lg:hidden">
          <a href={hrefFor('overview')} className="flex items-center gap-2 text-[var(--text)] no-underline">
            <Wordmark className="h-4.5" />
          </a>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={dispatchOpenCommandPalette}
              aria-label="Search"
              className="inline-flex h-10 w-10 cursor-pointer items-center justify-center text-[var(--accent-text)]"
            >
              <Search className="h-5 w-5" aria-hidden="true" />
            </button>
            {authenticated ? null : (
              <Button look="plain" onClick={openSignInModal}>
                Sign in
              </Button>
            )}
          </div>
        </header>
        {isTool(route) ? <DeveloperBar route={route} /> : null}
        {children}
      </div>

      <nav
        aria-label="Main tabs"
        className="fixed inset-x-0 bottom-0 z-40 flex border-t border-[var(--border)] bg-[var(--surface)]/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
      >
        {PLACES.map((p) => link(p, true))}
      </nav>
    </div>
  );
}
