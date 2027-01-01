import { useAuth } from '../auth';
import { AdminAccounts } from '../components/admin/AdminAccounts';
import { AdminLog } from '../components/admin/AdminLog';
import { AdminOverview } from '../components/admin/AdminOverview';
import { LoadingRows, Tag } from '../components/admin/parts';
import { Button, LinkButton, Title } from '../components/kit';
import { hrefFor, useSubpath } from '../lib/router';

const PAGES = [
  { path: '', label: 'Overview', lede: 'How CoreFlow is doing right now.', page: AdminOverview },
  { path: 'accounts', label: 'Accounts', lede: 'Emails are hidden until an admin asks for one.', page: AdminAccounts },
  {
    path: 'audit',
    label: 'Security log',
    lede: 'Sensitive actions, newest first. Records cannot be edited.',
    page: AdminLog,
  },
];

/** For people who run or check CoreFlow. Hiding it is a courtesy; the server decides on every request. */
export default function Admin() {
  const { authenticated, loading, permissions, capabilities, openSignInModal } = useAuth();
  const subpath = useSubpath();
  const current = PAGES.find((p) => p.path === subpath) ?? PAGES[0]!;
  const frame = 'mx-auto grid max-w-[920px] gap-6 px-4 py-8 sm:px-8';

  if (!permissions.includes('overview:read')) {
    return (
      <div className={frame}>
        {loading ? (
          <LoadingRows label="Checking your account" rows={4} />
        ) : authenticated ? (
          <>
            <Title lede="These pages are for the people who run CoreFlow. Your own account is not affected.">
              You don’t have access
            </Title>
            <div>
              <LinkButton look="secondary" href={hrefFor('account')}>
                Go to Settings
              </LinkButton>
            </div>
          </>
        ) : (
          <>
            <Title lede="These pages are for the people who run CoreFlow.">Sign in to continue</Title>
            <div>
              <Button onClick={openSignInModal}>Sign in</Button>
            </div>
          </>
        )}
      </div>
    );
  }

  const Page = current.page;
  return (
    <div className={frame}>
      <nav aria-label="Admin pages" className="-mx-1 flex gap-1 overflow-x-auto px-1">
        {PAGES.map((p) => (
          <a
            key={p.path}
            href={hrefFor('admin', p.path)}
            aria-current={p === current ? 'page' : undefined}
            className={`inline-flex min-h-10 shrink-0 items-center rounded-full px-3.5 text-sm no-underline transition-colors ${
              p === current
                ? 'bg-[var(--fill)] font-medium text-[var(--text)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            {p.label}
          </a>
        ))}
      </nav>
      <Title
        lede={current.lede}
        actions={
          <>
            {permissions.includes('users:set_role') ? null : <Tag>Read-only</Tag>}
            <Tag tone={capabilities.network === 'mainnet' ? 'bad' : 'neutral'}>
              {capabilities.network === 'mainnet' ? 'Mainnet' : 'Testnet, unaudited'}
            </Tag>
          </>
        }
      >
        {current.label}
      </Title>
      <Page />
    </div>
  );
}
