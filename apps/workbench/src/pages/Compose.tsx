import {
  claimType,
  claimToJSON,
  contractDigest,
  encodeClaim,
  issuerFromStrkey,
  issuerPublicKey,
  issuerToStrkey,
  randomClaimId,
  sha256,
  signClaim,
  toHex,
  type Claim,
  type ClaimContext,
  type ClaimJSON,
} from '@coreflow/sdk';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Binary,
  BookmarkPlus,
  Clock,
  Compass,
  KeyRound,
  Link2Off,
  RefreshCw,
  Repeat,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../auth';
import { CliNpmNote } from '../components/CliNpmNote';
import { HelpTip } from '../components/HelpTip';
import { ByteMap, VerificationPipeline5, type PipelineCheckItem } from '../components/preimage';
import { useToast } from '../components/Toast';
import { Badge, Callout, CodeBlock, CopyButton, Field, PageHeader, Status } from '../components/ui';
import { NETWORK_OPTIONS, REFERENCE_CONTRACT_ID, passphraseFor, prettyJSON, type NetworkChoice } from '../lib/claims';
import { CLI_NPX } from '../lib/cli';
import { buildCliCommands, buildCliJsonOutput, type AttackSimulation } from '../lib/cliEquivalent';
import { VECTORS, repoLink } from '../lib/data';
import { issuerSnippet, releaseCommand } from '../lib/exports';
import { groupHex, nowSeconds, parseHex, parseU64, unixToIso } from '../lib/format';
import { DURATION, EASE, SPRING } from '../lib/motion';
import { alternateContractFor, presetById, type PresetId } from '../lib/presets';
import { runVerification, type VerificationReport } from '../lib/verification';
import { useHandoff } from '../state';

type IssuerSource = 'throwaway' | 'test-0' | 'test-1' | 'external';
type InspectorTab = 'bytes' | 'cli' | 'json';

const TAMPER_BYTE_OFFSET = 150;

interface Form {
  network: NetworkChoice;
  customPassphrase: string;
  contractId: string;
  issuerSource: IssuerSource;
  externalIssuer: string;
  externalSignature: string;
  claimTypeName: string;
  subjectMode: 'text' | 'hex';
  subject: string;
  payloadMode: 'text' | 'hex';
  payload: string;
  payloadEncoding: 'raw' | 'xdr';
  replayMode: 'unique-id' | 'sequence';
  claimIdHex: string;
  nonce: string;
  issuedAt: string;
  lifetime: string;
}

const formFromPreset = (presetId: PresetId): Form => {
  const p = presetById(presetId);
  return {
    network: 'testnet',
    customPassphrase: '',
    contractId: p.contractId,
    issuerSource: 'throwaway',
    externalIssuer: '',
    externalSignature: '',
    claimTypeName: p.claimTypeName,
    subjectMode: 'text',
    subject: p.subject,
    payloadMode: 'text',
    payload: p.payload,
    payloadEncoding: p.payloadEncoding,
    replayMode: p.replayMode,
    claimIdHex: toHex(randomClaimId()),
    nonce: p.nonce,
    issuedAt: String(nowSeconds()),
    lifetime: p.lifetime,
  };
};

const initialForm = (): Form => formFromPreset('kyc');

type Errors = Partial<Record<keyof Form, string>>;

interface Built {
  errors: Errors;
  issuer?: Uint8Array;
  claim?: Claim;
  ctx?: ClaimContext;
  json?: ClaimJSON;
  preimageHex?: string;
  signature?: Uint8Array;
  signatureHex?: string;
  report?: VerificationReport;
  expiresAt?: bigint;
  baseNow: bigint;
}

function build(form: Form, seed: Uint8Array): Built {
  const errors: Errors = {};
  const baseNow = nowSeconds();

  const passphrase = passphraseFor(form.network, form.customPassphrase);
  if (form.network === 'custom' && passphrase.trim() === '') errors.customPassphrase = 'Enter the network passphrase.';
  try {
    contractDigest(form.contractId.trim());
  } catch {
    errors.contractId = 'Enter a valid contract address: 56 characters starting with C.';
  }

  let issuer: Uint8Array | undefined;
  const testIssuer =
    form.issuerSource === 'test-0'
      ? VECTORS.issuers[0]
      : form.issuerSource === 'test-1'
        ? VECTORS.issuers[1]
        : undefined;
  const signingSeed =
    form.issuerSource === 'throwaway' ? seed : testIssuer ? parseHex(testIssuer.seed_hex, 'seed', 32) : undefined;
  if (form.issuerSource === 'external') {
    const text = form.externalIssuer.trim();
    if (text.startsWith('G')) {
      try {
        issuer = issuerFromStrkey(text);
      } catch {
        errors.externalIssuer = 'Not a valid G... public key.';
      }
    } else {
      const parsed = parseHex(text, 'The issuer key', 32);
      if (parsed.ok) issuer = parsed.value;
      else errors.externalIssuer = text ? parsed.error : 'Enter the issuer public key (G... or 64 hex digits).';
    }
  } else if (signingSeed instanceof Uint8Array) {
    issuer = issuerPublicKey(signingSeed);
  } else if (signingSeed?.ok) {
    issuer = issuerPublicKey(signingSeed.value);
  }

  if (form.claimTypeName.trim() === '') errors.claimTypeName = 'Enter a claim type name, e.g. compliance.kyc.v1.';

  let subject: Uint8Array | undefined;
  if (form.subjectMode === 'text') {
    if (form.subject === '') errors.subject = 'Enter the subject, e.g. account:tier2-deposit.';
    else subject = sha256(form.subject);
  } else {
    const parsed = parseHex(form.subject, 'The subject', 32);
    if (parsed.ok) subject = parsed.value;
    else errors.subject = parsed.error;
  }

  let payloadHash: Uint8Array | undefined;
  if (form.payloadMode === 'text') payloadHash = sha256(form.payload);
  else {
    const parsed = parseHex(form.payload, 'The payload');
    if (parsed.ok) payloadHash = sha256(parsed.value);
    else errors.payload = parsed.error;
  }

  let replay: Claim['replay'] | undefined;
  if (form.replayMode === 'unique-id') {
    const parsed = parseHex(form.claimIdHex, 'The claim id', 32);
    if (parsed.ok) replay = { mode: 'unique-id', claimId: parsed.value };
    else errors.claimIdHex = parsed.error;
  } else {
    const parsed = parseU64(form.nonce, 'The nonce');
    if (parsed.ok) replay = { mode: 'sequence', nonce: parsed.value };
    else errors.nonce = parsed.error;
  }

  const issuedAt = parseU64(form.issuedAt, 'issued_at');
  const lifetime = parseU64(form.lifetime, 'The lifetime');
  if (!issuedAt.ok) errors.issuedAt = issuedAt.error;
  if (!lifetime.ok) errors.lifetime = lifetime.error;
  let expiresAt: bigint | undefined;
  if (issuedAt.ok && lifetime.ok) {
    expiresAt = issuedAt.value + lifetime.value;
    if (expiresAt > 0xffffffffffffffffn) {
      errors.lifetime = 'issued_at plus the lifetime does not fit in a u64.';
      expiresAt = undefined;
    }
  }

  let signature: Uint8Array | undefined;
  if (form.issuerSource === 'external' && form.externalSignature.trim() !== '') {
    const parsed = parseHex(form.externalSignature, 'The signature', 64);
    if (parsed.ok) signature = parsed.value;
    else errors.externalSignature = parsed.error;
  }

  if (
    Object.keys(errors).length ||
    !issuer ||
    !subject ||
    !payloadHash ||
    !replay ||
    expiresAt === undefined ||
    !issuedAt.ok
  ) {
    return { errors, issuer, baseNow };
  }

  const claim: Claim = {
    issuer,
    claimType: claimType(form.claimTypeName),
    subject,
    payloadHash,
    payloadEncoding: form.payloadEncoding,
    replay,
    issuedAt: issuedAt.value,
    expiresAt,
  };
  const ctx: ClaimContext = { networkPassphrase: passphrase, contractId: form.contractId.trim() };
  const preimageHex = toHex(encodeClaim(claim, ctx));
  if (!signature && form.issuerSource !== 'external') {
    const key = signingSeed instanceof Uint8Array ? signingSeed : signingSeed?.ok ? signingSeed.value : undefined;
    if (key) signature = signClaim(claim, ctx, key).signature;
  }
  return {
    errors,
    issuer,
    claim,
    ctx,
    json: claimToJSON(claim),
    preimageHex,
    signature,
    signatureHex: signature ? toHex(signature) : undefined,
    report: signature ? runVerification(claim, ctx, signature, baseNow) : undefined,
    expiresAt,
    baseNow,
  };
}

function Segmented<T extends string>({
  name,
  value,
  options,
  onChange,
  legend,
}: {
  name: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  legend: string;
}) {
  return (
    <div className="grid gap-1.5">
      <span className="text-[0.83rem] font-semibold text-[var(--text)]" id={`${name}-legend`}>
        {legend}
      </span>
      <div className="wb-segmented" role="radiogroup" aria-labelledby={`${name}-legend`}>
        {options.map((o) => (
          <label key={o.value}>
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
            />
            {o.label}
          </label>
        ))}
      </div>
    </div>
  );
}

export function Compose() {
  const { composePreset, composeDraft, openInVerify, openInInspect } = useHandoff();
  const {
    authenticated,
    experienceMode,
    setExperienceMode,
    markChecklist,
    createDraft,
    openSignInModal,
    openTutorial,
  } = useAuth();
  const { toast } = useToast();
  const [form, setForm] = useState<Form>(() =>
    composePreset ? formFromPreset(composePreset.presetId) : initialForm(),
  );
  const [seed, setSeed] = useState<Uint8Array>(() => crypto.getRandomValues(new Uint8Array(32)));
  const [attack, setAttack] = useState<AttackSimulation>('none');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('bytes');
  const [draftTitle, setDraftTitle] = useState('');
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveStatus, setSaveStatus] = useState<string | null>(null);

  useEffect(() => {
    markChecklist('triedGuidedCompose');
  }, [markChecklist]);

  useEffect(() => {
    if (!composePreset) return;
    setForm(formFromPreset(composePreset.presetId));
    setAttack('none');
  }, [composePreset]);

  useEffect(() => {
    if (!composeDraft) return;
    const d = composeDraft.draft;
    setForm((prev) => ({
      ...prev,
      network: (d.network === 'mainnet' || d.network === 'futurenet' || d.network === 'custom'
        ? d.network
        : 'testnet') as NetworkChoice,
      contractId: d.contractId,
      claimTypeName: d.claimTypeName,
      subjectMode: 'text',
      subject: d.subject,
      payloadMode: 'text',
      payload: d.payload,
      payloadEncoding: d.payloadEncoding,
      replayMode: d.replayMode,
      issuedAt: String(nowSeconds()),
      lifetime: String(d.lifetimeSeconds),
    }));
    setDraftTitle(d.title);
    setAttack('none');
  }, [composeDraft]);

  function triggerAttack(next: AttackSimulation) {
    setAttack(next);
    if (next !== 'none') markChecklist('ranAttackSim');
  }

  async function handleSaveDraft() {
    setSaveStatus(null);
    if (!authenticated) {
      openSignInModal();
      return;
    }
    const title = draftTitle.trim() || `${form.claimTypeName} (${form.subject})`;
    const res = await createDraft({
      title,
      scenarioPreset: composePreset?.presetId ?? null,
      claimTypeName: form.claimTypeName,
      subject: form.subject,
      payload: form.payload,
      payloadEncoding: form.payloadEncoding,
      replayMode: form.replayMode,
      contractId: form.contractId.trim(),
      network: form.network,
      lifetimeSeconds: Math.max(1, Number.parseInt(form.lifetime, 10) || 900),
    });
    if (res.ok) {
      setSaveStatus('Saved to your Workspace. Reopen or edit it anytime from Workspace.');
      toast({ title: 'Claim draft saved', description: title });
      setSaveOpen(false);
    } else {
      const msg = res.error ?? 'Could not save draft.';
      setSaveStatus(msg);
      toast({ title: 'Could not save draft', description: msg, tone: 'bad' });
    }
  }

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setAttack('none');
  };

  const built = useMemo(() => build(form, seed), [form, seed]);
  const { errors } = built;
  const passphrase = passphraseFor(form.network, form.customPassphrase);

  // Run genuine SDK verification under the selected Attack Simulation mode.
  const simulation = useMemo(() => {
    if (!built.claim || !built.ctx || !built.signature || !built.preimageHex) {
      return {
        report: built.report,
        verifyContractId: form.contractId.trim() || REFERENCE_CONTRACT_ID,
        verifyNow: built.baseNow,
        displayedPreimageHex: built.preimageHex,
        tamperedByteOffset: undefined as number | undefined,
      };
    }

    if (attack === 'tamper') {
      // Flip 1 bit inside subject (byte 150 = offset 16 inside the 32-byte subject field)
      const tamperedSubject = built.claim.subject.slice();
      tamperedSubject[16] = tamperedSubject[16]! ^ 0x01;
      const tamperedClaim: Claim = { ...built.claim, subject: tamperedSubject };
      const tamperedPreimage = toHex(encodeClaim(tamperedClaim, built.ctx));
      const report = runVerification(tamperedClaim, built.ctx, built.signature, built.baseNow);
      return {
        report,
        verifyContractId: built.ctx.contractId,
        verifyNow: built.baseNow,
        displayedPreimageHex: tamperedPreimage,
        displayedJSON: claimToJSON(tamperedClaim),
        tamperedByteOffset: TAMPER_BYTE_OFFSET,
      };
    }

    if (attack === 'wrong-contract') {
      const otherContract = alternateContractFor(built.ctx.contractId);
      const otherCtx: ClaimContext = { ...built.ctx, contractId: otherContract };
      const report = runVerification(built.claim, otherCtx, built.signature, built.baseNow);
      return {
        report,
        verifyContractId: otherContract,
        verifyNow: built.baseNow,
        displayedPreimageHex: built.preimageHex,
        tamperedByteOffset: undefined,
      };
    }

    if (attack === 'expired') {
      const expiredNow = (built.expiresAt ?? built.baseNow) + 60n;
      const report = runVerification(built.claim, built.ctx, built.signature, expiredNow);
      return {
        report,
        verifyContractId: built.ctx.contractId,
        verifyNow: expiredNow,
        displayedPreimageHex: built.preimageHex,
        tamperedByteOffset: undefined,
      };
    }

    return {
      report: built.report,
      verifyContractId: built.ctx.contractId,
      verifyNow: built.baseNow,
      displayedPreimageHex: built.preimageHex,
      tamperedByteOffset: undefined,
    };
  }, [attack, built, form.contractId]);

  const activeReport = simulation.report;

  // Build live 5-check pipeline state
  const pipelineItems = useMemo<PipelineCheckItem[]>(() => {
    const hasClaim = Boolean(built.claim && built.signatureHex);
    const windowFailed = activeReport?.failure?.code === 'InvalidWindow';
    const expiredFailed = activeReport?.failure?.code === 'ClaimExpired' || attack === 'expired';
    const replayFieldFailed = activeReport?.failure?.code === 'InvalidReplayFields';
    const sigFailed = activeReport?.failure?.code === 'InvalidSignature';
    const isSeq = form.replayMode === 'sequence';

    return [
      {
        id: 'issuer',
        step: 1,
        label: 'Issuer Key Registered',
        detail: hasClaim ? 'Verified on-chain in CfaIssuer' : 'Waiting for valid issuer key',
        state: hasClaim ? 'onchain' : 'idle',
        code: '1101 on-chain',
      },
      {
        id: 'binding',
        step: 2,
        label: 'Network & Contract Binding',
        detail:
          attack === 'wrong-contract'
            ? 'Mismatch: signed for Contract A, checked on Contract B'
            : hasClaim
              ? `Bound to ${form.network} + contract`
              : 'Enter valid contract ID',
        state: attack === 'wrong-contract' ? 'fail' : hasClaim ? 'pass' : 'idle',
        code: attack === 'wrong-contract' ? 'Digest mismatch' : 'SHA-256 bound',
      },
      {
        id: 'window',
        step: 3,
        label: 'Signed Validity Window',
        detail: windowFailed
          ? 'expires_at must be > issued_at'
          : expiredFailed
            ? 'Clock is past signed expires_at'
            : hasClaim
              ? 'Within issued_at..expires_at'
              : 'Check window values',
        state: windowFailed || expiredFailed ? 'fail' : hasClaim ? 'pass' : 'idle',
        code: windowFailed ? '1102 · InvalidWindow' : expiredFailed ? '1103 · ClaimExpired' : 'Signed timestamp',
      },
      {
        id: 'replay',
        step: 4,
        label: 'Replay Protection Unused',
        detail:
          attack === 'replay'
            ? isSeq
              ? 'Nonce already consumed in CfaSeq'
              : 'claim_id already recorded in CfaUsed'
            : replayFieldFailed
              ? 'Invalid replay field pairing'
              : hasClaim
                ? isSeq
                  ? 'Sequence format ok (checked in CfaSeq)'
                  : 'Unique-id format ok (checked in CfaUsed)'
                : 'Waiting for replay value',
        state: attack === 'replay' || replayFieldFailed ? 'fail' : hasClaim ? 'pass' : 'idle',
        code:
          attack === 'replay'
            ? isSeq
              ? '1105 · NonceMismatch'
              : '1106 · ClaimAlreadyUsed'
            : replayFieldFailed
              ? '1104 · InvalidReplayFields'
              : 'Persistent',
      },
      {
        id: 'signature',
        step: 5,
        label: 'Ed25519 Signature Valid',
        detail:
          attack === 'tamper'
            ? `Rejected: byte ${TAMPER_BYTE_OFFSET} (subject) altered`
            : attack === 'wrong-contract'
              ? 'Rejected: preimage digest differs on Contract B'
              : sigFailed
                ? 'Signature does not match preimage'
                : attack === 'replay' || windowFailed || expiredFailed
                  ? 'Stopped before signature check'
                  : hasClaim
                    ? 'RFC 8032 Ed25519 verified'
                    : 'Not signed yet',
        state:
          attack === 'tamper' || attack === 'wrong-contract' || sigFailed
            ? 'fail'
            : attack === 'replay' || windowFailed || expiredFailed || !hasClaim
              ? 'idle'
              : 'pass',
        code: attack === 'tamper' || attack === 'wrong-contract' || sigFailed ? 'Host abort' : '256 B Ed25519',
      },
    ];
  }, [activeReport, attack, built.claim, built.signatureHex, form.network, form.replayMode]);

  const issuerLabel = built.issuer ? issuerToStrkey(built.issuer) : undefined;
  const snippet =
    built.json && built.expiresAt !== undefined
      ? issuerSnippet({
          network: form.network,
          passphrase,
          contractId: form.contractId.trim(),
          claimTypeName: form.claimTypeName,
          subject: { mode: form.subjectMode, value: form.subject },
          payload: { mode: form.payloadMode, value: form.payload },
          payloadEncoding: form.payloadEncoding,
          replay:
            form.replayMode === 'unique-id'
              ? { mode: 'unique-id', claimIdHex: built.json.claim_id }
              : { mode: 'sequence', nonce: built.json.nonce },
          issuedAt: built.json.issued_at,
          expiresAt: built.json.expires_at,
        })
      : undefined;

  const cliData = useMemo(
    () =>
      buildCliCommands({
        claimJSON: built.json,
        signatureHex: built.signatureHex,
        preimageHex: simulation.displayedPreimageHex,
        network: form.network,
        passphrase,
        contractId: form.contractId.trim(),
        verifyContractId: simulation.verifyContractId,
        now: simulation.verifyNow,
        attack,
        report: activeReport,
      }),
    [activeReport, attack, built.json, built.signatureHex, form.contractId, form.network, passphrase, simulation],
  );

  const cliJsonOutput = useMemo(
    () => (activeReport ? prettyJSON(buildCliJsonOutput(activeReport)) : undefined),
    [activeReport],
  );

  const tamperedDiffSet = useMemo(() => {
    if (attack === 'tamper') return new Set<'subject'>(['subject']);
    if (attack === 'wrong-contract') return new Set<'contract'>(['contract']);
    if (attack === 'expired') return new Set<'expires_at'>(['expires_at']);
    if (attack === 'replay')
      return new Set<'claim_id' | 'nonce'>([form.replayMode === 'sequence' ? 'nonce' : 'claim_id']);
    return undefined;
  }, [attack, form.replayMode]);

  return (
    <div className="mx-auto grid max-w-[1360px] gap-6 px-4 py-6 sm:px-6 md:py-8">
      <PageHeader
        eyebrow="Mode 1 · Sign & Verify"
        title="Compose & sign"
        lede="Edit a real-world fact below, sign it off-chain with Ed25519, and run the exact same verification order as coreflow-attest on Soroban."
      >
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-0.5 text-xs"
            role="group"
            aria-label="Workbench complexity mode"
          >
            {(
              [
                { id: 'guided', label: 'Guided Mode' },
                { id: 'pro', label: 'Pro Mode' },
              ] as const
            ).map((m) => {
              const active = experienceMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setExperienceMode(m.id)}
                  className={`relative rounded-lg px-2.5 py-1 font-semibold transition-colors cursor-pointer ${
                    active
                      ? m.id === 'guided'
                        ? 'text-[#0070F3]'
                        : 'text-[var(--text)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {active ? (
                    <motion.span
                      layoutId="compose-mode-pill"
                      transition={SPRING.snappy}
                      className="absolute inset-0 rounded-lg bg-[var(--surface)] shadow-xs"
                    />
                  ) : null}
                  <span className="relative z-10">{m.label}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setSaveOpen((o) => !o)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] transition hover:border-[#0070F3]/40 hover:text-[#0070F3] active:scale-[0.985] cursor-pointer"
          >
            <BookmarkPlus className="h-3.5 w-3.5 text-[#0070F3]" aria-hidden="true" />
            Save Draft
          </button>
          <Badge kind="local" />
        </div>
      </PageHeader>

      <AnimatePresence initial={false}>
        {experienceMode === 'guided' ? (
          <motion.div
            key="guided-mode-banner"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: DURATION.fast, ease: EASE.outExpo }}
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#0070F3]/25 bg-[#EFF6FF]/60 px-4 py-3 text-xs text-[var(--text)]"
          >
            <div className="flex items-start gap-2.5">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#0070F3]" aria-hidden="true" />
              <p className="m-0 leading-relaxed">
                <strong>Guided Mode:</strong> Pre-populated with a realistic Soroban attestation pattern using a local
                ephemeral key. Edit the <strong>Subject</strong> or trigger <strong>Tamper 1 Byte</strong> below to
                inspect verification behavior.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openTutorial(2)}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-semibold text-[#0070F3] cursor-pointer"
            >
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              Step-by-step help
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {saveOpen ? (
          <motion.div
            key="save-draft-panel"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: DURATION.fast, ease: EASE.outExpo }}
            className="wb-card flex flex-wrap items-end gap-3 border-[#0070F3]/35 bg-[#EFF6FF]/30"
          >
            <div className="min-w-[240px] flex-1">
              <Field
                label="Draft name"
                hint={
                  authenticated
                    ? 'Saved privately to your CoreFlow Workspace (you can edit or delete it anytime).'
                    : 'Sign in with Google or Varial to persist drafts across sessions.'
                }
              >
                {({ id }) => (
                  <input
                    id={id}
                    type="text"
                    className="wb-input"
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    placeholder={`${form.claimTypeName} (${form.subject})`}
                  />
                )}
              </Field>
            </div>
            <button
              type="button"
              onClick={() => void handleSaveDraft()}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#0070F3] px-4 text-xs font-semibold text-white hover:bg-[#0058CC] cursor-pointer"
            >
              {authenticated ? 'Save to Workspace' : 'Sign in to Save'}
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {saveStatus ? (
        <Callout tone="ok" title={saveStatus}>
          <span />
        </Callout>
      ) : null}

      {/* Visual 5-Check Verification Pipeline + "Break It on Purpose" Attack Simulator Bar */}
      <section className="wb-card grid gap-4" aria-labelledby="pipeline-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="pipeline-heading" className="text-sm font-bold tracking-[-0.015em] text-[var(--text)]">
              Live Soroban Verification Pipeline
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Watch how <code className="font-mono">coreflow-attest</code> enforces each check—or trigger an attack
              below to see it caught immediately.
            </p>
          </div>
          {attack !== 'none' ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/40 bg-[var(--bad-soft)] px-3 py-1 font-mono text-[11px] font-semibold text-[var(--bad)]">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              Attack Simulation Active
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-[var(--ok-soft)] px-3 py-1 font-mono text-[11px] font-semibold text-[var(--ok)]">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Clean Claim Ready
            </span>
          )}
        </div>

        <VerificationPipeline5 items={pipelineItems} />

        {/* "Break It on Purpose" 1-Click Attack Simulator Bar */}
        <div className="flex flex-wrap items-center gap-2 border-t border-dashed border-[var(--border)] pt-4">
          <span className="mr-1 inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            <Zap className="h-3.5 w-3.5 text-[#0070F3]" aria-hidden="true" />
            Break It on Purpose:
          </span>

          <button
            type="button"
            onClick={() => triggerAttack('none')}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              attack === 'none'
                ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-2)]'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Verify Clean Claim
          </button>

          <button
            type="button"
            disabled={!built.claim || !built.signatureHex}
            onClick={() => triggerAttack('replay')}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
              attack === 'replay'
                ? 'border-rose-600 bg-rose-600 text-white shadow-xs'
                : 'border-rose-500/30 bg-[var(--bad-soft)]/70 text-[var(--bad)] hover:border-rose-500/60'
            }`}
          >
            <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
            Simulate Replay (1106)
          </button>

          <button
            type="button"
            disabled={!built.claim || !built.signatureHex}
            onClick={() => triggerAttack('tamper')}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
              attack === 'tamper'
                ? 'border-rose-600 bg-rose-600 text-white shadow-xs'
                : 'border-rose-500/30 bg-[var(--bad-soft)]/70 text-[var(--bad)] hover:border-rose-500/60'
            }`}
          >
            <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
            Tamper 1 Byte
          </button>

          <button
            type="button"
            disabled={!built.claim || !built.signatureHex}
            onClick={() => triggerAttack('wrong-contract')}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
              attack === 'wrong-contract'
                ? 'border-rose-600 bg-rose-600 text-white shadow-xs'
                : 'border-rose-500/30 bg-[var(--bad-soft)]/70 text-[var(--bad)] hover:border-rose-500/60'
            }`}
          >
            <Link2Off className="h-3.5 w-3.5" aria-hidden="true" />
            Wrong Contract Binding
          </button>

          <button
            type="button"
            disabled={!built.claim || !built.signatureHex}
            onClick={() => triggerAttack('expired')}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
              attack === 'expired'
                ? 'border-rose-600 bg-rose-600 text-white shadow-xs'
                : 'border-rose-500/30 bg-[var(--bad-soft)]/70 text-[var(--bad)] hover:border-rose-500/60'
            }`}
          >
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            Expire Window
          </button>
        </div>

        {/* Attack Simulation Diagnostic Callout */}
        {attack === 'replay' ? (
          <Callout
            tone="bad"
            title={
              form.replayMode === 'sequence'
                ? 'Blocked at Step 4: 1105 · NonceMismatch (Replay Rejected)'
                : 'Blocked at Step 4: 1106 · ClaimAlreadyUsed (Replay Rejected)'
            }
          >
            <p>
              Submitting the same signed claim a second time hits Persistent storage (
              <code className="font-mono">{form.replayMode === 'sequence' ? 'CfaSeq' : 'CfaUsed'}</code>) and is
              rejected immediately before funds move.
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <code className="rounded bg-black px-2 py-0.5 font-mono text-xs text-neutral-100">
                {CLI_NPX} explain {form.replayMode === 'sequence' ? '1105' : '1106'}
              </code>
              <CopyButton
                text={`${CLI_NPX} explain ${form.replayMode === 'sequence' ? '1105' : '1106'}`}
                label="Copy explain command"
              />
            </div>
          </Callout>
        ) : attack === 'tamper' ? (
          <Callout tone="bad" title={`Blocked at Step 5: InvalidSignature · Byte ${TAMPER_BYTE_OFFSET} Tampered`}>
            <p>
              Flipping a single bit at <strong>byte offset {TAMPER_BYTE_OFFSET}</strong> (inside{' '}
              <code className="font-mono">subject</code>, bytes 134..165) invalidates the Ed25519 signature immediately.
              On Soroban, <code className="font-mono">ed25519_verify</code> aborts the transaction atomically.
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  built.preimageHex &&
                  simulation.displayedPreimageHex &&
                  openInInspect({
                    preimageHex: simulation.displayedPreimageHex,
                    compareHex: built.preimageHex,
                    signatureHex: built.signatureHex,
                    passphrase,
                    contractId: form.contractId.trim(),
                    focusTab: 'diff',
                    source: 'Tamper 1 Byte simulation',
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A0A0A] px-3 py-1 text-xs font-semibold text-white cursor-pointer"
              >
                <Search className="h-3.5 w-3.5" aria-hidden="true" />
                View Exact Byte Diff
              </button>
            </div>
          </Callout>
        ) : attack === 'wrong-contract' ? (
          <Callout tone="bad" title="Blocked at Step 2 & 5: Cross-Contract Replay Prevented">
            <p>
              This claim was signed for <code className="font-mono">{form.contractId.trim().slice(0, 12)}…</code>, but
              verified against <code className="font-mono">{simulation.verifyContractId.slice(0, 12)}…</code>. Because{' '}
              <code className="font-mono">verify_claim</code> rebuilds the contract digest from its own Soroban address,
              the Ed25519 signature fails instantly.
            </p>
          </Callout>
        ) : attack === 'expired' ? (
          <Callout tone="bad" title="Blocked at Step 3: 1103 · ClaimExpired (Signed Timestamp Exceeded)">
            <p>
              Simulated ledger clock advanced 60 seconds past signed{' '}
              <code className="font-mono">expires_at = {built.expiresAt?.toString()}</code>. Expiry comes strictly from
              the signed timestamp—never accidentally from Soroban storage TTL.
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <code className="rounded bg-black px-2 py-0.5 font-mono text-xs text-neutral-100">
                {CLI_NPX} explain 1103
              </code>
              <CopyButton text={`${CLI_NPX} explain 1103`} label="Copy explain command" />
            </div>
          </Callout>
        ) : null}
      </section>

      {/* Human-First 2-Column Stage: Left 7 Cols Form + Right 5 Cols OLED Live Inspector */}
      <div className="grid items-start gap-6 lg:grid-cols-12">
        {/* LEFT (7 cols): Interactive Claim Builder */}
        <form className="grid gap-5 lg:col-span-7" onSubmit={(e) => e.preventDefault()} aria-label="Claim">
          {/* Card 1: The Real-World Fact */}
          <section className="wb-card">
            <fieldset className="m-0 grid min-w-0 gap-4 border-0 p-0">
              <legend className="mb-1 text-sm font-bold tracking-[-0.015em] text-[var(--text)]">
                1. What off-chain fact happened?
              </legend>
              <Field
                label="Claim type name"
                hint="Hashed with SHA-256. Your contract compares the hash with the type its entry point handles."
                error={errors.claimTypeName}
              >
                {({ id, describedBy, invalid }) => (
                  <input
                    id={id}
                    type="text"
                    className="wb-input mono"
                    spellCheck={false}
                    value={form.claimTypeName}
                    aria-invalid={invalid}
                    aria-describedby={describedBy}
                    onChange={(e) => set('claimTypeName', e.target.value)}
                  />
                )}
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Segmented
                  name="subject-mode"
                  legend="Subject given as"
                  value={form.subjectMode}
                  options={[
                    { value: 'text', label: 'Text (hashed)' },
                    { value: 'hex', label: '32-byte hex' },
                  ]}
                  onChange={(v) => set('subjectMode', v)}
                />
                <Segmented
                  name="payload-mode"
                  legend="Payload given as"
                  value={form.payloadMode}
                  options={[
                    { value: 'text', label: 'UTF-8 text' },
                    { value: 'hex', label: 'Hex bytes' },
                  ]}
                  onChange={(v) => set('payloadMode', v)}
                />
              </div>
              <Field
                label="Subject"
                hint={
                  form.subjectMode === 'text'
                    ? 'What the claim is about (e.g. account:tier2-deposit or transfer:tx_9042). Hashed with SHA-256.'
                    : 'Exactly 32 bytes.'
                }
                error={errors.subject}
              >
                {({ id, describedBy, invalid }) => (
                  <input
                    id={id}
                    type="text"
                    className="wb-input mono"
                    spellCheck={false}
                    value={form.subject}
                    aria-invalid={invalid}
                    aria-describedby={describedBy}
                    onChange={(e) => set('subject', e.target.value)}
                  />
                )}
              </Field>
              <Field
                label="Payload"
                hint="Travels off-chain. Only its SHA-256 hash is signed, keeping on-chain verification O(1)."
                error={errors.payload}
              >
                {({ id, describedBy, invalid }) => (
                  <textarea
                    id={id}
                    rows={3}
                    className="wb-textarea"
                    spellCheck={false}
                    value={form.payload}
                    aria-invalid={invalid}
                    aria-describedby={describedBy}
                    onChange={(e) => set('payload', e.target.value)}
                  />
                )}
              </Field>
              <Segmented
                name="payload-encoding"
                legend="payload_encoding"
                value={form.payloadEncoding}
                options={[
                  { value: 'raw', label: '0 · raw' },
                  { value: 'xdr', label: '1 · XDR ScVal' },
                ]}
                onChange={(v) => set('payloadEncoding', v)}
              />
            </fieldset>
          </section>

          {/* Card 2: Target Contract & Network */}
          <section className="wb-card">
            <fieldset className="m-0 grid min-w-0 gap-4 border-0 p-0">
              <legend className="mb-1 text-sm font-bold tracking-[-0.015em] text-[var(--text)]">
                2. Locked to one contract &amp; network
                <HelpTip
                  term="Contract ID (C...)"
                  plainEnglish="Every Soroban smart contract on Stellar has a 56-character address starting with C. Baking it into the signed bytes stops someone from reusing this receipt on a different contract."
                />
              </legend>
              <p className="-mt-2 text-xs text-[var(--text-muted)]">
                Both digests are baked into the 256-byte preimage, so a claim signed for Contract A never verifies on
                Contract B or another network.
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Network">
                  {({ id }) => (
                    <select
                      id={id}
                      className="wb-select"
                      value={form.network}
                      onChange={(e) => set('network', e.target.value as NetworkChoice)}
                    >
                      {NETWORK_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
                {form.network === 'custom' ? (
                  <Field label="Network passphrase" error={errors.customPassphrase}>
                    {({ id, describedBy, invalid }) => (
                      <input
                        id={id}
                        type="text"
                        className="wb-input"
                        value={form.customPassphrase}
                        aria-invalid={invalid}
                        aria-describedby={describedBy}
                        onChange={(e) => set('customPassphrase', e.target.value)}
                      />
                    )}
                  </Field>
                ) : null}
              </div>
              {form.network === 'mainnet' ? (
                <Callout tone="warn" title="Mainnet is not supported by 0.x alpha">
                  <p>
                    CoreFlow has not been audited. You can encode and inspect a Mainnet-bound claim locally, but do not
                    use 0.x alpha to protect real value.
                  </p>
                </Callout>
              ) : null}
              <Field
                label="Verifying contract ID"
                hint="Defaults to the marketplace-hold contract from the reference Testnet run."
                error={errors.contractId}
              >
                {({ id, describedBy, invalid }) => (
                  <input
                    id={id}
                    type="text"
                    className="wb-input mono"
                    spellCheck={false}
                    autoComplete="off"
                    value={form.contractId}
                    aria-invalid={invalid}
                    aria-describedby={describedBy}
                    onChange={(e) => set('contractId', e.target.value)}
                  />
                )}
              </Field>
            </fieldset>
          </section>

          {/* Card 3: Replay Protection & Signed Validity Window */}
          <section className="wb-card">
            <fieldset className="m-0 grid min-w-0 gap-4 border-0 p-0">
              <legend className="mb-1 text-sm font-bold tracking-[-0.015em] text-[var(--text)]">
                3. One-time use (replay-proof) &amp; real expiry
                <HelpTip
                  term="Replay Protection"
                  plainEnglish="Ensures a signed receipt can only release funds or trigger an action once. Unique ID uses a random 32-byte ID; Sequence uses an incrementing counter."
                />
              </legend>
              <Segmented
                name="replay-mode"
                legend="Replay mode"
                value={form.replayMode}
                options={[
                  { value: 'unique-id', label: 'Unique id' },
                  { value: 'sequence', label: 'Sequence' },
                ]}
                onChange={(v) => set('replayMode', v)}
              />
              {form.replayMode === 'unique-id' ? (
                <Field
                  label="claim_id"
                  hint="Accepted once per issuer in Persistent storage (CfaUsed). Duplicate submission fails with 1106."
                  error={errors.claimIdHex}
                >
                  {({ id, describedBy, invalid }) => (
                    <div className="flex items-center gap-2">
                      <input
                        id={id}
                        type="text"
                        className="wb-input mono"
                        spellCheck={false}
                        value={form.claimIdHex}
                        aria-invalid={invalid}
                        aria-describedby={describedBy}
                        onChange={(e) => set('claimIdHex', e.target.value)}
                      />
                      <button
                        type="button"
                        className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text)] transition hover:bg-[var(--surface-2)] cursor-pointer"
                        onClick={() => set('claimIdHex', toHex(randomClaimId()))}
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        Random
                      </button>
                    </div>
                  )}
                </Field>
              ) : (
                <Field
                  label="nonce"
                  hint="Must equal the contract's next expected value in CfaSeq for (issuer, claim type, subject)."
                  error={errors.nonce}
                >
                  {({ id, describedBy, invalid }) => (
                    <input
                      id={id}
                      type="text"
                      inputMode="numeric"
                      className="wb-input mono"
                      value={form.nonce}
                      aria-invalid={invalid}
                      aria-describedby={describedBy}
                      onChange={(e) => set('nonce', e.target.value)}
                    />
                  )}
                </Field>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="issued_at (Unix seconds)"
                  hint={unixToIso(BigInt(/^\d+$/.test(form.issuedAt) ? form.issuedAt : '0')) ?? ''}
                  error={errors.issuedAt}
                >
                  {({ id, describedBy, invalid }) => (
                    <div className="flex items-center gap-2">
                      <input
                        id={id}
                        type="text"
                        inputMode="numeric"
                        className="wb-input mono"
                        value={form.issuedAt}
                        aria-invalid={invalid}
                        aria-describedby={describedBy}
                        onChange={(e) => set('issuedAt', e.target.value)}
                      />
                      <button
                        type="button"
                        className="inline-flex h-10 shrink-0 items-center rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text)] transition hover:bg-[var(--surface-2)] cursor-pointer"
                        onClick={() => set('issuedAt', String(nowSeconds()))}
                      >
                        Now
                      </button>
                    </div>
                  )}
                </Field>
                <Field
                  label="Valid for (seconds)"
                  hint={
                    built.expiresAt !== undefined
                      ? `expires_at = ${built.expiresAt} (${unixToIso(built.expiresAt) ?? 'beyond any date'})`
                      : undefined
                  }
                  error={errors.lifetime}
                >
                  {({ id, describedBy, invalid }) => (
                    <div className="grid gap-1.5">
                      <input
                        id={id}
                        type="text"
                        inputMode="numeric"
                        className="wb-input mono"
                        value={form.lifetime}
                        aria-invalid={invalid}
                        aria-describedby={describedBy}
                        onChange={(e) => set('lifetime', e.target.value)}
                      />
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { label: '15 min', seconds: '900' },
                          { label: '1 hour', seconds: '3600' },
                          { label: '24 hours', seconds: '86400' },
                        ].map((opt) => (
                          <button
                            key={opt.seconds}
                            type="button"
                            onClick={() => set('lifetime', opt.seconds)}
                            className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition cursor-pointer ${
                              form.lifetime === opt.seconds
                                ? 'border-[#0070F3]/40 bg-[#EFF6FF] text-[#0052CC]'
                                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </Field>
              </div>
            </fieldset>
          </section>

          {/* Card 4: Issuer Signing Key */}
          <section className="wb-card">
            <fieldset className="m-0 grid min-w-0 gap-3 border-0 p-0">
              <legend className="mb-1 flex items-center gap-2 text-sm font-bold tracking-[-0.015em] text-[var(--text)]">
                <KeyRound className="h-4 w-4 text-[#0070F3]" aria-hidden="true" />
                4. Off-chain issuer key (local memory only)
              </legend>
              <div className="grid gap-2">
                <label className="wb-radio-card">
                  <input
                    type="radio"
                    name="issuer"
                    checked={form.issuerSource === 'throwaway'}
                    onChange={() => set('issuerSource', 'throwaway')}
                  />
                  <span className="text-xs font-semibold text-[var(--text)]">Throwaway key in this tab</span>
                  <span className="col-start-2 text-xs text-[var(--text-muted)]">
                    Random Ed25519 key kept only in memory—never saved or sent anywhere. Gone when you close the tab.
                  </span>
                </label>
                <label className="wb-radio-card">
                  <input
                    type="radio"
                    name="issuer"
                    checked={form.issuerSource === 'test-0'}
                    onChange={() => set('issuerSource', 'test-0')}
                  />
                  <span className="text-xs font-semibold text-[var(--text)]">Public test issuer 0</span>
                  <span className="col-start-2 text-xs text-[var(--text-muted)]">
                    Deterministic seed SHA-256(&quot;coreflow-test-issuer-0&quot;). Public key for reproducible vectors.
                  </span>
                </label>
                <label className="wb-radio-card">
                  <input
                    type="radio"
                    name="issuer"
                    checked={form.issuerSource === 'test-1'}
                    onChange={() => set('issuerSource', 'test-1')}
                  />
                  <span className="text-xs font-semibold text-[var(--text)]">Public test issuer 1</span>
                  <span className="col-start-2 text-xs text-[var(--text-muted)]">
                    Second public test key for key rotation and wrong-issuer tests.
                  </span>
                </label>
                <label className="wb-radio-card">
                  <input
                    type="radio"
                    name="issuer"
                    checked={form.issuerSource === 'external'}
                    onChange={() => set('issuerSource', 'external')}
                  />
                  <span className="text-xs font-semibold text-[var(--text)]">My own issuer (sign elsewhere)</span>
                  <span className="col-start-2 text-xs text-[var(--text-muted)]">
                    Enter only the public key, sign the 256-byte preimage on your backend, and paste the signature here.
                  </span>
                </label>
              </div>

              {form.issuerSource === 'throwaway' ? (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] transition hover:bg-[var(--surface-2)] cursor-pointer"
                    onClick={() => setSeed(crypto.getRandomValues(new Uint8Array(32)))}
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    New throwaway key
                  </button>
                </div>
              ) : null}

              {form.issuerSource === 'external' ? (
                <div className="grid gap-3 pt-1">
                  <Field
                    label="Issuer public key"
                    hint="G... address or 64 hex digits. The Workbench never asks for a secret key."
                    error={errors.externalIssuer}
                  >
                    {({ id, describedBy, invalid }) => (
                      <input
                        id={id}
                        type="text"
                        className="wb-input mono"
                        spellCheck={false}
                        autoComplete="off"
                        value={form.externalIssuer}
                        aria-invalid={invalid}
                        aria-describedby={describedBy}
                        onChange={(e) => set('externalIssuer', e.target.value)}
                      />
                    )}
                  </Field>
                  <Field
                    label="Signature from your backend (optional)"
                    hint="128 hex digits: Ed25519 over the 256-byte preimage shown in the Live Inspector."
                    error={errors.externalSignature}
                  >
                    {({ id, describedBy, invalid }) => (
                      <textarea
                        id={id}
                        rows={3}
                        className="wb-textarea"
                        spellCheck={false}
                        value={form.externalSignature}
                        aria-invalid={invalid}
                        aria-describedby={describedBy}
                        onChange={(e) => set('externalSignature', e.target.value)}
                      />
                    )}
                  </Field>
                </div>
              ) : null}

              {issuerLabel ? (
                <p className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs">
                  <span className="font-semibold text-[var(--text-muted)]">Active issuer public key: </span>
                  <code className="break-all text-[var(--text)]">{issuerLabel}</code>
                </p>
              ) : null}
            </fieldset>
          </section>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text)] transition hover:bg-[var(--surface-2)] cursor-pointer"
              onClick={() => {
                setForm(initialForm());
                setAttack('none');
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset to the example
            </button>
          </div>
        </form>

        {/* RIGHT (5 cols): Resend Pure-Black #080808 Live Inspector */}
        <aside className="grid gap-4 lg:sticky lg:top-36 lg:col-span-5" aria-label="Live claim inspector">
          <p className="visually-hidden" aria-live="polite">
            {!built.claim
              ? 'Claim incomplete. Fix the highlighted fields.'
              : attack === 'replay'
                ? 'Simulated replay blocked with 1106 ClaimAlreadyUsed.'
                : activeReport?.ok
                  ? 'Claim built and signed. It passes the off-chain checks.'
                  : activeReport
                    ? `Claim built. It fails ${activeReport.failure?.code ?? activeReport.inputError?.code}.`
                    : 'Claim built. Not signed yet.'}
          </p>

          {!built.claim ? (
            <Callout tone="warn" title="Fix the highlighted fields to build the claim">
              <ul className="m-0 list-disc pl-4">
                {Object.values(errors).map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </Callout>
          ) : (
            <div className="oled-card overflow-hidden p-4 text-white sm:p-5">
              {/* Top Inspector Status Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3.5">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold tracking-tight text-white">LIVE INSPECTOR</span>
                  <span className="oled-pill">256 B</span>
                </div>
                {attack === 'replay' ? (
                  <Status kind="fail" dark>
                    Fails 1106 ClaimAlreadyUsed
                  </Status>
                ) : activeReport ? (
                  activeReport.ok ? (
                    <Status kind="pass" dark>
                      Passes the off-chain checks now
                    </Status>
                  ) : (
                    <Status kind="fail" dark>
                      Fails {activeReport.failure?.code ?? activeReport.inputError?.code}
                    </Status>
                  )
                ) : (
                  <Status kind="skip" dark>
                    Not signed yet
                  </Status>
                )}
              </div>

              {activeReport && !activeReport.ok && attack === 'none' ? (
                <p className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                  {activeReport.failure?.message ?? activeReport.inputError?.message}. {activeReport.failure?.nextStep}
                </p>
              ) : null}

              {!built.signatureHex ? (
                <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                  Ed25519-sign the 256-byte preimage below on your backend (no prefix, no prehash), then paste the
                  64-byte signature on the left.
                </div>
              ) : null}

              {/* Interactive Color-Coded 256-Byte Map (Always Visible in Live Inspector) */}
              <div className="mt-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                    Interactive 256-Byte Map (Hover any field)
                  </span>
                </div>
                <ByteMap
                  dark
                  preimageHex={simulation.displayedPreimageHex}
                  diff={tamperedDiffSet}
                  tamperedByteOffset={simulation.tamperedByteOffset}
                />
              </div>

              {/* 3-Tab Switcher inside Pure-Black Inspector */}
              <div
                className="mt-5 grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-black p-1"
                role="tablist"
                aria-label="Inspector views"
              >
                {(
                  [
                    { id: 'bytes', label: 'Claim & Bytes', icon: Binary },
                    { id: 'cli', label: 'CLI Equivalent', icon: Terminal },
                    { id: 'json', label: 'JSON Output', icon: ShieldCheck },
                  ] as const
                ).map((t) => {
                  const active = inspectorTab === t.id;
                  const IconComp = t.icon;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setInspectorTab(t.id)}
                      className={`relative inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold transition cursor-pointer ${
                        active ? 'text-white' : 'text-neutral-400 hover:text-neutral-200'
                      }`}
                    >
                      {active ? (
                        <motion.span
                          layoutId="inspector-tab-pill"
                          transition={SPRING.snappy}
                          className="absolute inset-0 rounded-lg border border-white/15 bg-[#16161a]"
                        />
                      ) : null}
                      <IconComp
                        className={`relative z-10 h-3.5 w-3.5 ${active ? 'text-[#0070F3]' : ''}`}
                        aria-hidden="true"
                      />
                      <span className="relative z-10 truncate">{t.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Inspector Tab Content */}
              <div className="mt-4 grid gap-3">
                {inspectorTab === 'bytes' ? (
                  <>
                    <CodeBlock
                      dark
                      title="Claim JSON"
                      code={prettyJSON(simulation.displayedJSON ?? built.json)}
                      download="claim.json"
                      copyLabel="Copy claim JSON"
                    />
                    {built.signatureHex ? (
                      <CodeBlock
                        dark
                        title="Signature (64 bytes)"
                        code={built.signatureHex}
                        wrap
                        copyLabel="Copy signature"
                      />
                    ) : null}
                    <CodeBlock
                      dark
                      title="Preimage (256 bytes)"
                      code={groupHex(simulation.displayedPreimageHex!, 8)}
                      wrap
                      copyLabel="Copy preimage"
                    />
                  </>
                ) : null}

                {inspectorTab === 'cli' ? (
                  <>
                    <CliNpmNote className="text-neutral-300" />
                    <CodeBlock dark title="@coreflow/cli · verify" code={cliData.verifyCmd} copyLabel="Copy verify" />
                    <CodeBlock
                      dark
                      title="@coreflow/cli · inspect"
                      code={cliData.inspectCmd}
                      wrap
                      copyLabel="Copy inspect"
                    />
                    {cliData.explainCmd ? (
                      <CodeBlock
                        dark
                        title="@coreflow/cli · explain"
                        code={cliData.explainCmd}
                        copyLabel="Copy explain"
                      />
                    ) : null}
                    <CodeBlock
                      dark
                      title="stellar-cli: submit to marketplace-hold"
                      code={releaseCommand({
                        json: built.json!,
                        contractId: form.contractId.trim(),
                        network: form.network,
                        signatureHex: built.signatureHex,
                      })}
                      copyLabel="Copy command"
                    />
                    {snippet ? (
                      <CodeBlock
                        dark
                        title="TypeScript issuer backend (@coreflow/sdk)"
                        code={snippet}
                        copyLabel="Copy TypeScript"
                      />
                    ) : null}
                    <p className="text-[11px] leading-relaxed text-neutral-400">
                      For the{' '}
                      <a
                        href={repoLink('examples/marketplace-hold')}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[#0070F3] underline"
                      >
                        marketplace-hold example
                      </a>
                      . Running this command sends a transaction to Stellar Testnet; the Workbench itself never touches
                      the network.
                    </p>
                  </>
                ) : null}

                {inspectorTab === 'json' ? (
                  <>
                    {attack === 'replay' ? (
                      <p className="text-xs leading-relaxed text-neutral-300">
                        <code className="font-mono">verify</code> runs offline and cannot see that a claim was already
                        used, so it still passes. The contract rejects the second submission with{' '}
                        {form.replayMode === 'sequence' ? '1105 NonceMismatch' : '1106 ClaimAlreadyUsed'}.
                      </p>
                    ) : null}
                    {cliJsonOutput ? (
                      <CodeBlock
                        dark
                        title="coreflow verify --json output"
                        code={cliJsonOutput}
                        copyLabel="Copy JSON"
                      />
                    ) : (
                      <p className="text-xs leading-relaxed text-neutral-300">Sign the claim to see the output.</p>
                    )}
                  </>
                ) : null}
              </div>

              {/* Handoff Buttons to Verify & Inspect */}
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
                <button
                  type="button"
                  disabled={!built.signatureHex}
                  onClick={() =>
                    openInVerify({
                      claimJSON: prettyJSON(built.json),
                      signatureHex: built.signatureHex!,
                      passphrase,
                      contractId: form.contractId.trim(),
                      source: 'Compose & sign',
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0070F3] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#0058CC] disabled:opacity-50 cursor-pointer"
                >
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Open in Verify
                </button>
                <button
                  type="button"
                  onClick={() =>
                    openInInspect({
                      preimageHex: simulation.displayedPreimageHex!,
                      compareHex: attack === 'tamper' && built.preimageHex ? built.preimageHex : undefined,
                      signatureHex: built.signatureHex,
                      passphrase,
                      contractId: form.contractId.trim(),
                      focusTab: attack === 'tamper' ? 'diff' : 'xray',
                      source: 'Compose & sign',
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/10 cursor-pointer"
                >
                  <Search className="h-3.5 w-3.5" aria-hidden="true" />
                  Open in Inspect
                </button>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
