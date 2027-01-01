import { useSyncExternalStore } from 'react';

export const ROUTES = [
  'overview',
  'programs',
  'confirm',
  'report',
  'research',
  'brand',
  'developers',
  'workspace',
  'compose',
  'verify',
  'inspect',
  'vectors',
  'errors',
  'evidence',
  'account',
  'admin',
] as const;
export type Route = (typeof ROUTES)[number];

const parts = (hash: string) => hash.replace(/^#\/?/, '').split('?')[0]!.split('/');

/** Names this site used before. The sign-in service still returns people to `#/payments`. */
const RENAMED: Record<string, Route> = { payments: 'programs', approvals: 'confirm', activity: 'report' };

/** Hash routing keeps the build a set of static files that work from any folder. */
export function routeFromHash(hash: string): Route {
  const name = parts(hash)[0] ?? '';
  return (ROUTES as readonly string[]).includes(name) ? (name as Route) : (RENAMED[name] ?? 'overview');
}

/** What follows the page name: `#/programs/abc` gives `abc`. */
export const subpathFromHash = (hash: string): string => parts(hash)[1] ?? '';

export function hashQueryParams(hash: string = window.location.hash): URLSearchParams {
  const idx = hash.indexOf('?');
  return new URLSearchParams(idx >= 0 ? hash.slice(idx + 1) : '');
}

export function hrefFor(route: Route, subpath?: string): string {
  if (route === 'overview') return '#/';
  return subpath ? `#/${route}/${subpath}` : `#/${route}`;
}

export function navigate(route: Route, query?: string): void {
  const base = hrefFor(route);
  window.location.hash = query ? `${base}?${query}` : base;
}

const subscribe = (onChange: () => void) => {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
};
const currentHash = () => window.location.hash;

export const useRoute = (): Route => routeFromHash(useSyncExternalStore(subscribe, currentHash));
export const useSubpath = (): string => subpathFromHash(useSyncExternalStore(subscribe, currentHash));
