import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  Download,
  ExternalLink,
  KeyRound,
  Link2,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  UserCheck,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useAuth, type ExperienceMode, type ScenarioPreset } from '../auth';
import { HelpTip } from '../components/HelpTip';
import { Button, Glyph, Group, Row } from '../components/kit';
import { useToast } from '../components/Toast';
import { Callout, CopyButton, Field, PageHeader } from '../components/ui';
import { DURATION, EASE, SPRING } from '../lib/motion';
import {
  generateMlDsa65SandboxKeypair,
  runMlDsa65VerificationDemo,
  type MlDsa65SandboxKeypair,
  type MlDsa65VerificationDemo,
} from '../lib/pqSandbox';
import { hrefFor, navigate } from '../lib/router';

type AccountTab = 'profile' | 'stellar' | 'pq' | 'data';

export function Account() {
  const {
    authenticated,
    loading,
    user,
    permissions,
    wallets,
    primaryWallet,
    pqWallet,
    sessions,
    experienceMode,
    setExperienceMode,
    openSignInModal,
    logout,
    openTutorial,
    updateAccount,
    deleteAccount,
    exportSecretKey,
    linkVarialWallet,
    retrySponsor,
    registerPqPreview,
    revokeOtherSessions,
    markChecklist,
  } = useAuth();
  const { toast } = useToast();

  const [tab, setTab] = useState<AccountTab>('profile');

  // Profile form state
  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [handle, setHandle] = useState(user?.handle ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [preferredPreset, setPreferredPreset] = useState<ScenarioPreset>(user?.preferredPreset ?? 'kyc');
  const [profileMsg, setProfileMsg] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);

  // External wallet linking & secret export state
  const [linking, setLinking] = useState(false);
  const [walletMsg, setWalletMsg] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);
  const [exportedSecret, setExportedSecret] = useState<{
    publicKey: string;
    secretKey: string;
    warning: string;
  } | null>(null);
  const [confirmExportChecked, setConfirmExportChecked] = useState(false);

  // Post-Quantum ML-DSA-65 browser lab state (works for both guests & signed-in users!)
  const [pqKeypair, setPqKeypair] = useState<MlDsa65SandboxKeypair | null>(null);
  const [pqContext, setPqContext] = useState('coreflow-pq/v1');
  const [pqSampleMsg, setPqSampleMsg] = useState('coreflow:soroban:auth-digest:order:42');
  const [pqDemo, setPqDemo] = useState<MlDsa65VerificationDemo | null>(null);
  const [pqSaveMsg, setPqSaveMsg] = useState<string | null>(null);

  // Account deletion state
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletedNotice, setDeletedNotice] = useState<string | null>(null);
  const [deleteErr, setDeleteErr] = useState<string | null>(null);
  const [sessionMsg, setSessionMsg] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setDisplayName(user.displayName);
      setHandle(user.handle ?? '');
      setBio(user.bio ?? '');
      setPreferredPreset(user.preferredPreset);
    }
  }, [user]);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setProfileMsg(null);
    const res = await updateAccount({
      displayName: displayName.trim(),
      handle: handle.trim() ? handle.trim() : null,
      bio: bio.trim() ? bio.trim() : null,
      experienceMode,
      preferredPreset,
    });
    const msg = res.ok ? 'Profile and preferences saved.' : (res.error ?? 'Save failed.');
    setProfileMsg({ kind: res.ok ? 'ok' : 'bad', text: msg });
    toast({ title: res.ok ? 'Profile saved' : 'Profile update failed', description: msg, tone: res.ok ? 'ok' : 'bad' });
  }

  async function handleLinkExternal() {
    setWalletMsg(null);
    setLinking(true);
    const res = await linkVarialWallet();
    setLinking(false);
    if (res.ok) {
      const text = res.alreadyLinked ? 'That address is already on your account.' : 'Address linked to your account.';
      setWalletMsg({ kind: 'ok', text });
      toast({ title: text });
    } else {
      const err = res.error ?? 'Could not link this address.';
      setWalletMsg({ kind: 'bad', text: err });
      toast({ title: 'Could not link address', description: err, tone: 'bad' });
    }
  }

  // One at a time, so a double click cannot use up the fresh sign-in and then ask for another. The
  // buttons stay enabled because a disabled one cannot take focus back from the dialog.
  const working = useRef(false);
  async function once<T>(run: () => Promise<T>): Promise<T | null> {
    if (working.current) return null;
    working.current = true;
    try {
      return await run();
    } finally {
      working.current = false;
    }
  }

  async function handleExportSecret() {
    if (!confirmExportChecked) return;
    setWalletMsg(null);
    const res = await once(exportSecretKey);
    if (!res) return;
    if (res.ok && res.secretKey && res.publicKey) {
      setExportedSecret({
        publicKey: res.publicKey,
        secretKey: res.secretKey,
        warning: res.warning ?? 'Keep your secret key private.',
      });
    } else if (!res.cancelled) {
      setWalletMsg({ kind: 'bad', text: res.error ?? 'Secret export failed.' });
    }
  }

  function handleGeneratePqKey() {
    const kp = generateMlDsa65SandboxKeypair();
    setPqKeypair(kp);
    const demo = runMlDsa65VerificationDemo(pqSampleMsg, kp, pqContext);
    setPqDemo(demo);
    setPqSaveMsg(null);
    markChecklist('exploredPq');
  }

  function handleReVerifyPq() {
    if (!pqKeypair) return;
    setPqDemo(runMlDsa65VerificationDemo(pqSampleMsg, pqKeypair, pqContext));
  }

  async function handleRegisterPqToAccount() {
    if (!pqKeypair || !pqDemo) return;
    setPqSaveMsg(null);
    const res = await registerPqPreview({
      keyScheme: 'ML_DSA_65',
      publicKeyHash: pqKeypair.publicKeySha256Hex,
      mlDsaContext: pqContext,
      testedSignatureInBrowser: pqDemo.validSignaturePassed && pqDemo.tamperedBitRejected,
    });
    const pqMsg = res.ok
      ? 'ML-DSA-65 key_data SHA-256 hash saved to your CoreFlow profile (seed stayed strictly in your browser).'
      : (res.error ?? 'Could not save PQ key metadata.');
    setPqSaveMsg(pqMsg);
    toast({ title: res.ok ? 'ML-DSA-65 key_data registered' : 'PQ registration failed', tone: res.ok ? 'ok' : 'bad' });
  }

  async function handleDeleteAccount() {
    setDeleteErr(null);
    if (deleteConfirmText.trim() !== 'DELETE') {
      setDeleteErr('Type DELETE in all caps to confirm permanent erasure.');
      return;
    }
    const res = await once(deleteAccount);
    if (!res) return;
    if (res.ok) {
      const notice = res.notice ?? 'Your CoreFlow account and keys have been permanently deleted.';
      setDeletedNotice(notice);
      toast({ title: 'Account deleted & keys shredded', tone: 'info' });
    } else if (!res.cancelled) {
      setDeleteErr(res.error ?? 'Unable to delete account.');
    }
  }

  const externalWallets = wallets.filter((w) => w.custodyMode === 'EXTERNAL_LINKED');

  return (
    <div className="mx-auto grid max-w-[1360px] gap-6 px-4 py-6 sm:px-6 md:py-8">
      <PageHeader
        title="Settings"
        lede="Your profile, Testnet wallet, keys and data. You can export everything or delete your account at any time."
      >
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openTutorial(0)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-2)] cursor-pointer"
          >
            <Compass className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
            Replay Tutorial
          </button>
          {authenticated ? (
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-2)] cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Sign out
            </button>
          ) : (
            <button
              type="button"
              onClick={openSignInModal}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
            >
              <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Sign in
            </button>
          )}
        </div>
      </PageHeader>

      {deletedNotice ? (
        <Callout tone="ok" title="Account Permanently Deleted & Keys Shredded">
          <p>{deletedNotice}</p>
          <button
            type="button"
            onClick={() => navigate('overview')}
            className="mt-2 inline-flex items-center rounded-full bg-[var(--fill)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] cursor-pointer"
          >
            Return to Home
          </button>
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

      {/* Section Tabs with shared-element sliding pill */}
      <div
        role="tablist"
        aria-label="Account sections"
        className="flex flex-wrap gap-1.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-1.5"
      >
        {(
          [
            { id: 'profile', label: 'Profile & Preferences', icon: User },
            { id: 'stellar', label: 'Stellar Identity & Keys', icon: KeyRound },
            { id: 'pq', label: 'Post-Quantum (Protocol 30)', icon: Sparkles },
            { id: 'data', label: 'Data Export & Delete Account', icon: Trash2 },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`relative inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                active ? 'text-[var(--text)]' : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              {active ? (
                <motion.span
                  layoutId="account-tab-pill"
                  transition={SPRING.snappy}
                  className="absolute inset-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-xs"
                />
              ) : null}
              <Icon
                className={`relative z-10 h-3.5 w-3.5 ${active ? 'text-[var(--accent-text)]' : ''}`}
                aria-hidden="true"
              />
              <span className="relative z-10">{item.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="wb-card grid gap-4" role="status" aria-label="Loading account settings">
          <div className="wb-skeleton h-4 w-48" />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="wb-skeleton h-10 w-full" />
            <div className="wb-skeleton h-10 w-full" />
          </div>
          <div className="wb-skeleton h-16 w-full" />
        </div>
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -3 }}
            transition={{ duration: DURATION.fast, ease: EASE.outExpo }}
          >
            {/* TAB 1: Profile & Preferences */}
            {tab === 'profile' ? (
              <section className="wb-card grid gap-5">
                {!authenticated ? (
                  <Callout tone="info" title="Sign in with Google or Varial Wallet to customize your profile">
                    <p>
                      As a guest, you can toggle Guided vs. Pro Mode below or run the Protocol 30 ML-DSA-65 verification
                      lab. Sign in with Google or Varial Wallet to create a persistent workspace with an on-chain
                      registration receipt.
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={openSignInModal}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                      >
                        Sign in with Google or Varial
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('pq')}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] cursor-pointer"
                      >
                        Open ML-DSA-65 Lab
                      </button>
                    </div>
                  </Callout>
                ) : null}

                <form onSubmit={(e) => void handleSaveProfile(e)} className="grid max-w-2xl gap-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Display name">
                      {({ id }) => (
                        <input
                          id={id}
                          type="text"
                          className="wb-input"
                          disabled={!authenticated}
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          placeholder="Your name"
                        />
                      )}
                    </Field>
                    <Field label="Builder handle (optional)" hint="Letters, numbers, ., _, or -">
                      {({ id }) => (
                        <input
                          id={id}
                          type="text"
                          className="wb-input mono"
                          disabled={!authenticated}
                          value={handle}
                          onChange={(e) => setHandle(e.target.value)}
                          placeholder="e.g. juan.stellar"
                        />
                      )}
                    </Field>
                  </div>

                  <Field label="Short bio / what you're building on Stellar">
                    {({ id }) => (
                      <textarea
                        id={id}
                        rows={2}
                        className="wb-textarea"
                        disabled={!authenticated}
                        value={bio}
                        onChange={(e) => setBio(e.target.value)}
                        placeholder="e.g. Building Soroban compliance gates or payment settlement tooling"
                      />
                    )}
                  </Field>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field
                      label="Workbench experience mode"
                      hint="Guided Mode hides dense byte jargon; Pro Mode shows everything upfront."
                    >
                      {({ id }) => (
                        <select
                          id={id}
                          className="wb-select"
                          value={experienceMode}
                          onChange={(e) => setExperienceMode(e.target.value as ExperienceMode)}
                        >
                          <option value="guided">Guided Mode (Beginner-friendly)</option>
                          <option value="pro">Pro Mode (Byte-level Soroban dev)</option>
                        </select>
                      )}
                    </Field>
                    <Field label="Default attestation pattern">
                      {({ id }) => (
                        <select
                          id={id}
                          className="wb-select"
                          disabled={!authenticated}
                          value={preferredPreset}
                          onChange={(e) => setPreferredPreset(e.target.value as ScenarioPreset)}
                        >
                          <option value="kyc">Compliance Gate (compliance.kyc.v1)</option>
                          <option value="settlement">Webhook Settlement (payments.settlement.v1)</option>
                          <option value="quote">Signed Quote &amp; Limit (risk.policy.quote.v1)</option>
                        </select>
                      )}
                    </Field>
                  </div>

                  {profileMsg ? (
                    <Callout tone={profileMsg.kind === 'ok' ? 'ok' : 'bad'} title={profileMsg.text}>
                      <span />
                    </Callout>
                  ) : null}

                  {authenticated ? (
                    <div>
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)] cursor-pointer"
                      >
                        Save Profile Changes
                      </button>
                    </div>
                  ) : null}
                </form>
              </section>
            ) : null}

            {/* TAB 2: Stellar Identity & Keys */}
            {tab === 'stellar' ? (
              <section className="grid gap-5">
                {!authenticated || !primaryWallet ? (
                  <Callout
                    tone="info"
                    title="Sign in with Google or Varial Wallet to view your Stellar registration receipt"
                  >
                    <p>
                      Google accounts receive a CAP-33 sponsored <code className="font-mono">G...</code> account; Varial
                      accounts authenticate via SEP-53 and record an on-chain registration transaction on first sign-in.
                    </p>
                    <button
                      type="button"
                      onClick={openSignInModal}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      Sign in with Google or Varial
                    </button>
                  </Callout>
                ) : (
                  <>
                    <div className="wb-card grid gap-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-sm font-bold text-[var(--text)]">
                          {primaryWallet.custodyMode === 'VARIAL_SELF_CUSTODY'
                            ? 'Connected Varial Account & On-Chain Registration Receipt'
                            : 'Managed Stellar Account & On-Chain Registration Receipt'}
                          <HelpTip
                            term="On-Chain Registration Receipt"
                            plainEnglish="Every new CoreFlow account logs a Stellar transaction with a salted SHA-256 commitment in Memo.hash (never raw email PII). Google signups use CAP-33 sponsored reserves; Varial signups authenticate via SEP-53 and record a registration transaction from the sponsor."
                          />
                        </h2>
                        <span className="rounded-full border border-emerald-500/30 bg-[var(--ok-soft)] px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--ok)]">
                          {primaryWallet.provisioningStatus} · {primaryWallet.network}
                        </span>
                      </div>

                      <div className="grid gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-4 text-xs">
                        <div>
                          <span className="font-semibold text-[var(--text-muted)]">Public Address (`G...`): </span>
                          <div className="mt-1 flex flex-wrap items-center gap-2">
                            <code className="break-all font-mono text-[var(--text)]">{primaryWallet.publicKey}</code>
                            <CopyButton text={primaryWallet.publicKey} label="Copy address" />
                          </div>
                        </div>
                        {primaryWallet.signupTxHash ? (
                          <div>
                            <span className="font-semibold text-[var(--text-muted)]">
                              Signup Proof Transaction Hash:{' '}
                            </span>
                            <div className="mt-1 flex flex-wrap items-center gap-2">
                              <code className="break-all font-mono text-[var(--text)]">
                                {primaryWallet.signupTxHash}
                              </code>
                              <CopyButton text={primaryWallet.signupTxHash} label="Copy tx hash" />
                            </div>
                            <div className="mt-2 flex flex-wrap gap-3">
                              {primaryWallet.explorerUrl ? (
                                <a
                                  href={primaryWallet.explorerUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  onClick={() => markChecklist('viewedReceipt')}
                                  className="inline-flex items-center gap-1 font-semibold text-[var(--accent-text)] no-underline hover:underline"
                                >
                                  Open Transaction on Stellar Expert
                                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                </a>
                              ) : null}
                              <a
                                href={primaryWallet.accountExplorerUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 font-medium text-[var(--text-muted)] no-underline hover:text-[var(--text)]"
                              >
                                Open Account on Stellar Expert
                                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                              </a>
                            </div>
                          </div>
                        ) : (
                          <div>
                            <button
                              type="button"
                              onClick={() => void retrySponsor()}
                              className="rounded-full bg-[var(--fill)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] cursor-pointer"
                            >
                              Retry On-Chain Sponsorship
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Secret Key Export Escape Hatch (only shown for Google-managed embedded wallets) */}
                      {primaryWallet.canExportSecret ? (
                        <div className="grid gap-3 rounded-2xl border border-amber-500/30 bg-[var(--warn-soft)]/50 p-4">
                          <div className="flex items-center gap-2 text-xs font-bold text-[var(--warn)]">
                            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                            Export Managed Stellar Secret Key (`S...`) to Varial
                          </div>
                          <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                            Your key is encrypted at rest with AES-256-GCM envelope encryption. Reveal your{' '}
                            <code className="font-mono">S...</code> secret seed below to import this account into Varial
                            or Stellar CLI.
                          </p>
                          <label className="flex items-start gap-2 text-xs text-[var(--text)] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={confirmExportChecked}
                              onChange={(e) => setConfirmExportChecked(e.target.checked)}
                              className="mt-0.5"
                            />
                            <span>I understand anyone holding this secret key controls this Stellar account.</span>
                          </label>
                          <div>
                            <button
                              type="button"
                              disabled={!confirmExportChecked}
                              onClick={() => void handleExportSecret()}
                              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--fill)] px-3.5 py-2 text-xs font-semibold text-[var(--text)] transition hover:bg-[var(--fill-hover)] cursor-pointer disabled:opacity-40"
                            >
                              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                              Reveal My Secret Key
                            </button>
                          </div>
                          {exportedSecret ? (
                            <div className="grid gap-2 rounded-xl border border-rose-500/30 bg-[var(--surface)] p-3 text-xs">
                              <p className="font-semibold text-[var(--bad)]">{exportedSecret.warning}</p>
                              <div className="flex flex-wrap items-center gap-2">
                                <code className="break-all font-mono text-[var(--text)]">
                                  {exportedSecret.secretKey}
                                </code>
                                <CopyButton text={exportedSecret.secretKey} label="Copy secret key" />
                              </div>
                            </div>
                          ) : null}
                        </div>
                      ) : (
                        <Callout tone="ok" title="Self-Custodial Varial Account">
                          <p>
                            CoreFlow never holds your Varial private key. All signing stays inside your Varial
                            extension.
                          </p>
                        </Callout>
                      )}
                    </div>

                    {/* Optional External Wallet Link */}
                    <div className="wb-card grid gap-4">
                      <div>
                        <h3 className="text-sm font-bold text-[var(--text)]">Link another wallet (optional)</h3>
                        <p className="mt-1 text-xs text-[var(--text-muted)]">
                          Sign a message in Varial to show the address is yours. We save the public address only, and
                          signing cannot move funds.
                        </p>
                      </div>
                      <div>
                        <Button disabled={linking} onClick={() => void handleLinkExternal()}>
                          <Link2 className="h-4 w-4" aria-hidden="true" />
                          {linking ? 'Waiting for Varial…' : 'Link with Varial'}
                        </Button>
                      </div>
                      {walletMsg ? (
                        <Callout
                          role={walletMsg.kind === 'ok' ? 'status' : 'alert'}
                          tone={walletMsg.kind === 'ok' ? 'ok' : 'bad'}
                          title={walletMsg.text}
                        >
                          <span />
                        </Callout>
                      ) : null}
                      {externalWallets.length > 0 ? (
                        <ul className="m-0 grid list-none gap-2 p-0">
                          {externalWallets.map((w) => (
                            <li
                              key={w.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <span className="break-all font-mono font-semibold text-[var(--text)]">
                                  {w.publicKey}
                                </span>
                                <span className="ml-2 rounded bg-[var(--surface)] px-1.5 py-0.5 font-mono text-xs text-[var(--text-muted)]">
                                  {w.accountType}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => void updateAccount({ unlinkExternalWalletId: w.id })}
                                aria-label={`Remove wallet ${w.publicKey.slice(0, 4)}…${w.publicKey.slice(-4)}`}
                                className="min-h-10 px-2 text-xs font-semibold text-[var(--bad)] hover:underline cursor-pointer"
                              >
                                Remove
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  </>
                )}
              </section>
            ) : null}

            {/* TAB 3: Post-Quantum Security Lab (Protocol 30 / CAP-87 ML-DSA) */}
            {tab === 'pq' ? (
              <section className="grid gap-5">
                <div className="wb-card grid gap-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-500/30 bg-violet-500/10 px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--purple)]">
                        <Sparkles className="h-3 w-3" aria-hidden="true" />
                        Official Stellar Post-Quantum Skill (Protocol 30 / CAP-87)
                      </span>
                      <h2 className="mt-2 text-base font-bold text-[var(--text)]">
                        Interactive FIPS 204 ML-DSA-65 Post-Quantum Lab
                      </h2>
                    </div>
                    <a
                      href="https://github.com/stellar/stellar-dev-skill/tree/main/skills/stellar-post-quantum"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-text)] no-underline hover:underline"
                    >
                      stellar-post-quantum docs
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  </div>

                  <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                    Protocol 30 (<code className="font-mono">CAP-87</code>) brings native{' '}
                    <code className="font-mono">ml_dsa_44_verify</code>,{' '}
                    <code className="font-mono">ml_dsa_65_verify</code>, and{' '}
                    <code className="font-mono">ml_dsa_87_verify</code> into Soroban smart contracts. Test real
                    client-side <strong>ML-DSA-65</strong> (<code className="font-mono">@noble/post-quantum</code>)
                    directly in your browser below — your 32-byte ML-DSA seed never leaves this tab.
                  </p>

                  {/* Honest Stage 1 vs Stage 2 table */}
                  <div className="relative overflow-x-auto rounded-xl border border-[var(--border)]">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-[var(--border)] bg-[var(--surface-2)] text-xs uppercase tracking-wider text-[var(--text-muted)]">
                          <th className="px-3 py-2">Stellar Account Type</th>
                          <th className="px-3 py-2">Post-Quantum Today?</th>
                          <th className="px-3 py-2">Protocol 30 Security Notes</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border)]">
                        <tr>
                          <td className="px-3 py-2 font-mono font-semibold">Soroban Smart Account (`C...`)</td>
                          <td className="px-3 py-2 font-semibold text-[var(--ok)]">Yes (Stage 1 Live)</td>
                          <td className="px-3 py-2 text-[var(--text-muted)]">
                            Uses CAP-87 <code className="font-mono">ml_dsa_65_verify</code> in{' '}
                            <code className="font-mono">__check_auth</code>. Store 32-byte{' '}
                            <code className="font-mono">SHA-256(pk)</code> as{' '}
                            <code className="font-mono">key_data</code> &amp; always re-simulate after signing.
                          </td>
                        </tr>
                        <tr>
                          <td className="px-3 py-2 font-mono font-semibold">
                            Classic Account (`G...`, Varial, Embedded)
                          </td>
                          <td className="px-3 py-2 font-semibold text-[var(--warn)]">Stage 2 Planned (Q1 2027)</td>
                          <td className="px-3 py-2 text-[var(--text-muted)]">
                            In-place ML-DSA signers via <code className="font-mono">set_options</code> planned next;
                            same <code className="font-mono">G...</code> address. Fee-payer envelopes remain Ed25519
                            until Stage 2.
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {/* Interactive ML-DSA-65 Controls */}
                  <div className="grid gap-4 rounded-2xl border border-violet-500/25 bg-[var(--surface-2)]/60 p-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label="Sample Soroban Auth Digest Input">
                        {({ id }) => (
                          <input
                            id={id}
                            type="text"
                            className="wb-input mono"
                            value={pqSampleMsg}
                            onChange={(e) => setPqSampleMsg(e.target.value)}
                          />
                        )}
                      </Field>
                      <Field
                        label="FIPS 204 Context String (0–255 bytes)"
                        hint="Must match contract byte-for-byte (Pitfall #2 in stellar-post-quantum)."
                      >
                        {({ id }) => (
                          <input
                            id={id}
                            type="text"
                            className="wb-input mono"
                            value={pqContext}
                            onChange={(e) => setPqContext(e.target.value)}
                          />
                        )}
                      </Field>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleGeneratePqKey}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[var(--purple)] px-4 py-2 text-xs font-semibold text-white transition hover:opacity-90 cursor-pointer"
                      >
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        Generate ML-DSA-65 Keypair &amp; Run Live Verification
                      </button>
                      {pqKeypair ? (
                        <button
                          type="button"
                          onClick={handleReVerifyPq}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-2)] cursor-pointer"
                        >
                          Re-Sign &amp; Verify with Edited Context
                        </button>
                      ) : null}
                    </div>

                    {pqKeypair && pqDemo ? (
                      <motion.div
                        key={`${pqKeypair.publicKeySha256Hex}-${pqDemo.elapsedMs}`}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: DURATION.fast, ease: EASE.outExpo }}
                        className="grid gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-xs"
                      >
                        <div className="grid gap-2 sm:grid-cols-3">
                          <motion.div
                            initial={{ opacity: 0, y: 4 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: DURATION.fast, delay: 0, ease: EASE.outExpo }}
                            className="rounded-lg border border-emerald-500/30 bg-[var(--ok-soft)]/50 p-2.5"
                          >
                            <span className="flex items-center gap-1 font-bold text-[var(--ok)]">
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Valid ML-DSA-65 Sig
                            </span>
                            <p className="mt-0.5 font-mono text-xs text-[var(--text-muted)] [font-variant-numeric:tabular-nums]">
                              {pqDemo.validSignaturePassed ? 'PASSED' : 'FAILED'} ({pqDemo.signatureBytes} bytes ·{' '}
                              {pqDemo.elapsedMs}ms)
                            </p>
                          </motion.div>
                          <motion.div
                            initial={{ opacity: 0, y: 4 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: DURATION.fast, delay: 0.045, ease: EASE.outExpo }}
                            className="rounded-lg border border-emerald-500/30 bg-[var(--ok-soft)]/50 p-2.5"
                          >
                            <span className="flex items-center gap-1 font-bold text-[var(--ok)]">
                              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                              1-Bit Tamper Blocked
                            </span>
                            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                              {pqDemo.tamperedBitRejected ? 'REJECTED (PASS)' : 'UNEXPECTED'}
                            </p>
                          </motion.div>
                          <motion.div
                            initial={{ opacity: 0, y: 4 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: DURATION.fast, delay: 0.09, ease: EASE.outExpo }}
                            className="rounded-lg border border-emerald-500/30 bg-[var(--ok-soft)]/50 p-2.5"
                          >
                            <span className="flex items-center gap-1 font-bold text-[var(--ok)]">
                              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                              Wrong Context Blocked
                            </span>
                            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                              {pqDemo.contextMismatchRejected ? 'REJECTED (PASS)' : 'UNEXPECTED'}
                            </p>
                          </motion.div>
                        </div>

                        <div className="grid gap-1.5 font-mono text-xs">
                          <p>
                            <span className="text-[var(--text-muted)]">
                              Public Key ({pqKeypair.publicKeyBytes} B):{' '}
                            </span>
                            <code className="break-all text-[var(--text)]">{pqKeypair.publicKeyPreviewHex}</code>
                          </p>
                          <p>
                            <span className="text-[var(--text-muted)]">
                              OpenZeppelin / CAP-87 `key_data` (`SHA-256(pk)`, 32 B):{' '}
                            </span>
                            <code className="break-all text-[var(--text)]">{pqKeypair.publicKeySha256Hex}</code>
                          </p>
                        </div>

                        {authenticated ? (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => void handleRegisterPqToAccount()}
                              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
                            >
                              Register `key_data` Hash to My CoreFlow Account (Add-First Safe Step)
                            </button>
                            {pqSaveMsg ? (
                              <span className="text-xs font-medium text-[var(--ok)]">{pqSaveMsg}</span>
                            ) : null}
                          </div>
                        ) : null}
                      </motion.div>
                    ) : null}

                    {pqWallet ? (
                      <Callout tone="ok" title={`Saved Post-Quantum Readiness Record (${pqWallet.pqLifecycleState})`}>
                        <p className="font-mono text-xs">
                          Scheme: {pqWallet.keyScheme} · Context: {pqWallet.mlDsaContext ?? '(empty)'} · SHA-256:{' '}
                          {pqWallet.publicKeyHash}
                        </p>
                      </Callout>
                    ) : null}
                  </div>
                </div>
              </section>
            ) : null}

            {/* TAB 4: Data Portability & Account Deletion */}
            {tab === 'data' ? (
              <section className="grid gap-5">
                {!authenticated ? (
                  <Callout
                    tone="info"
                    title="Sign in with Google or Varial Wallet to manage your account data & sessions"
                  >
                    <p>
                      Signed-in users can download a complete JSON archive of their profile, drafts, and Stellar
                      registration receipts, revoke active browser sessions, or permanently delete their account and
                      shred stored keys.
                    </p>
                    <button
                      type="button"
                      onClick={openSignInModal}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      Sign in with Google or Varial
                    </button>
                  </Callout>
                ) : (
                  <>
                    {/* Export Data */}
                    <div className="wb-card grid gap-3">
                      <h2 className="text-sm font-bold text-[var(--text)]">Data Portability — Download All My Data</h2>
                      <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                        Download a portable JSON archive containing your profile, preferences, saved claim drafts, audit
                        trail, and verifiable Stellar signup proof metadata.
                      </p>
                      <div>
                        <a
                          href="/api/account?export=1"
                          download
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-2 text-xs font-semibold text-[var(--text)] no-underline transition hover:bg-[var(--surface-2)]"
                        >
                          <Download className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
                          Download Account Data (JSON)
                        </a>
                      </div>
                    </div>

                    {/* Active Sessions */}
                    <div className="wb-card grid gap-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-sm font-bold text-[var(--text)]">Active Sessions ({sessions.length})</h2>
                        {sessions.length > 1 ? (
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await revokeOtherSessions();
                              setSessionMsg(
                                res.ok
                                  ? `Revoked ${res.revokedCount ?? 0} other session(s).`
                                  : (res.error ?? 'Could not revoke sessions.'),
                              );
                            }}
                            className="rounded-lg border border-[var(--border-strong)] px-3 py-1 text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-2)] cursor-pointer"
                          >
                            Revoke All Other Sessions
                          </button>
                        ) : null}
                      </div>
                      {sessionMsg ? <p className="text-xs font-medium text-[var(--ok)]">{sessionMsg}</p> : null}
                      <ul className="m-0 grid list-none gap-2 p-0">
                        {sessions.map((s) => (
                          <li
                            key={s.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs"
                          >
                            <div>
                              <span className="font-semibold text-[var(--text)]">
                                {s.isCurrent ? 'Current session' : 'Other session'}
                              </span>
                              <span className="ml-2 font-mono text-xs text-[var(--text-muted)]">{s.ipPrefix}</span>
                            </div>
                            <span className="text-xs text-[var(--text-muted)]">
                              Last active {new Date(s.lastSeenAt).toLocaleString()}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* Permanent Account Deletion */}
                    <div className="wb-card grid gap-4 border-rose-500/35 bg-[var(--bad-soft)]/30">
                      <div className="flex items-center gap-2 text-sm font-bold text-[var(--bad)]">
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        Danger Zone — Permanently Delete Account &amp; Shred Keys
                      </div>
                      <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                        Deleting your CoreFlow account permanently erases your profile, authentication linkage, saved
                        claim drafts, sessions, and commitment salt
                        {primaryWallet?.canExportSecret
                          ? ', and cryptographically shreds your encrypted Stellar private key.'
                          : '. Your self-custodial Varial private key remains unaffected inside your wallet extension.'}{' '}
                        {primaryWallet?.canExportSecret ? (
                          <strong className="text-[var(--text)]">
                            Export your Stellar secret key under the Stellar Identity tab first if you want to keep
                            using that G... address externally.
                          </strong>
                        ) : null}
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">
                        Blockchain transparency note: because Stellar is an immutable public ledger, the historical
                        sponsored creation transaction remains on-chain, but deleting your account salt renders it
                        completely anonymous and unlinkable to your identity.
                      </p>
                      <div className="flex flex-wrap items-end gap-3">
                        <div className="min-w-[220px] max-w-xs flex-1">
                          <Field label='Type "DELETE" to confirm permanent erasure'>
                            {({ id }) => (
                              <input
                                id={id}
                                type="text"
                                className="wb-input mono"
                                value={deleteConfirmText}
                                onChange={(e) => setDeleteConfirmText(e.target.value)}
                                placeholder="DELETE"
                              />
                            )}
                          </Field>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeleteAccount()}
                          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white transition hover:bg-rose-700 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Delete My Account Forever
                        </button>
                      </div>
                      {deleteErr ? <p className="text-xs font-semibold text-[var(--bad)]">{deleteErr}</p> : null}
                    </div>
                  </>
                )}
              </section>
            ) : null}
          </motion.div>
        </AnimatePresence>
      )}
    </div>
  );
}
