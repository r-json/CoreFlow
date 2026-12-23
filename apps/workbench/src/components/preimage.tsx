import { PREIMAGE_LAYOUT, type PreimageFieldName } from '@coreflow/sdk';
import { motion } from 'framer-motion';
import { CheckCircle2, Clock, KeyRound, Lock, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { groupHex } from '../lib/format';
import type { FieldRow } from '../lib/inspect';
import { DURATION, EASE, FAIL_MICRO_SHAKE, SPRING } from '../lib/motion';
import type { VerificationStep } from '../lib/verification';
import { Status } from './ui';

type Group = 'header' | 'binding' | 'identity' | 'flags' | 'replay' | 'time';

const GROUP_OF: Record<PreimageFieldName, Group> = {
  magic: 'header',
  version: 'header',
  network_id: 'binding',
  contract: 'binding',
  issuer: 'identity',
  claim_type: 'identity',
  subject: 'identity',
  payload_hash: 'identity',
  payload_encoding: 'flags',
  replay_mode: 'flags',
  nonce: 'replay',
  claim_id: 'replay',
  issued_at: 'time',
  expires_at: 'time',
};

const GROUP_LABEL: Record<Group, string> = {
  header: 'Header',
  binding: 'Network & contract',
  identity: 'Issuer & fact',
  flags: 'Flags',
  replay: 'Replay state',
  time: 'Time window',
};

const FIELD_HELP: Record<PreimageFieldName, string> = {
  magic: 'Fixed "CFCL" prefix (0x4346434C) so CoreFlow claims never collide with other signed payloads.',
  version: 'Wire version 1 (u16 big-endian). Prevents misreading future format upgrades.',
  network_id: 'SHA-256 of the Stellar network passphrase — locks the claim to Testnet or another network.',
  contract: 'SHA-256 of the verifying Soroban contract address — prevents cross-contract replay.',
  issuer: '32-byte Ed25519 public key of the backend or device that signed this fact.',
  claim_type: 'SHA-256 of the claim type string (e.g. "marketplace.delivery.v1").',
  subject: '32-byte identifier of what happened (e.g. SHA-256("order:42")).',
  payload_hash: 'SHA-256 of the off-chain JSON or XDR payload; keeps on-chain verification O(1).',
  payload_encoding: '0 = raw bytes, 1 = XDR ScVal. All other values are rejected (1104).',
  replay_mode: '0 = strict sequence nonce, 1 = concurrent unique-id marker.',
  nonce: 'Expected next sequence number (must be 0 in unique-id mode).',
  claim_id: '32-byte one-time identifier (must be all zeros in sequence mode).',
  issued_at: 'Unix seconds when the issuer signed the fact.',
  expires_at: 'Signed expiry timestamp checked against ledger time — never tied to storage TTL.',
};

const FIELD_FOR_BYTE: PreimageFieldName[] = [];
for (const f of PREIMAGE_LAYOUT) {
  for (let i = 0; i < f.size; i++) FIELD_FOR_BYTE[f.offset + i] = f.name;
}

const LAYOUT_BY_NAME = new Map(PREIMAGE_LAYOUT.map((f) => [f.name, f]));

/**
 * Interactive 256-byte visual map. Hovering or focusing any byte or field pill
 * reveals its exact offset, byte size, plain-English meaning, and live hex slice.
 */
export function ByteMap({
  diff,
  preimageHex,
  tamperedByteOffset,
  activeField,
  onHoverField,
  dark = false,
}: {
  diff?: ReadonlySet<PreimageFieldName>;
  preimageHex?: string;
  tamperedByteOffset?: number;
  activeField?: PreimageFieldName | null;
  onHoverField?: (field: PreimageFieldName | null) => void;
  dark?: boolean;
}) {
  const [internalField, setInternalField] = useState<PreimageFieldName | null>(null);
  const [changedFields, setChangedFields] = useState<ReadonlySet<PreimageFieldName>>(() => new Set());
  const prevHexRef = useRef<string | undefined>(preimageHex);
  const pulseTimerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    const prev = prevHexRef.current;
    prevHexRef.current = preimageHex;
    if (!prev || !preimageHex || prev === preimageHex || prev.length !== preimageHex.length) {
      return;
    }
    const mutated = new Set<PreimageFieldName>();
    for (const f of PREIMAGE_LAYOUT) {
      const start = f.offset * 2;
      const end = (f.offset + f.size) * 2;
      if (prev.slice(start, end) !== preimageHex.slice(start, end)) {
        mutated.add(f.name);
      }
    }
    if (mutated.size > 0) {
      setChangedFields(mutated);
      window.clearTimeout(pulseTimerRef.current);
      pulseTimerRef.current = window.setTimeout(() => setChangedFields(new Set()), 480);
    }
  }, [preimageHex]);

  useEffect(() => () => window.clearTimeout(pulseTimerRef.current), []);

  const hovered = activeField !== undefined ? activeField : internalField;
  const setHovered = (f: PreimageFieldName | null) => {
    setInternalField(f);
    onHoverField?.(f);
  };

  const inspectedField = hovered ?? (tamperedByteOffset !== undefined ? FIELD_FOR_BYTE[tamperedByteOffset] : 'subject');
  const spec = inspectedField ? LAYOUT_BY_NAME.get(inspectedField) : undefined;
  const sliceHex =
    spec && preimageHex && preimageHex.length >= (spec.offset + spec.size) * 2
      ? preimageHex.slice(spec.offset * 2, (spec.offset + spec.size) * 2)
      : undefined;

  return (
    <figure className="m-0 grid gap-3">
      {/* Interactive field selector pills */}
      <div className="flex flex-wrap gap-1">
        {PREIMAGE_LAYOUT.map((f) => {
          const isSelected = hovered === f.name;
          const isDiff =
            diff?.has(f.name) || (tamperedByteOffset !== undefined && FIELD_FOR_BYTE[tamperedByteOffset] === f.name);
          return (
            <button
              key={f.name}
              type="button"
              onMouseEnter={() => setHovered(f.name)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(f.name)}
              onBlur={() => setHovered(null)}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[11px] transition cursor-pointer ${
                isDiff
                  ? 'border-rose-500/60 bg-rose-500/15 text-rose-400'
                  : isSelected
                    ? dark
                      ? 'border-white/30 bg-white/15 text-white'
                      : 'border-[#0070F3] bg-[#EFF6FF] text-[#0A0A0A]'
                    : dark
                      ? 'border-white/10 bg-white/[0.03] text-neutral-300 hover:border-white/25'
                      : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)] hover:border-[var(--border-strong)]'
              }`}
            >
              <i className={`swatch-dot g-${GROUP_OF[f.name]}`} aria-hidden="true" />
              <span>{f.name}</span>
              <span className="opacity-60">{f.size}B</span>
            </button>
          );
        })}
      </div>

      {/* 256-cell matrix */}
      <div
        className="bytemap-grid"
        role="img"
        aria-label="256-byte claim preimage map color-coded by field group"
        onMouseLeave={() => setHovered(null)}
      >
        {FIELD_FOR_BYTE.map((name, i) => {
          const isDiff = diff?.has(name);
          const isTampered = tamperedByteOffset === i;
          const isChanged = changedFields.has(name);
          const isHighlighted = hovered === name;
          const isDim = hovered !== null && hovered !== name && !isDiff && !isTampered;
          return (
            <span
              key={i}
              onMouseEnter={() => setHovered(name)}
              className={`byte-cell g-${GROUP_OF[name]}${isDiff ? ' is-diff' : ''}${isTampered ? ' is-tampered' : ''}${isChanged ? ' is-changed' : ''}${isHighlighted ? ' is-highlighted' : ''}${isDim ? ' is-dim' : ''}`}
              title={`byte ${i}: ${name}`}
            />
          );
        })}
      </div>

      {/* Live readout strip */}
      {spec ? (
        <div
          className={`grid gap-1 rounded-xl border p-2.5 text-xs ${
            dark
              ? 'border-white/10 bg-[#111114] text-neutral-300'
              : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <i className={`swatch-dot g-${GROUP_OF[spec.name]}`} aria-hidden="true" />
              <code className={`font-semibold ${dark ? 'text-white' : 'text-[var(--text)]'}`}>{spec.name}</code>
              <span className="font-mono text-[11px] opacity-80">
                bytes {spec.offset}..{spec.offset + spec.size - 1} ({spec.size} {spec.size === 1 ? 'byte' : 'bytes'})
              </span>
            </div>
            {tamperedByteOffset !== undefined && FIELD_FOR_BYTE[tamperedByteOffset] === spec.name ? (
              <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-rose-400">
                Tampered at byte {tamperedByteOffset}
              </span>
            ) : null}
          </div>
          <p className="text-[11.5px] leading-relaxed">{FIELD_HELP[spec.name]}</p>
          {sliceHex ? (
            <code
              className={`mt-0.5 block break-all rounded-md px-2 py-1 text-[11px] ${
                dark ? 'bg-black/60 text-neutral-300' : 'bg-[var(--surface)] text-[var(--text)]'
              }`}
            >
              {groupHex(sliceHex, 8)}
            </code>
          ) : null}
        </div>
      ) : null}

      {/* Legend */}
      <figcaption
        className={`flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] ${
          dark ? 'text-neutral-400' : 'text-[var(--text-muted)]'
        }`}
      >
        <span className="visually-hidden">Byte layout of the 256-byte preimage, coloured by field group:</span>
        {(Object.keys(GROUP_LABEL) as Group[]).map((g) => (
          <span key={g} className="inline-flex items-center gap-1.5">
            <i className={`swatch-dot g-${g}`} aria-hidden="true" />
            {GROUP_LABEL[g]}
          </span>
        ))}
        {diff?.size || tamperedByteOffset !== undefined ? (
          <span className="inline-flex items-center gap-1.5 font-semibold text-rose-500">
            <i className="swatch-dot bg-rose-500" aria-hidden="true" />
            {tamperedByteOffset !== undefined ? 'Tampered byte' : 'Differs'}
          </span>
        ) : null}
      </figcaption>
    </figure>
  );
}

/** Every field with its offset, raw hex and plain-language meaning. */
export function FieldTable({
  rows,
  diff,
  activeField,
  onHoverField,
  caption,
}: {
  rows: FieldRow[];
  diff?: ReadonlySet<PreimageFieldName>;
  activeField?: PreimageFieldName | null;
  onHoverField?: (field: PreimageFieldName | null) => void;
  caption: string;
}) {
  return (
    <div className="wb-table-wrap">
      <table className="wb-table">
        <caption className="visually-hidden">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Field</th>
            <th scope="col">Bytes</th>
            <th scope="col">Hex</th>
            <th scope="col">Meaning</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const differs = diff?.has(r.name);
            const isHovered = activeField === r.name;
            return (
              <tr
                key={r.name}
                id={`field-row-${r.name}`}
                onMouseEnter={() => onHoverField?.(r.name)}
                onMouseLeave={() => onHoverField?.(null)}
                className={differs ? 'row-diff' : isHovered ? 'row-active' : r.tone === 'warn' ? 'row-warn' : undefined}
              >
                <th scope="row" className="whitespace-nowrap font-semibold">
                  <span className="inline-flex items-center gap-2">
                    <i className={`swatch-dot g-${GROUP_OF[r.name]}`} aria-hidden="true" />
                    <code className="text-xs">{r.name}</code>
                    {differs ? <span className="visually-hidden"> (differs)</span> : null}
                  </span>
                </th>
                <td className="mono whitespace-nowrap text-xs text-[var(--text-muted)]">
                  {r.offset}–{r.offset + r.size - 1}
                </td>
                <td className="min-w-[200px]">
                  <span className="mono break-all text-xs text-[var(--text)]">{groupHex(r.hex)}</span>
                </td>
                <td className="text-xs leading-relaxed">
                  {r.tone === 'warn' ? (
                    <Status kind="warn">{r.meaning || 'Check this field'}</Status>
                  ) : r.tone === 'ok' ? (
                    <Status kind="pass">{r.meaning}</Status>
                  ) : (
                    r.meaning
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const STATUS_TEXT: Record<VerificationStep['status'], [kind: 'pass' | 'fail' | 'skip', text: string]> = {
  pass: ['pass', 'Passed'],
  fail: ['fail', 'Failed'],
  'not-reached': ['skip', 'Not reached'],
  'contract-only': ['skip', 'Contract only'],
};

export function StepList({ steps }: { steps: VerificationStep[] }) {
  return (
    <ol className="m-0 grid list-none gap-2 p-0" aria-label="Verification order from the claim format specification">
      {steps.map((s) => {
        const [kind, text] = STATUS_TEXT[s.status];
        const borderClass =
          s.status === 'fail'
            ? 'border-rose-500/60 bg-[var(--bad-soft)]'
            : s.status === 'pass'
              ? 'border-emerald-500/35 bg-[var(--surface)]'
              : s.status === 'contract-only'
                ? 'border-dashed border-[var(--border-strong)] bg-[var(--surface-2)]/60'
                : 'border-[var(--border)] bg-[var(--surface)] opacity-75';

        return (
          <li
            key={s.id}
            data-status={s.status}
            className={`grid grid-cols-[28px_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 rounded-xl border p-3 transition ${borderClass}`}
          >
            <span
              className={`grid h-6 w-6 place-items-center rounded-full border font-mono text-xs font-bold ${
                s.status === 'fail'
                  ? 'border-rose-500 bg-rose-500 text-white'
                  : s.status === 'pass'
                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700'
                    : 'border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--text-muted)]'
              }`}
              aria-hidden="true"
            >
              {s.n}
            </span>
            <span className="text-sm font-semibold text-[var(--text)]">
              <span className="visually-hidden">Step {s.n}: </span>
              {s.title}
            </span>
            <Status kind={kind}>{text}</Status>
            <span className="col-span-2 col-start-2 text-xs leading-relaxed text-[var(--text-muted)]">
              {s.rule}
              {s.note ? ` ${s.note}` : ''}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export interface PipelineCheckItem {
  id: 'issuer' | 'binding' | 'window' | 'replay' | 'signature';
  step: number;
  label: string;
  detail: string;
  state: 'pass' | 'fail' | 'onchain' | 'idle';
  code?: string;
}

const PIPELINE_ICONS = {
  issuer: KeyRound,
  binding: Lock,
  window: Clock,
  replay: ShieldAlert,
  signature: ShieldCheck,
};

/** Visual 5-Check Verification Pipeline that lights up live in the Sign & Verify stage. */
export function VerificationPipeline5({ items }: { items: PipelineCheckItem[] }) {
  return (
    <div
      className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-5"
      aria-label="5-check verification pipeline"
      data-testid="verification-pipeline"
    >
      {items.map((item, idx) => {
        const IconComp = PIPELINE_ICONS[item.id];
        const tone =
          item.state === 'fail'
            ? 'border-rose-500/70 bg-[var(--bad-soft)]'
            : item.state === 'pass'
              ? 'border-emerald-500/40 bg-[var(--ok-soft)]'
              : item.state === 'onchain'
                ? 'border-dashed border-amber-500/45 bg-[var(--warn-soft)]/70'
                : 'border-[var(--border)] bg-[var(--surface-2)]';

        const badgeColor =
          item.state === 'fail'
            ? 'text-[var(--bad)]'
            : item.state === 'pass'
              ? 'text-[var(--ok)]'
              : item.state === 'onchain'
                ? 'text-[var(--warn)]'
                : 'text-[var(--text-muted)]';

        return (
          <motion.div
            key={`${item.id}-${item.state}-${item.code ?? ''}`}
            data-testid={`pipeline-step-${item.id}`}
            data-state={item.state}
            initial={{ opacity: 0.72, y: 2 }}
            animate={item.state === 'fail' ? { opacity: 1, y: 0, x: FAIL_MICRO_SHAKE.x } : { opacity: 1, y: 0, x: 0 }}
            transition={
              item.state === 'fail'
                ? { duration: 0.2, ease: 'easeInOut' }
                : { duration: DURATION.fast, delay: idx * 0.035, ease: EASE.outExpo }
            }
            className={`grid content-between gap-2 rounded-xl border p-3 transition-colors duration-150 ${tone}`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[var(--text-muted)]">
                <span>0{item.step}</span>
                <IconComp className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              {item.state === 'pass' ? (
                <motion.span
                  initial={{ scale: 0.7, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ ...SPRING.snappy, delay: idx * 0.035 }}
                  className="inline-flex"
                >
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                </motion.span>
              ) : item.state === 'fail' ? (
                <motion.span
                  initial={{ scale: 0.7, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={SPRING.snappy}
                  className="inline-flex"
                >
                  <XCircle className="h-4 w-4 text-rose-600" aria-hidden="true" />
                </motion.span>
              ) : (
                <span className="h-2 w-2 rounded-full bg-amber-500" aria-hidden="true" />
              )}
            </div>
            <div>
              <p className="text-xs font-semibold leading-snug text-[var(--text)]">{item.label}</p>
              <p className={`mt-0.5 text-[11px] leading-snug ${badgeColor}`}>{item.detail}</p>
            </div>
            {item.code ? (
              <span
                className={`w-fit rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                  item.state === 'fail'
                    ? 'bg-rose-500/15 text-rose-700'
                    : item.state === 'onchain'
                      ? 'bg-amber-500/15 text-amber-800'
                      : 'bg-emerald-500/15 text-emerald-800'
                }`}
              >
                {item.code}
              </span>
            ) : null}
          </motion.div>
        );
      })}
    </div>
  );
}
