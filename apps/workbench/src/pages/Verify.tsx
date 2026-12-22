import { ClaimError, claimFromJSON, contractDigest, type Claim } from '@coreflow/sdk';
import { Search, ShieldCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { StepList } from '../components/preimage';
import { Badge, Callout, Field, PageHeader } from '../components/ui';
import {
  NETWORK_OPTIONS,
  choiceFor,
  passphraseFor,
  prettyJSON,
  vectorClaimJSON,
  type NetworkChoice,
} from '../lib/claims';
import { VECTORS, type Vector } from '../lib/data';
import { nowSeconds, parseHex, parseU64, unixToIso } from '../lib/format';
import { runVerification, type VerificationReport } from '../lib/verification';
import { useHandoff, type VerifyDraft } from '../state';

type TimeMode = 'now' | 'issued' | 'custom';

interface Inputs {
  claimText: string;
  signatureHex: string;
  network: NetworkChoice;
  customPassphrase: string;
  contractId: string;
  timeMode: TimeMode;
  customTime: string;
  source: string;
}

const ALL_VECTORS: Vector[] = [...VECTORS.valid, ...VECTORS.invalid];

function fromVector(v: Vector): Inputs {
  const passphrase = v.context.network_passphrase;
  return {
    claimText: prettyJSON(vectorClaimJSON(v.claim)),
    signatureHex: v.signature_hex,
    network: choiceFor(passphrase),
    customPassphrase: choiceFor(passphrase) === 'custom' ? passphrase : '',
    contractId: v.context.contract_id,
    timeMode: 'custom',
    customTime: v.now,
    source: `test vector "${v.name}"`,
  };
}

function fromDraft(d: VerifyDraft): Inputs {
  const choice = choiceFor(d.passphrase);
  return {
    claimText: d.claimJSON,
    signatureHex: d.signatureHex,
    network: choice,
    customPassphrase: choice === 'custom' ? d.passphrase : '',
    contractId: d.contractId,
    timeMode: d.at ? 'custom' : 'now',
    customTime: d.at ?? '',
    source: d.source,
  };
}

interface Outcome {
  fieldErrors: Partial<Record<'claimText' | 'signatureHex' | 'contractId' | 'customPassphrase' | 'customTime', string>>;
  report?: VerificationReport;
  claim?: Claim;
  passphrase: string;
}

function evaluate(i: Inputs): Outcome {
  const fieldErrors: Outcome['fieldErrors'] = {};
  const passphrase = passphraseFor(i.network, i.customPassphrase);
  if (i.network === 'custom' && passphrase.trim() === '')
    fieldErrors.customPassphrase = 'Enter the network passphrase.';

  let claim: Claim | undefined;
  try {
    claim = claimFromJSON(i.claimText);
  } catch (e) {
    fieldErrors.claimText = e instanceof ClaimError ? e.message : String(e);
  }
  const sig = parseHex(i.signatureHex, 'The signature', 64);
  if (!sig.ok) fieldErrors.signatureHex = sig.error;
  try {
    contractDigest(i.contractId.trim());
  } catch {
    fieldErrors.contractId = 'Enter a valid contract address: 56 characters starting with C.';
  }

  let now = nowSeconds();
  if (i.timeMode === 'custom') {
    const t = parseU64(i.customTime, 'The time');
    if (t.ok) now = t.value;
    else fieldErrors.customTime = t.error;
  } else if (i.timeMode === 'issued' && claim) now = claim.issuedAt;

  if (Object.keys(fieldErrors).length || !claim || !sig.ok) return { fieldErrors, passphrase };
  return {
    fieldErrors,
    claim,
    passphrase,
    report: runVerification(claim, { networkPassphrase: passphrase, contractId: i.contractId.trim() }, sig.value, now),
  };
}

export function Verify() {
  const { verifyDraft, openInInspect } = useHandoff();
  const [inputs, setInputs] = useState<Inputs>(() =>
    verifyDraft
      ? fromDraft(verifyDraft)
      : fromVector(VECTORS.valid.find((v) => v.name === 'unique-id') ?? VECTORS.valid[0]!),
  );
  const [outcome, setOutcome] = useState<Outcome>(() => evaluate(inputs));
  const [stale, setStale] = useState(false);
  const [example, setExample] = useState('');
  const set = <K extends keyof Inputs>(key: K, value: Inputs[K]) => {
    setInputs((cur) => ({ ...cur, [key]: value }));
    setStale(true);
  };

  function run(e?: FormEvent) {
    e?.preventDefault();
    setOutcome(evaluate(inputs));
    setStale(false);
  }

  function load(name: string) {
    const v = ALL_VECTORS.find((x) => x.name === name);
    if (!v) return;
    const next = fromVector(v);
    setInputs(next);
    setOutcome(evaluate(next));
    setStale(false);
  }

  const { report, fieldErrors } = outcome;
  const failedStep = report?.steps.find((s) => s.status === 'fail');

  return (
    <div className="mx-auto grid max-w-[1360px] gap-6 px-4 py-6 sm:px-6 md:py-8">
      <PageHeader
        eyebrow="Step-by-Step Contract Order"
        title="Verify"
        lede="Run every check that can run off-chain, in the contract's exact order (1101–1109), and see where a claim fails and what to do next."
      >
        <Badge kind="local" />
        <span className="font-mono text-xs text-[var(--text-muted)]">Loaded from {inputs.source}</span>
      </PageHeader>

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <form className="grid gap-5 lg:col-span-6" onSubmit={run} aria-label="Claim to verify" noValidate>
          <section className="wb-card grid gap-4">
            <Field label="Load an example" hint="Each canonical test vector comes with its expected ledger timestamp.">
              {({ id, describedBy }) => (
                <div className="flex items-center gap-2">
                  <select
                    id={id}
                    className="wb-select"
                    aria-describedby={describedBy}
                    value={example}
                    onChange={(e) => setExample(e.target.value)}
                  >
                    <option value="">Choose a test vector…</option>
                    <optgroup label="Valid">
                      {VECTORS.valid.map((v) => (
                        <option key={v.name} value={v.name}>
                          {v.name}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Invalid">
                      {VECTORS.invalid.map((v) => (
                        <option key={v.name} value={v.name}>
                          {v.name} (expects {v.expected_error})
                        </option>
                      ))}
                    </optgroup>
                  </select>
                  <button
                    type="button"
                    disabled={!example}
                    onClick={() => load(example)}
                    className="inline-flex h-10 shrink-0 items-center rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--text)] transition hover:bg-[var(--surface-2)] disabled:opacity-50 cursor-pointer"
                  >
                    Load
                  </button>
                </div>
              )}
            </Field>

            <Field
              label="Claim JSON"
              hint="The on-chain Claim struct's field names. u64 values as strings or numbers."
              error={fieldErrors.claimText}
            >
              {({ id, describedBy, invalid }) => (
                <textarea
                  id={id}
                  rows={12}
                  className="wb-textarea"
                  spellCheck={false}
                  value={inputs.claimText}
                  aria-invalid={invalid}
                  aria-describedby={describedBy}
                  onChange={(e) => set('claimText', e.target.value)}
                />
              )}
            </Field>

            <Field label="Signature" hint="64 bytes as 128 hex digits." error={fieldErrors.signatureHex}>
              {({ id, describedBy, invalid }) => (
                <textarea
                  id={id}
                  rows={3}
                  className="wb-textarea"
                  spellCheck={false}
                  value={inputs.signatureHex}
                  aria-invalid={invalid}
                  aria-describedby={describedBy}
                  onChange={(e) => set('signatureHex', e.target.value)}
                />
              )}
            </Field>
          </section>

          <section className="wb-card grid gap-4">
            <fieldset className="m-0 grid min-w-0 gap-4 border-0 p-0">
              <legend className="mb-1 text-sm font-bold text-[var(--text)]">Verifier context</legend>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Network">
                  {({ id }) => (
                    <select
                      id={id}
                      className="wb-select"
                      value={inputs.network}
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
                {inputs.network === 'custom' ? (
                  <Field label="Network passphrase" error={fieldErrors.customPassphrase}>
                    {({ id, describedBy, invalid }) => (
                      <input
                        id={id}
                        type="text"
                        className="wb-input"
                        value={inputs.customPassphrase}
                        aria-invalid={invalid}
                        aria-describedby={describedBy}
                        onChange={(e) => set('customPassphrase', e.target.value)}
                      />
                    )}
                  </Field>
                ) : null}
              </div>

              <Field label="Verifying contract ID" error={fieldErrors.contractId}>
                {({ id, describedBy, invalid }) => (
                  <input
                    id={id}
                    type="text"
                    className="wb-input mono"
                    spellCheck={false}
                    autoComplete="off"
                    value={inputs.contractId}
                    aria-invalid={invalid}
                    aria-describedby={describedBy}
                    onChange={(e) => set('contractId', e.target.value)}
                  />
                )}
              </Field>

              <Field label="Check at" hint="The contract uses the ledger's close time.">
                {({ id }) => (
                  <select
                    id={id}
                    className="wb-select"
                    value={inputs.timeMode}
                    onChange={(e) => set('timeMode', e.target.value as TimeMode)}
                  >
                    <option value="now">The current time</option>
                    <option value="issued">The claim's issued_at</option>
                    <option value="custom">A Unix time I enter</option>
                  </select>
                )}
              </Field>

              {inputs.timeMode === 'custom' ? (
                <Field
                  label="Unix time (seconds)"
                  hint={/^\d+$/.test(inputs.customTime) ? unixToIso(BigInt(inputs.customTime)) : undefined}
                  error={fieldErrors.customTime}
                >
                  {({ id, describedBy, invalid }) => (
                    <input
                      id={id}
                      type="text"
                      inputMode="numeric"
                      className="wb-input mono"
                      value={inputs.customTime}
                      aria-invalid={invalid}
                      aria-describedby={describedBy}
                      onChange={(e) => set('customTime', e.target.value)}
                    />
                  )}
                </Field>
              ) : null}
            </fieldset>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0070F3] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#0058CC] cursor-pointer"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Verify
              </button>
              {stale ? (
                <span className="text-xs font-medium text-amber-700">
                  Inputs changed. Verify again to update the result.
                </span>
              ) : null}
            </div>
          </section>
        </form>

        <section className="grid gap-4 lg:col-span-6" aria-labelledby="verdict-title">
          <h2 id="verdict-title" className="visually-hidden">
            Result
          </h2>
          <div aria-live="polite">
            {Object.keys(fieldErrors).length ? (
              <Callout tone="warn" title="Fix the input before it can be verified">
                <ul className="m-0 list-disc pl-4">
                  {Object.values(fieldErrors).map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              </Callout>
            ) : report?.ok ? (
              <Callout tone="ok" title="Passes every check that can run off-chain">
                <p>
                  The contract can still refuse it with 1101 IssuerNotRegistered, 1105 NonceMismatch or 1106
                  ClaimAlreadyUsed: that state lives on-chain.
                </p>
              </Callout>
            ) : report?.failure ? (
              <Callout tone="bad" title={`Fails at step ${failedStep?.n ?? '?'}: ${report.failure.code}`}>
                <p>
                  {report.failure.onChainCode
                    ? `On-chain this is error ${report.failure.onChainCode}.`
                    : 'On-chain there is no error number: the host aborts the whole transaction.'}{' '}
                  {report.failure.message}.
                </p>
                <p>
                  <strong>Next step:</strong> {report.failure.nextStep}
                </p>
              </Callout>
            ) : report?.inputError ? (
              <Callout tone="warn" title={`Input problem: ${report.inputError.code}`}>
                <p>{report.inputError.message}</p>
              </Callout>
            ) : null}
          </div>

          {report ? (
            <section className="wb-card grid gap-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-sm font-bold text-[var(--text)]">Verification order</h3>
                <span className="font-mono text-xs text-[var(--text-muted)]">
                  Checked at {report.now.toString()} {unixToIso(report.now) ? `(${unixToIso(report.now)})` : ''}
                </span>
              </div>
              <StepList steps={report.steps} />
              {report.preimageHex ? (
                <div className="pt-1">
                  <button
                    type="button"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text)] transition hover:bg-[var(--surface-2)] cursor-pointer"
                    onClick={() =>
                      openInInspect({
                        preimageHex: report.preimageHex!,
                        signatureHex: inputs.signatureHex,
                        passphrase: outcome.passphrase,
                        contractId: inputs.contractId.trim(),
                        source: 'Verify',
                      })
                    }
                  >
                    <Search className="h-3.5 w-3.5 text-[#0070F3]" aria-hidden="true" />
                    Inspect the checked bytes
                  </button>
                </div>
              ) : null}
            </section>
          ) : null}
        </section>
      </div>
    </div>
  );
}
