import { hrefFor } from '../../lib/router';
import { useAuth } from '../../auth';
import { CoreFlowMark } from '../BrandMark';
import { Button, LinkButton } from '../kit';

export function SiteNav() {
  const { authenticated, openSignInModal } = useAuth();
  const jump = (id: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    document.getElementById(id)?.scrollIntoView({ block: 'start' });
  };
  const link = 'text-sm text-[var(--text)] no-underline hover:text-[var(--accent-text)]';
  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--bg)]/85 backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-7 px-4 sm:px-6">
        <a href={hrefFor('overview')} className="flex items-center gap-2.5 text-[var(--text)] no-underline">
          <CoreFlowMark className="h-4.5" />
          <span className="font-semibold tracking-[-0.015em]">CoreFlow</span>
        </a>
        <nav aria-label="Site" className="hidden gap-7 sm:flex">
          <a href="#how" onClick={jump('how')} className={link}>
            How it works
          </a>
          <a href="#status" onClick={jump('status')} className={link}>
            Status
          </a>
          <a href={hrefFor('developers')} className={link}>
            Developers
          </a>
        </nav>
        <div className="ml-auto flex items-center gap-4">
          {authenticated ? null : (
            <Button look="plain" onClick={openSignInModal}>
              Sign in
            </Button>
          )}
          <LinkButton href={hrefFor('payments')} className="!min-h-9">
            Open CoreFlow
          </LinkButton>
        </div>
      </div>
    </header>
  );
}
