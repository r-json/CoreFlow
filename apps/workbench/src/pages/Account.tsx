import { ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../auth';
import { DataPage } from '../components/account/DataPage';
import { LabPage } from '../components/account/LabPage';
import { ProfilePage } from '../components/account/ProfilePage';
import { StellarPage } from '../components/account/StellarPage';
import { LoadingRows } from '../components/LoadingRows';
import { Button, Glyph, Group, PageNav, Row, Title } from '../components/kit';
import { Callout } from '../components/ui';
import { hrefFor, useSubpath } from '../lib/router';

const PAGES = [
  { path: '', label: 'Profile' },
  { path: 'stellar', label: 'Stellar account' },
  { path: 'data', label: 'Data and privacy' },
  { path: 'lab', label: 'Post-quantum lab' },
];

export function Account() {
  const { authenticated, loading, user, permissions, logout, openSignInModal } = useAuth();
  const subpath = useSubpath();
  const current = PAGES.find((p) => p.path === subpath) ?? PAGES[0]!;
  const [deleted, setDeleted] = useState<string | null>(null);

  return (
    <div className="mx-auto grid max-w-[920px] gap-6 px-4 py-8 sm:px-8">
      <Title
        lede={user ? `Signed in as ${user.email ?? user.displayName}` : 'Your profile, Stellar account and data.'}
        actions={
          authenticated ? (
            <Button look="secondary" onClick={() => void logout()}>
              Sign out
            </Button>
          ) : (
            <Button onClick={openSignInModal}>Sign in</Button>
          )
        }
      >
        Settings
      </Title>
      {deleted ? (
        <Callout tone="ok" role="status" title="Your account is deleted">
          {deleted}
        </Callout>
      ) : null}
      {permissions.includes('overview:read') ? (
        <Group>
          <Row
            href={hrefFor('admin')}
            lead={<Glyph icon={ShieldCheck} color="blue" />}
            title="Admin"
            detail="Accounts, sponsored sign-ups and the security log"
          />
        </Group>
      ) : null}
      <PageNav label="Settings pages" route="account" pages={PAGES} current={current.path} />
      {loading ? (
        <LoadingRows label="Loading your settings" rows={4} />
      ) : current.path === 'stellar' ? (
        <StellarPage />
      ) : current.path === 'data' ? (
        <DataPage onDeleted={setDeleted} />
      ) : current.path === 'lab' ? (
        <LabPage />
      ) : (
        <ProfilePage />
      )}
    </div>
  );
}
