import { useEffect, useState } from 'react';
import { useAuth } from '../../auth';
import { hrefFor, useRoute } from '../../lib/router';
import { Wordmark } from '../BrandMark';
import { Button, LinkButton } from '../kit';

/** Slim ribbon plus a floating pill. The name folds into the mark once the page scrolls. */
export function SiteNav() {
  const { authenticated, openSignInModal } = useAuth();
  const route = useRoute();
  const [folded, setFolded] = useState(false);

  useEffect(() => {
    const onScroll = () => setFolded(window.scrollY > 140);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const links = [
    { href: hrefFor('developers'), label: 'Developers', here: false },
    { href: hrefFor('programs'), label: 'Example app', here: false },
    { href: hrefFor('research'), label: 'Research', here: route === 'research' },
  ];
  return (
    <>
      <p className="bg-black px-4 py-2 text-center text-sm text-white">For Stellar’s test network. Not audited yet.</p>
      <header className="pointer-events-none sticky top-0 z-40 px-3 pt-3">
        <div className="pointer-events-auto mx-auto flex h-14 w-full max-w-3xl items-center gap-5 rounded-full border border-[var(--border)] bg-[var(--bg)]/80 pl-5 pr-2 shadow-[0_8px_30px_-12px_rgb(0_0_0/0.18)] backdrop-blur-xl">
          <a href={hrefFor('overview')} className="inline-flex min-h-10 items-center text-[var(--text)] no-underline">
            <Wordmark folded={folded} />
          </a>
          <nav aria-label="Site" className="hidden gap-6 sm:flex">
            {links.map((l) => (
              <a
                key={l.label}
                href={l.href}
                aria-current={l.here ? 'page' : undefined}
                className="text-sm text-[var(--text-muted)] no-underline hover:text-[var(--text)] aria-[current]:text-[var(--text)]"
              >
                {l.label}
              </a>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            {authenticated ? null : (
              <Button look="plain" onClick={openSignInModal}>
                Sign in
              </Button>
            )}
            <LinkButton href={hrefFor('developers')}>Start building</LinkButton>
          </div>
        </div>
      </header>
    </>
  );
}
