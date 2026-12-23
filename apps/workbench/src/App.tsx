import { motion, MotionConfig } from 'framer-motion';
import { useEffect, useState, type ReactNode } from 'react';
import { AuthProvider } from './auth';
import { CommandPalette } from './components/CommandPalette';
import { LandingNavbar } from './components/landing/LandingNavbar';
import { OnboardingTour } from './components/OnboardingTour';
import { SignInModal } from './components/SignInModal';
import { SiteFooter, type Theme } from './components/SiteFooter';
import { ToastProvider } from './components/Toast';
import { WorkbenchChrome } from './components/WorkbenchChrome';
import { PAGE_REVEAL } from './lib/motion';
import { useRoute, type Route } from './lib/router';
import { Account } from './pages/Account';
import { Compose } from './pages/Compose';
import { Errors } from './pages/Errors';
import { Evidence } from './pages/Evidence';
import { Inspect } from './pages/Inspect';
import { Overview } from './pages/Overview';
import { Vectors } from './pages/Vectors';
import { Verify } from './pages/Verify';
import { Workspace } from './pages/Workspace';

const PAGES: Record<Route, () => ReactNode> = {
  overview: () => <Overview />,
  workspace: () => <Workspace />,
  compose: () => <Compose />,
  verify: () => <Verify />,
  inspect: () => <Inspect />,
  vectors: () => <Vectors />,
  errors: () => <Errors />,
  evidence: () => <Evidence />,
  account: () => <Account />,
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
    if (theme === 'system') delete root.dataset.theme;
    else root.dataset.theme = theme;
    try {
      if (theme === 'system') localStorage.removeItem('coreflow-workbench-theme');
      else localStorage.setItem('coreflow-workbench-theme', theme);
    } catch {
      // Storage can be unavailable (private windows, blocked site data); the theme still applies.
    }
  }, [theme]);
  return [theme, setTheme];
}

export function App() {
  const route = useRoute();
  const [theme, setTheme] = useTheme();
  const isLanding = route === 'overview';

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [route]);

  return (
    <AuthProvider>
      <MotionConfig reducedMotion="user">
        <ToastProvider>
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

            {isLanding ? <LandingNavbar /> : <WorkbenchChrome route={route} />}

            <main id="main" className="main-focus flex-1" tabIndex={-1}>
              <motion.div
                key={route}
                initial={PAGE_REVEAL.initial}
                animate={PAGE_REVEAL.animate}
                transition={PAGE_REVEAL.transition}
              >
                {PAGES[route]()}
              </motion.div>
            </main>

            <OnboardingTour />
            <SignInModal />
            <CommandPalette theme={theme} onThemeChange={setTheme} />

            <SiteFooter
              route={route}
              theme={theme}
              onThemeChange={setTheme}
              showWorkbenchNav={isLanding}
              darkSurface={isLanding}
            />
          </div>
        </ToastProvider>
      </MotionConfig>
    </AuthProvider>
  );
}
