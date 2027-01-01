import { motion, MotionConfig } from 'framer-motion';
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { AuthProvider } from './auth';
import { AppShell } from './components/AppShell';
import { CommandPalette } from './components/CommandPalette';
import { Button, Title } from './components/kit';
import { SiteNav } from './components/landing/SiteNav';
import { OnboardingTour } from './components/OnboardingTour';
import { SignInModal } from './components/SignInModal';
import { StepUpDialog } from './components/StepUpDialog';
import { SiteFooter, type Theme } from './components/SiteFooter';
import { ToastProvider } from './components/Toast';
import { PAGE_REVEAL } from './lib/motion';
import { useRoute, useSubpath, type Route } from './lib/router';
import { Account } from './pages/Account';
import { Brand } from './pages/Brand';
import { Confirm } from './pages/Confirm';
import { Compose } from './pages/Compose';
import { Developers } from './pages/Developers';
import { Errors } from './pages/Errors';
import { Evidence } from './pages/Evidence';
import { Inspect } from './pages/Inspect';
import { Overview } from './pages/Overview';
import { Programs } from './pages/Programs';
import { Report } from './pages/Report';
import { Research } from './pages/Research';
import { Vectors } from './pages/Vectors';
import { Verify } from './pages/Verify';
import { Workspace } from './pages/Workspace';
import { ProgramsProvider } from './programsStore';

/** Downloaded only when someone opens it, because almost nobody does. */
const Admin = lazy(() => import('./pages/Admin').catch(() => ({ default: AdminNotLoaded })));

/** A release replaces the file, so a tab opened before it asks for one that is gone. */
function AdminNotLoaded() {
  return (
    <div className="mx-auto grid max-w-[920px] gap-6 px-4 py-8 sm:px-8">
      <Title lede="CoreFlow may have been updated since you opened it, or you may be offline.">
        This page did not load
      </Title>
      <div>
        <Button onClick={() => window.location.reload()}>Reload</Button>
      </div>
    </div>
  );
}

const PAGES: Record<Route, () => ReactNode> = {
  overview: () => <Overview />,
  programs: () => <Programs />,
  confirm: () => <Confirm />,
  report: () => <Report />,
  research: () => <Research />,
  brand: () => <Brand />,
  developers: () => <Developers />,
  workspace: () => <Workspace />,
  compose: () => <Compose />,
  verify: () => <Verify />,
  inspect: () => <Inspect />,
  vectors: () => <Vectors />,
  errors: () => <Errors />,
  evidence: () => <Evidence />,
  account: () => <Account />,
  admin: () => (
    <Suspense fallback={<div className="min-h-screen" aria-busy="true" />}>
      <Admin />
    </Suspense>
  ),
};

function readTheme(): Theme {
  try {
    const t = localStorage.getItem('coreflow-workbench-theme');
    return t === 'light' || t === 'dark' ? t : 'system';
  } catch {
    return 'system';
  }
}

function useTheme(): [Theme, (t: Theme) => void] {
  const [theme, setTheme] = useState<Theme>(readTheme);
  useEffect(() => {
    const root = document.documentElement;
    const os = window.matchMedia?.('(prefers-color-scheme: dark)');
    const apply = () => {
      root.dataset.theme = theme === 'system' ? (os?.matches ? 'dark' : 'light') : theme;
    };
    apply();
    os?.addEventListener('change', apply);
    try {
      if (theme === 'system') localStorage.removeItem('coreflow-workbench-theme');
      else localStorage.setItem('coreflow-workbench-theme', theme);
    } catch {
      // Storage can be unavailable (private windows, blocked site data); the theme still applies.
    }
    return () => os?.removeEventListener('change', apply);
  }, [theme]);
  return [theme, setTheme];
}

export function App() {
  const route = useRoute();
  const [theme, setTheme] = useTheme();
  const subpath = useSubpath();
  const isLanding = route === 'overview' || route === 'research' || route === 'brand';

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [route, subpath]);

  const main = (
    <>
      <main id="main" className="main-focus flex-1" tabIndex={-1}>
        <motion.div
          key={`${route}/${subpath}`}
          initial={PAGE_REVEAL.initial}
          animate={PAGE_REVEAL.animate}
          transition={PAGE_REVEAL.transition}
        >
          {PAGES[route]()}
        </motion.div>
      </main>
      <SiteFooter theme={theme} onThemeChange={setTheme} />
    </>
  );

  return (
    <AuthProvider>
      <MotionConfig reducedMotion="user">
        <ToastProvider>
          <ProgramsProvider>
            <div className="flex min-h-screen flex-col bg-[var(--bg)] text-[var(--text)]">
              <a
                className="skip-link"
                href="#main"
                onClick={(e) => {
                  e.preventDefault();
                  document.getElementById('main')?.focus();
                }}
              >
                Skip to content
              </a>

              {isLanding ? (
                <>
                  <SiteNav />
                  {main}
                </>
              ) : (
                <AppShell route={route}>{main}</AppShell>
              )}

              <OnboardingTour />
              <SignInModal />
              <StepUpDialog />
              <CommandPalette theme={theme} onThemeChange={setTheme} />
            </div>
          </ProgramsProvider>
        </ToastProvider>
      </MotionConfig>
    </AuthProvider>
  );
}
