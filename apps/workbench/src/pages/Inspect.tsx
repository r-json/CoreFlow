import { ClaimError, comparePreimages, toHex, verifyPreimage, type PreimageFieldName } from '@coreflow/sdk';
import { ArrowDownRight, Binary, GitCompareArrows, ShieldAlert } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ByteMap, FieldTable } from '../components/preimage';
import { Badge, Callout, Field, PageHeader, Status } from '../components/ui';
import { NETWORK_OPTIONS, passphraseFor, type NetworkChoice } from '../lib/claims';
import { VECTORS } from '../lib/data';
import { cleanHex, groupHex, nowSeconds, parseHex } from '../lib/format';
import { inspectPreimage } from '../lib/inspect';
import { useHandoff, type InspectDraft } from '../state';

type Expect = 'none' | NetworkChoice;

interface Inputs {
  preimage: string;
  signature: string;
  expectNetwork: Expect;
  customPassphrase: string;
  contractId: string;
  claimTypeName: string;
  compare: string;
  source: string;
}

function initial(draft?: InspectDraft): Inputs {
  if (draft) {
    const network = NETWORK_OPTIONS.find(
      (o) => o.value !== 'custom' && passphraseFor(o.value, '') === draft.passphrase,
    )?.value;
    return {
      preimage: draft.preimageHex,
      signature: draft.signatureHex ?? '',
      expectNetwork: draft.passphrase ? (network ?? 'custom') : 'none',
      customPassphrase: network ? '' : (draft.passphrase ?? ''),
      contractId: draft.contractId ?? '',
      claimTypeName: '',
      compare: draft.compareHex ?? '',
      source: draft.source,
    };
  }
  const v = VECTORS.valid[0]!;
  return {
    preimage: v.preimage_hex!,
    signature: v.signature_hex,
    expectNetwork: 'testnet',
    customPassphrase: '',
    contractId: v.context.contract_id,
    claimTypeName: '',
    compare: '',
    source: `test vector "${v.name}"`,
  };
}

export function Inspect() {
  const { inspectDraft, inspectFocus, setInspectFocus } = useHandoff();
  const [inputs, setInputs] = useState<Inputs>(() => initial(inspectDraft));
  const [activeField, setActiveField] = useState<PreimageFieldName | null>(null);
  const diffSectionRef = useRef<HTMLElement>(null);
  const set = <K extends keyof Inputs>(key: K, value: Inputs[K]) => setInputs((cur) => ({ ...cur, [key]: value }));

  useEffect(() => {
    if (inspectFocus === 'diff') {
      diffSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [inspectFocus]);

  const result = useMemo(() => {
    const parsed = parseHex(inputs.preimage, 'The preimage', 256);
    if (!parsed.ok) return { preimageError: parsed.error } as const;
    const passphrase =
      inputs.expectNetwork === 'none' ? undefined : passphraseFor(inputs.expectNetwork, inputs.customPassphrase);
    const inspection = inspectPreimage(parsed.value, {
      now: nowSeconds(),
      expectedPassphrase: passphrase,
      expectedContractId: inputs.contractId.trim() || undefined,
      claimTypeNames: inputs.claimTypeName.trim() ? [inputs.claimTypeName.trim()] : [],
    });

    let signature:
      { state: 'none' } | { state: 'error'; message: string } | { state: 'match' } | { state: 'mismatch' } = {
      state: 'none',
    };
    if (inputs.signature.trim()) {
      const sig = parseHex(inputs.signature, 'The signature', 64);
      if (!sig.ok) signature = { state: 'error', message: sig.error };
      else if (!inspection.decoded)
        signature = {
          state: 'error',
          message: 'The bytes are not a wire-version-1 preimage, so there is no issuer to check against.',
        };
      else {
        try {
          verifyPreimage(parsed.value, sig.value);
          signature = { state: 'match' };
        } catch (e) {
          signature =
            e instanceof ClaimError && e.code === 'InvalidSignature'
              ? { state: 'mismatch' }
              : { state: 'error', message: String(e) };
        }
      }
    }

    let diff: { error?: string; fields?: ReturnType<typeof comparePreimages> } | undefined;
    if (inputs.compare.trim()) {
      const other = parseHex(inputs.compare, 'The second preimage', 256);
      diff = other.ok ? { fields: comparePreimages(parsed.value, other.value) } : { error: other.error };
    }
    return { bytes: parsed.value, preimageHex: toHex(parsed.value), inspection, signature, diff } as const;
  }, [inputs]);

  const signatureError =
    'signature' in result && result.signature?.state === 'error' ? result.signature.message : undefined;
  const diffFields = 'diff' in result ? result.diff?.fields : undefined;
  const diffSet = new Set<PreimageFieldName>(diffFields ? diffFields.map((d) => d.name) : []);
  const firstDiff = diffFields?.[0];

  /** Flip one bit in the subject and keep the original as the comparison: the signature must stop matching. */
  function tamper() {
    if (!('bytes' in result) || !result.bytes) return;
    const changed = result.bytes.slice();
    changed[150] = changed[150]! ^ 0x01;
    setInputs((cur) => ({
      ...cur,
      preimage: toHex(changed),
      compare: cleanHex(cur.preimage),
      source: 'a tampered copy (one bit flipped in subject)',
    }));
    setInspectFocus('diff');
  }

  function jumpToFirstDiff() {
    if (!firstDiff) return;
    setActiveField(firstDiff.name);
    document.getElementById(`field-row-${firstDiff.name}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  return (
    <div className="mx-auto grid max-w-[1360px] gap-6 px-4 py-6 sm:px-6 md:py-8">
      <PageHeader
        eyebrow={inspectFocus === 'diff' ? 'Mode 3 · Byte-by-Byte Diff' : 'Mode 2 · 256-Byte X-Ray'}
        title="Inspect & diff"
        lede="X-ray every offset of a 256-byte claim preimage, check an Ed25519 signature against those exact bytes, and diff two claims to pinpoint the first differing field."
      >
        <Badge kind="local" />
        <span className="font-mono text-xs text-[var(--text-muted)]">Loaded from {inputs.source}</span>
      </PageHeader>

      <form className="grid gap-6 lg:grid-cols-2" onSubmit={(e) => e.preventDefault()} aria-label="Preimage to inspect">
        <section className="wb-card grid gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-bold text-[var(--text)]">
              <Binary className="h-4 w-4 text-[#FA5D19]" aria-hidden="true" />
              Claim Preimage &amp; Signature
            </h2>
            <span className="font-mono text-[11px] text-[var(--text-muted)]">256 bytes = 512 hex chars</span>
          </div>
          <Field
            label="Preimage (hex)"
            hint="512 hex digits. Spaces, line breaks and a 0x prefix are ignored, so you can paste output from a test log."
            error={'preimageError' in result ? result.preimageError : undefined}
          >
            {({ id, describedBy, invalid }) => (
              <textarea
                id={id}
                rows={7}
                className="wb-textarea"
                spellCheck={false}
                value={inputs.preimage}
                aria-invalid={invalid}
                aria-describedby={describedBy}
                onChange={(e) => set('preimage', e.target.value)}
              />
            )}
          </Field>
          <Field
            label="Signature (optional)"
            hint="Checked against these exact bytes and the issuer inside them."
            error={signatureError}
          >
            {({ id, describedBy, invalid }) => (
              <textarea
                id={id}
                rows={2}
                className="wb-textarea"
                spellCheck={false}
                value={inputs.signature}
                aria-invalid={invalid}
                aria-describedby={describedBy}
                onChange={(e) => set('signature', e.target.value)}
              />
            )}
          </Field>
          <div className="flex flex-wrap items-center gap-2.5 border-t border-dashed border-[var(--border)] pt-3">
            <button
              type="button"
              onClick={tamper}
              disabled={!('bytes' in result)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-[var(--bad-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--bad)] transition hover:border-rose-500/70 disabled:opacity-50 cursor-pointer"
            >
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              Flip one bit in the subject
            </button>
            <span className="text-xs text-[var(--text-muted)]">
              Shows what a single changed byte does to the signature and the diff.
            </span>
          </div>
        </section>

        <div className="grid gap-5">
          <section
            ref={diffSectionRef}
            className={`wb-card grid gap-3 ${inspectFocus === 'diff' ? 'ring-2 ring-[#FA5D19]/35' : ''}`}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-bold text-[var(--text)]">
                <GitCompareArrows className="h-4 w-4 text-[#FA5D19]" aria-hidden="true" />
                Byte-by-Byte Diff
              </h2>
              {firstDiff ? (
                <button
                  type="button"
                  onClick={jumpToFirstDiff}
                  className="inline-flex items-center gap-1 rounded-full bg-[#FFF3ED] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#C2410C] cursor-pointer"
                >
                  Jump to {firstDiff.name} (byte {firstDiff.offset})
                  <ArrowDownRight className="h-3 w-3" aria-hidden="true" />
                </button>
              ) : null}
            </div>
            <Field
              label="Second preimage to compare (optional)"
              hint="Paste the bytes your contract test printed next to the bytes your signer produced."
              error={'diff' in result ? result.diff?.error : undefined}
            >
              {({ id, describedBy, invalid }) => (
                <textarea
                  id={id}
                  rows={5}
                  className="wb-textarea"
                  spellCheck={false}
                  value={inputs.compare}
                  aria-invalid={invalid}
                  aria-describedby={describedBy}
                  onChange={(e) => set('compare', e.target.value)}
                />
              )}
            </Field>
          </section>

          <section className="wb-card grid gap-3">
            <fieldset className="m-0 grid min-w-0 gap-3 border-0 p-0">
              <legend className="mb-1 text-sm font-bold text-[var(--text)]">
                Compare with what you expect (optional)
              </legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Expected network">
                  {({ id }) => (
                    <select
                      id={id}
                      className="wb-select"
                      value={inputs.expectNetwork}
                      onChange={(e) => set('expectNetwork', e.target.value as Expect)}
                    >
                      <option value="none">Don't compare</option>
                      {NETWORK_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
                {inputs.expectNetwork === 'custom' ? (
                  <Field label="Network passphrase">
                    {({ id }) => (
                      <input
                        id={id}
                        type="text"
                        className="wb-input"
                        value={inputs.customPassphrase}
                        onChange={(e) => set('customPassphrase', e.target.value)}
                      />
                    )}
                  </Field>
                ) : null}
              </div>
              <Field label="Expected contract ID">
                {({ id }) => (
                  <input
                    id={id}
                    type="text"
                    className="wb-input mono"
                    spellCheck={false}
                    autoComplete="off"
                    value={inputs.contractId}
                    onChange={(e) => set('contractId', e.target.value)}
                  />
                )}
              </Field>
              <Field
                label="Claim type name to recognise"
                hint="Enter a name to test whether its SHA-256 matches claim_type."
              >
                {({ id, describedBy }) => (
                  <input
                    id={id}
                    type="text"
                    className="wb-input mono"
                    spellCheck={false}
                    aria-describedby={describedBy}
                    value={inputs.claimTypeName}
                    onChange={(e) => set('claimTypeName', e.target.value)}
                  />
                )}
              </Field>
            </fieldset>
          </section>
        </div>
      </form>

      <div className="grid gap-5">
        {'inspection' in result && result.inspection ? (
          <>
            <div aria-live="polite" className="grid gap-3">
              {result.signature.state === 'match' ? (
                <Callout tone="ok" title="The signature matches these bytes">
                  <p>
                    It is the embedded issuer's Ed25519 signature over exactly these 256 bytes. This says nothing about
                    expiry or replay; use Verify for those.
                  </p>
                </Callout>
              ) : result.signature.state === 'mismatch' ? (
                <Callout tone="bad" title="The signature does not match these bytes">
                  <p>
                    At least one byte differs from what the issuer signed, or another key signed it. A contract would
                    abort the transaction.
                  </p>
                </Callout>
              ) : null}

              {result.diff?.fields ? (
                result.diff.fields.length === 0 ? (
                  <Callout tone="ok" title="The two preimages are byte-identical" />
                ) : (
                  <Callout
                    tone="warn"
                    title={`${result.diff.fields.length} field${result.diff.fields.length > 1 ? 's' : ''} differ`}
                  >
                    <ul className="m-0 list-disc pl-4">
                      {result.diff.fields.map((d) => (
                        <li key={d.name}>
                          <code>{d.name}</code> (bytes {d.offset}–{d.offset + d.size - 1})
                        </li>
                      ))}
                    </ul>
                  </Callout>
                )
              ) : null}

              {result.inspection.warnings.length ? (
                <Callout tone="warn" title="Warnings">
                  <ul className="m-0 list-disc pl-4">
                    {result.inspection.warnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                </Callout>
              ) : (
                <Callout tone="ok" title="No problems found in the structure" />
              )}
            </div>

            {/* Pure-Black OLED 256-Byte X-Ray Panel */}
            <section className="oled-card p-5 text-white" aria-labelledby="xray-title">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 id="xray-title" className="text-sm font-bold tracking-tight text-white">
                    256-Byte X-Ray
                  </h2>
                  <p className="text-xs text-neutral-400">
                    Hover or focus any field pill or byte cell to inspect its exact offset and highlight its row below.
                  </p>
                </div>
                {result.inspection.decoded ? (
                  <Status kind="pass" dark>
                    Wire version 1
                  </Status>
                ) : (
                  <Status kind="fail" dark>
                    Not a v1 preimage
                  </Status>
                )}
              </div>
              <ByteMap
                dark
                diff={diffSet}
                preimageHex={result.preimageHex}
                activeField={activeField}
                onHoverField={setActiveField}
              />
            </section>

            <section className="wb-card grid gap-4" aria-labelledby="fields-title">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="fields-title" className="text-sm font-bold text-[var(--text)]">
                  Fields (14 fixed slots · 256 bytes total)
                </h2>
                {firstDiff ? (
                  <button
                    type="button"
                    onClick={jumpToFirstDiff}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-[var(--bad-soft)] px-2.5 py-1 font-mono text-xs font-semibold text-[var(--bad)] cursor-pointer"
                  >
                    Highlight first diff: {firstDiff.name}
                  </button>
                ) : null}
              </div>
              <FieldTable
                rows={result.inspection.rows}
                diff={diffSet}
                activeField={activeField}
                onHoverField={setActiveField}
                caption="Preimage fields with offsets, hex values and meanings"
              />
            </section>

            {result.diff?.fields?.length ? (
              <section className="wb-card grid gap-3" aria-labelledby="diff-title">
                <h2 id="diff-title" className="text-sm font-bold text-[var(--text)]">
                  Differences
                </h2>
                <div className="wb-table-wrap">
                  <table className="wb-table">
                    <caption className="visually-hidden">Fields that differ between the two preimages</caption>
                    <thead>
                      <tr>
                        <th scope="col">Field</th>
                        <th scope="col">This preimage</th>
                        <th scope="col">Second preimage</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.diff.fields.map((d) => (
                        <tr key={d.name} className="row-diff">
                          <th scope="row">
                            <code className="text-xs font-semibold">{d.name}</code>
                            <div className="font-mono text-[11px] font-normal text-[var(--text-muted)]">
                              bytes {d.offset}..{d.offset + d.size - 1}
                            </div>
                          </th>
                          <td className="min-w-[200px]">
                            <span className="mono break-all text-xs">{groupHex(toHex(d.a))}</span>
                          </td>
                          <td className="min-w-[200px]">
                            <span className="mono break-all text-xs">{groupHex(toHex(d.b))}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ) : null}
          </>
        ) : (
          <Callout tone="info" title="Paste a preimage to inspect it">
            <p>Compose &amp; sign, Verify and the test vectors can all open their bytes here.</p>
          </Callout>
        )}
      </div>
    </div>
  );
}
