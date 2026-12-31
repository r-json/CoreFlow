import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  BadgeCheck,
  BookOpen,
  CheckCircle2,
  Edit3,
  ExternalLink,
  FileText,
  KeyRound,
  Landmark,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { useState } from 'react';
import { useAuth, type ClaimDraftClient } from '../auth';
import { HelpTip } from '../components/HelpTip';
import { OnboardingChecklist } from '../components/OnboardingChecklist';
import { useToast } from '../components/Toast';
import { Callout, CopyButton, PageHeader } from '../components/ui';
import { DURATION, EASE } from '../lib/motion';
import { REAL_WORLD_PRESETS, type PresetId } from '../lib/presets';
import { navigate } from '../lib/router';
import { useHandoff } from '../state';

const PRESET_ICONS: Record<PresetId, typeof BadgeCheck> = {
  kyc: BadgeCheck,
  settlement: Landmark,
  quote: SlidersHorizontal,
};

export function Workspace() {
  const {
    authenticated,
    loading,
    user,
    primaryWallet,
    pqWallet,
    drafts,
    openSignInModal,
    openTutorial,
    retrySponsor,
    markChecklist,
    updateDraft,
    deleteDraft,
  } = useAuth();
  const { openInCompose, openDraftInCompose } = useHandoff();
  const { toast } = useToast();

  const [retrying, setRetrying] = useState(false);
  const [retryMsg, setRetryMsg] = useState<string | null>(null);
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');

  async function handleRetrySponsor() {
    setRetrying(true);
    setRetryMsg(null);
    const res = await retrySponsor();
    setRetrying(false);
    const msg = res.ok ? 'On-chain registration updated.' : (res.error ?? 'Could not complete registration yet.');
    setRetryMsg(msg);
    toast({
      title: res.ok ? 'Registration confirmed' : 'Registration retry failed',
      description: msg,
      tone: res.ok ? 'ok' : 'bad',
    });
  }

  async function handleSaveDraftTitle(draft: ClaimDraftClient) {
    if (!editTitle.trim()) return;
    await updateDraft(draft.id, { title: editTitle.trim() });
    setEditingDraftId(null);
    toast({ title: 'Draft renamed', description: editTitle.trim() });
  }

  async function handleDeleteDraft(draft: ClaimDraftClient) {
    await deleteDraft(draft.id);
    toast({ title: 'Draft deleted', description: draft.title, tone: 'info' });
  }

  return (
    <div className="mx-auto grid max-w-[1360px] gap-6 px-4 py-6 sm:px-6 md:py-8">
      <PageHeader
        title={authenticated && user ? `Workspace · ${user.displayName}` : 'CoreFlow Workspace'}
        lede={
          authenticated
            ? 'Manage your Stellar registration receipt, saved claim drafts, setup checklist, and Protocol 30 post-quantum settings.'
            : 'Sign in with Google or connect your Varial wallet to persist claim drafts, inspect your Stellar registration transaction, and manage account data.'
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openTutorial(0)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text)] transition hover:bg-[var(--surface-2)] cursor-pointer"
          >
            <BookOpen className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
            Walkthrough
          </button>
          {authenticated ? (
            <button
              type="button"
              onClick={() => navigate('account')}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--fill)] px-3.5 py-2 text-xs font-semibold text-[var(--text)] transition hover:bg-[var(--fill-hover)] cursor-pointer"
            >
              <KeyRound className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
              Account &amp; Security
            </button>
          ) : (
            <button
              type="button"
              onClick={openSignInModal}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[var(--accent-hover)] cursor-pointer"
            >
              <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Sign in
            </button>
          )}
        </div>
      </PageHeader>

      {/* Top Grid: Stellar Account Registration Card + Post-Quantum Status */}
      <div className="grid gap-5 lg:grid-cols-12">
        <section className="wb-card grid gap-4 lg:col-span-7" aria-labelledby="stellar-identity-heading">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="stellar-identity-heading" className="text-sm font-bold tracking-tight text-[var(--text)]">
              Stellar Account &amp; On-Chain Registration
              <HelpTip
                term="On-Chain Account Registration"
                plainEnglish="Google accounts receive a CAP-33 sponsored Stellar account on first sign-in. Varial wallet accounts authenticate via SEP-53 and receive a server-sponsored registration transaction on Stellar Testnet. Neither path writes email PII to the ledger."
                detail="Managed keys can be exported into Varial anytime under Account -> Stellar Identity."
              />
            </h2>
            {primaryWallet ? (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono text-xs font-semibold ${
                  primaryWallet.provisioningStatus === 'CONFIRMED'
                    ? 'border border-emerald-500/30 bg-[var(--ok-soft)] text-[var(--ok)]'
                    : 'border border-amber-500/30 bg-[var(--warn-soft)] text-[var(--warn)]'
                }`}
              >
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                {primaryWallet.provisioningStatus} · {primaryWallet.network}
              </span>
            ) : null}
          </div>

          {loading ? (
            <div className="grid gap-3" aria-label="Loading Stellar account details" role="status">
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/50 p-3.5">
                <div className="wb-skeleton h-3 w-44" />
                <div className="wb-skeleton mt-2.5 h-4 w-full max-w-md" />
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/50 p-3.5">
                <div className="wb-skeleton h-3 w-52" />
                <div className="wb-skeleton mt-2.5 h-3.5 w-3/4" />
                <div className="wb-skeleton mt-2 h-3.5 w-40" />
              </div>
            </div>
          ) : authenticated && primaryWallet ? (
            <div className="grid gap-3">
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3.5">
                <p className="text-xs font-semibold text-[var(--text-muted)]">
                  Stellar Public Address (
                  {primaryWallet.custodyMode === 'VARIAL_SELF_CUSTODY'
                    ? 'Varial Self-Custody · SEP-53'
                    : 'Managed Encrypted · CAP-33 Sponsored'}
                  )
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <code className="break-all font-mono text-xs font-semibold text-[var(--text)]">
                    {primaryWallet.publicKey}
                  </code>
                  <CopyButton text={primaryWallet.publicKey} label="Copy address" />
                </div>
              </div>

              {primaryWallet.signupTxHash ? (
                <div className="grid gap-2 rounded-xl border border-emerald-500/25 bg-[var(--ok-soft)]/45 p-3.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[var(--ok)]">On-Chain Registration Transaction Confirmed</span>
                    {primaryWallet.signupLedger ? (
                      <span className="font-mono text-xs text-[var(--text-muted)]">
                        Ledger #{primaryWallet.signupLedger}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-xs text-[var(--text-muted)]">
                    Tx Hash:{' '}
                    <code className="break-all font-mono text-[var(--text)]">{primaryWallet.signupTxHash}</code>
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-0.5">
                    {primaryWallet.explorerUrl ? (
                      <a
                        href={primaryWallet.explorerUrl}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => markChecklist('viewedReceipt')}
                        className="inline-flex items-center gap-1 font-semibold text-[var(--accent-text)] no-underline hover:underline"
                      >
                        View Transaction on Stellar Expert
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    ) : null}
                    <a
                      href={primaryWallet.accountExplorerUrl}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => markChecklist('viewedReceipt')}
                      className="inline-flex items-center gap-1 font-medium text-[var(--text-muted)] no-underline hover:text-[var(--text)]"
                    >
                      View Account
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </div>
                </div>
              ) : (
                <Callout tone="warn" title="On-chain registration transaction pending">
                  <p>
                    {primaryWallet.provisioningError ??
                      'Account credentials are stored safely. Retry below to submit the on-chain Stellar registration transaction.'}
                  </p>
                  <button
                    type="button"
                    disabled={retrying}
                    onClick={() => void handleRetrySponsor()}
                    className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[var(--fill)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${retrying ? 'animate-spin' : ''}`} aria-hidden="true" />
                    {retrying ? 'Submitting on Stellar…' : 'Retry Registration Transaction'}
                  </button>
                  {retryMsg ? <p className="mt-1.5 text-xs font-medium">{retryMsg}</p> : null}
                </Callout>
              )}
            </div>
          ) : (
            <div className="grid gap-3 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-2)]/60 p-5">
              <p className="text-sm font-semibold text-[var(--text)]">Sign in with Google or Varial Wallet</p>
              <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                Google Sign-In provisions a managed Testnet Stellar account automatically; Varial Wallet authenticates
                directly with your existing address via SEP-53. Every new account records a verifiable Stellar
                registration transaction.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={openSignInModal}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)] cursor-pointer"
                >
                  <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Sign in with Google or Varial
                </button>
                <button
                  type="button"
                  onClick={() => openInCompose('kyc')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text)] transition hover:bg-[var(--surface-2)] cursor-pointer"
                >
                  Open Offline Sandbox
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Right: Protocol 30 Post-Quantum Security Readiness Card */}
        <section className="wb-card grid content-between gap-4 lg:col-span-5" aria-labelledby="pq-status-heading">
          <div className="grid gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-500/30 bg-violet-500/10 px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--purple)]">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                Stellar Protocol 30 · CAP-87
              </span>
              <span className="font-mono text-xs font-semibold text-[var(--text-muted)]">
                {pqWallet ? pqWallet.pqLifecycleState : 'STAGE 1 READY'}
              </span>
            </div>
            <h2 id="pq-status-heading" className="text-sm font-bold tracking-tight text-[var(--text)]">
              Post-Quantum Cryptography Readiness
            </h2>
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              Follows Stellar&rsquo;s official{' '}
              <code className="font-mono text-[var(--text)]">stellar-post-quantum</code> specification. Classic{' '}
              <code className="font-mono">G...</code> accounts await SDF Stage 2 (Q1 2027), while Soroban{' '}
              <code className="font-mono">C...</code> smart accounts support native <strong>FIPS 204 ML-DSA-65</strong>{' '}
              today.
            </p>
            {pqWallet ? (
              <div className="rounded-xl border border-violet-500/25 bg-violet-500/5 p-3 text-xs">
                <p className="font-semibold text-[var(--text)]">
                  Client ML-DSA-65 Key Hash Recorded ({pqWallet.pqLifecycleState})
                </p>
                <p className="mt-1 font-mono text-xs text-[var(--text-muted)] break-all">
                  key_data SHA-256: {pqWallet.publicKeyHash.slice(0, 32)}…
                </p>
              </div>
            ) : null}
          </div>
          <div>
            <button
              type="button"
              onClick={() => navigate('account')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-violet-500/35 bg-violet-500/10 px-3.5 py-2 text-xs font-semibold text-[var(--purple)] transition hover:bg-violet-500/15 cursor-pointer"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Open Interactive ML-DSA-65 Lab
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </section>
      </div>

      {/* Setup Checklist */}
      <OnboardingChecklist />

      {/* Saved Claim Drafts */}
      <section className="wb-card grid gap-4" aria-labelledby="saved-drafts-heading">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="saved-drafts-heading" className="text-sm font-bold tracking-tight text-[var(--text)]">
              Saved Claim Drafts ({drafts.length})
            </h2>
            <p className="text-xs text-[var(--text-muted)]">Create, reopen, rename, or delete saved claim templates.</p>
          </div>
          <button
            type="button"
            onClick={() => openInCompose('kyc')}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)] cursor-pointer"
          >
            New Claim in Compose
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {drafts.length === 0 ? (
          <div className="grid gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/50 p-5">
            <p className="text-xs font-semibold text-[var(--text)]">
              No saved drafts yet. Start from a Soroban attestation pattern:
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              {REAL_WORLD_PRESETS.map((preset) => {
                const Icon = PRESET_ICONS[preset.id];
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => openInCompose(preset.id)}
                    className="grid gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 text-left transition hover:border-[var(--accent)]/40 cursor-pointer"
                  >
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-text)]">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-bold text-[var(--text)]">{preset.label}</span>
                    <span className="text-xs leading-relaxed text-[var(--text-muted)]">{preset.story}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            <AnimatePresence initial={false}>
              {drafts.map((draft) => (
                <motion.div
                  key={draft.id}
                  layout
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.97, transition: { duration: DURATION.micro } }}
                  transition={{ duration: DURATION.fast, ease: EASE.outExpo }}
                  className="grid gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/50 p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    {editingDraftId === draft.id ? (
                      <div className="flex flex-1 items-center gap-1.5">
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          aria-label="Draft title"
                          className="wb-input text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => void handleSaveDraftTitle(draft)}
                          className="rounded-full bg-[var(--accent)] px-2.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
                        <h3 className="text-sm font-bold text-[var(--text)]">{draft.title}</h3>
                      </div>
                    )}
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Rename ${draft.title}`}
                        onClick={() => {
                          setEditingDraftId(draft.id);
                          setEditTitle(draft.title);
                        }}
                        className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface)] hover:text-[var(--text)] cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${draft.title}`}
                        onClick={() => void handleDeleteDraft(draft)}
                        className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bad-soft)] hover:text-[var(--bad)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5 font-mono text-xs text-[var(--text-muted)]">
                    <span className="rounded bg-[var(--surface)] px-2 py-0.5 border border-[var(--border)]">
                      {draft.claimTypeName}
                    </span>
                    <span className="rounded bg-[var(--surface)] px-2 py-0.5 border border-[var(--border)]">
                      {draft.subject}
                    </span>
                    <span className="rounded bg-[var(--surface)] px-2 py-0.5 border border-[var(--border)]">
                      {draft.replayMode}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-xs text-[var(--text-muted)]">
                      Updated {new Date(draft.updatedAt).toLocaleDateString()}
                    </span>
                    <button
                      type="button"
                      onClick={() => openDraftInCompose(draft)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[var(--surface)] border border-[var(--border-strong)] px-3 py-1 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]/40 hover:text-[var(--accent-text)] cursor-pointer"
                    >
                      Open in Compose
                      <ArrowRight className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </section>
    </div>
  );
}
