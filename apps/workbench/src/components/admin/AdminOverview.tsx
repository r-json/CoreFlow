import { Download } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../auth';
import { adminFetch, type AdminOverview as Overview, type Problem } from '../../lib/adminApi';
import { hrefFor } from '../../lib/router';
import { Button, Group, LinkButton, Row, Tag, type Tone } from '../kit';
import { CopyButton } from '../ui';
import { ConfirmDialog, ProblemNotice, When, type Confirmation } from './parts';
import { LoadingRows } from '../LoadingRows';

const count = new Intl.NumberFormat();
const Figure = ({ children }: { children: number }) => (
  <span className="text-lg font-semibold tabular-nums">{count.format(children)}</span>
);

function signupState({ sponsorship, treasury }: Overview): [string, Tone, string] {
  if (sponsorship.paused) return ['Paused', 'warn', 'An admin paused them. People can still sign in.'];
  if (treasury?.state === 'paused') {
    return ['Paused', 'bad', 'The treasury is too low. They start again when it is topped up.'];
  }
  if (sponsorship.last24h.used >= sponsorship.last24h.max) {
    return ['Full for now', 'warn', 'The limit for 24 hours is used up. Places open again as older sign-ups pass.'];
  }
  return ['Open', 'ok', 'New accounts get a Stellar account paid for by CoreFlow.'];
}

function Meter({ label, used, max }: { label: string; used: number; max: number }) {
  return (
    <div className="group-row grid gap-2 px-4 py-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-medium">{label}</span>
        <span className="text-sm tabular-nums text-[var(--text-muted)]">
          {count.format(used)} of {count.format(max)}
        </span>
      </div>
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={Math.min(used, max)}
        aria-valuetext={`${used} of ${max}`}
        className="h-1.5 overflow-hidden rounded-full bg-[var(--fill)]"
      >
        <div
          className={`h-full rounded-full ${used >= max ? 'bg-[var(--warn-bright)]' : 'bg-[var(--accent)]'}`}
          style={{ width: `${max > 0 ? Math.min(100, (used / max) * 100) : 0}%` }}
        />
      </div>
    </div>
  );
}

const TREASURY: Record<NonNullable<Overview['treasury']>['state'], [string, Tone]> = {
  ok: ['Enough', 'ok'],
  low: ['Getting low', 'warn'],
  paused: ['Too low', 'bad'],
};

const SECRET: Record<'dedicated' | 'derived' | 'stored' | 'none', [string, Tone]> = {
  dedicated: ['Set', 'ok'],
  derived: ['Shared', 'warn'],
  stored: ['Made by CoreFlow', 'neutral'],
  none: ['Missing', 'bad'],
};

function SecretRow({ title, source, detail }: { title: string; source: keyof typeof SECRET; detail: string }) {
  const [text, tone] = SECRET[source];
  return <Row title={title} detail={detail} trail={<Tag tone={tone}>{text}</Tag>} />;
}

export function AdminOverview() {
  const { permissions, sendAdminAction } = useAuth();
  const [data, setData] = useState<Overview | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [confirming, setConfirming] = useState<Confirmation | null>(null);
  const latest = useRef(0);

  async function load() {
    const mine = ++latest.current;
    setProblem(null);
    const res = await adminFetch<Overview>('overview');
    if (mine !== latest.current) return;
    if (res.ok) setData(res.data);
    else setProblem(res.problem);
  }
  useEffect(() => {
    void load();
    return () => {
      latest.current++;
    };
  }, []);

  if (problem) return <ProblemNotice problem={problem} onRetry={() => void load()} />;
  if (!data) return <LoadingRows label="Loading the overview" rows={8} />;

  const { accounts, sponsorship, treasury, setup } = data;
  const [stateText, stateTone, stateDetail] = signupState(data);
  const explorer = data.network === 'mainnet' ? 'public' : 'testnet';

  const askToSwitch = () =>
    setConfirming({
      title: sponsorship.paused ? 'Resume new accounts?' : 'Pause new accounts?',
      effect: sponsorship.paused
        ? 'CoreFlow will pay for new Stellar accounts again. People who signed up during the pause can finish from their workspace.'
        : 'CoreFlow stops paying for new Stellar accounts. People can still sign in and sign up, and finish their Stellar set-up later.',
      action: sponsorship.paused ? 'Resume new accounts' : 'Pause new accounts',
      run: async () => {
        const res = await sendAdminAction(
          'sponsorship',
          { action: sponsorship.paused ? 'resume' : 'pause' },
          'Sign in again to change who CoreFlow pays for.',
        );
        if (res.ok) await load();
        return res;
      },
    });

  return (
    <div className="grid gap-8">
      <Group
        title="New accounts"
        note="Wallet sign-ups may use at most half of the places, because making a new wallet costs nothing."
      >
        <Row
          title={
            <span className="inline-flex flex-wrap items-center gap-2">
              Sponsored sign-ups <Tag tone={stateTone}>{stateText}</Tag>
            </span>
          }
          detail={stateDetail}
          trail={
            permissions.includes('sponsorship:pause') ? (
              <Button look="secondary" onClick={askToSwitch}>
                {sponsorship.paused ? 'Resume' : 'Pause'}
              </Button>
            ) : null
          }
        />
        <Meter label="Used in the last 24 hours" used={sponsorship.last24h.used} max={sponsorship.last24h.max} />
        <Meter
          label="Of those, wallet sign-ups"
          used={sponsorship.last24h.walletUsed}
          max={sponsorship.last24h.walletMax}
        />
      </Group>

      <Group title="Treasury" note="The Stellar account that pays for new accounts.">
        {treasury ? (
          <>
            <Row
              title={
                <span className="inline-flex flex-wrap items-center gap-2">
                  Can spend <Tag tone={TREASURY[treasury.state][1]}>{TREASURY[treasury.state][0]}</Tag>
                </span>
              }
              detail={
                <>
                  Checked <When iso={treasury.checkedAt} />. New accounts pause at {count.format(treasury.floorXlm)}{' '}
                  XLM.
                </>
              }
              trail={
                <span className="text-lg font-semibold tabular-nums">
                  {count.format(Number(treasury.spendableXlm))} XLM
                </span>
              }
            />
            {treasury.publicKey ? (
              <Row
                title="Address"
                detail={<span className="font-mono">{treasury.publicKey}</span>}
                trail={
                  <span className="grid justify-items-end gap-1.5">
                    <CopyButton text={treasury.publicKey} label="Copy" />
                    <a
                      className="py-1 text-sm text-[var(--accent-text)]"
                      href={`https://stellar.expert/explorer/${explorer}/account/${treasury.publicKey}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      View<span className="visually-hidden"> on Stellar Expert, opens a new tab</span>
                    </a>
                  </span>
                }
              />
            ) : null}
          </>
        ) : (
          <Row title="No balance yet" detail="It appears after the first sponsored sign-up." />
        )}
      </Group>

      <Group title="Accounts">
        <Row title="All accounts" href={hrefFor('admin', 'accounts')} trail={<Figure>{accounts.total}</Figure>} />
        <Row title="Set up on Stellar" trail={<Figure>{accounts.confirmed}</Figure>} />
        <Row
          title="Need attention"
          detail="Their Stellar set-up did not finish."
          href={`${hrefFor('admin', 'accounts')}?show=attention`}
          trail={<Figure>{accounts.needsAttention}</Figure>}
        />
        <Row
          title="Suspended"
          href={`${hrefFor('admin', 'accounts')}?show=suspended`}
          trail={<Figure>{accounts.suspended}</Figure>}
        />
        <Row
          title="Admins"
          detail={accounts.admins === 1 ? 'Add a second one, so nobody is locked out if the first loses access.' : null}
          href={`${hrefFor('admin', 'accounts')}?show=admins`}
          trail={<Figure>{accounts.admins}</Figure>}
        />
      </Group>

      <Group title="Keys and secrets" note="This shows where each one comes from. CoreFlow never shows the value.">
        <SecretRow
          title="Wallet encryption key"
          source={setup.walletKey}
          detail={
            setup.walletKey === 'dedicated'
              ? setup.earlierWalletKeys > 0
                ? 'An earlier key is still listed. Remove it once every wallet has moved.'
                : 'It has its own value.'
              : 'It is worked out from another secret. Give it its own value before Mainnet, and follow the setup guide so no wallet is locked out.'
          }
        />
        <SecretRow
          title="Session secret"
          source={setup.sessionSecret}
          detail={
            setup.sessionSecret === 'dedicated'
              ? 'It has its own value.'
              : 'It is worked out from another secret. Give it its own value before Mainnet. Everyone will have to sign in again.'
          }
        />
        <SecretRow
          title="Treasury key"
          source={setup.sponsorKey}
          detail={
            setup.sponsorKey === 'dedicated'
              ? 'It has its own value.'
              : setup.sponsorKey === 'stored'
                ? 'Kept encrypted in the database. That is fine on Testnet. Mainnet needs its own.'
                : 'It is made at the first sponsored sign-up on Testnet.'
          }
        />
      </Group>

      <Group
        title="Sign-up records"
        note="Every account with the transaction that proves its sign-up. Emails are left out, and each download is logged."
      >
        <div className="flex flex-wrap gap-2 p-4">
          <LinkButton look="secondary" href="/api/admin/onboarding-proof?format=csv" download>
            <Download className="h-4 w-4" aria-hidden="true" />
            Download CSV
          </LinkButton>
          <LinkButton look="secondary" href="/api/admin/onboarding-proof" download="coreflow-onboarding-proof.json">
            <Download className="h-4 w-4" aria-hidden="true" />
            Download JSON
          </LinkButton>
        </div>
      </Group>

      {confirming ? <ConfirmDialog confirmation={confirming} onClose={() => setConfirming(null)} /> : null}
    </div>
  );
}
