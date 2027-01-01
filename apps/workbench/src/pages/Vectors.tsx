import { comparePreimages, fromHex } from '@coreflow/sdk';
import { ExternalLink, RefreshCw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge, Callout, CodeBlock, Field, PageHeader, Status } from '../components/ui';
import { prettyJSON, vectorClaimJSON } from '../lib/claims';
import { VECTORS, repoLink } from '../lib/data';
import { cleanHex, parseHex } from '../lib/format';
import { runAllVectors, type VectorResult } from '../lib/vectorRunner';
import { useHandoff } from '../state';

function ConformanceHelper() {
  const [name, setName] = useState(VECTORS.valid[0]!.name);
  const [theirs, setTheirs] = useState('');
  const [theirSig, setTheirSig] = useState('');
  const vector = VECTORS.valid.find((v) => v.name === name)!;
  const issuer = VECTORS.issuers.find((i) => i.public_key_hex === vector.claim.issuer_hex);

  const preimageResult = useMemo(() => {
    if (!theirs.trim()) return undefined;
    const parsed = parseHex(theirs, 'Your preimage', 256);
    if (!parsed.ok) return { error: parsed.error };
    return { diffs: comparePreimages(fromHex(vector.preimage_hex!), parsed.value) };
  }, [theirs, vector]);

  const sigResult = useMemo(() => {
    if (!theirSig.trim()) return undefined;
    const parsed = parseHex(theirSig, 'Your signature', 64);
    if (!parsed.ok) return { error: parsed.error };
    return { match: cleanHex(theirSig) === vector.signature_hex };
  }, [theirSig, vector]);

  return (
    <section className="wb-card grid gap-4" aria-labelledby="conformance-title">
      <div>
        <h2 id="conformance-title" className="text-base font-bold tracking-[-0.02em] text-[var(--text)]">
          Check another implementation
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
          Writing a signer in Go, Python, or Rust? Feed it a vector's inputs, paste its preimage and signature here, and
          see which fields disagree. Ed25519 signatures are deterministic, so with the public test seed they must match
          byte for byte.
        </p>
      </div>

      <Field label="Valid vector">
        {({ id }) => (
          <select id={id} className="wb-select" value={name} onChange={(e) => setName(e.target.value)}>
            {VECTORS.valid.map((v) => (
              <option key={v.name} value={v.name}>
                {v.name}: {v.description}
              </option>
            ))}
          </select>
        )}
      </Field>

      <CodeBlock
        title="Inputs for your implementation"
        code={prettyJSON({
          network_passphrase: vector.context.network_passphrase,
          contract_id: vector.context.contract_id,
          issuer_seed_hex: issuer?.seed_hex,
          claim: vector.claim,
        })}
        copyLabel="Copy inputs"
      />

      <Field
        label="Your preimage (hex)"
        error={preimageResult && 'error' in preimageResult ? preimageResult.error : undefined}
      >
        {({ id, describedBy, invalid }) => (
          <textarea
            id={id}
            rows={4}
            className="wb-textarea"
            spellCheck={false}
            value={theirs}
            aria-invalid={invalid}
            aria-describedby={describedBy}
            onChange={(e) => setTheirs(e.target.value)}
          />
        )}
      </Field>

      <Field
        label="Your signature (hex, optional)"
        error={sigResult && 'error' in sigResult ? sigResult.error : undefined}
      >
        {({ id, describedBy, invalid }) => (
          <textarea
            id={id}
            rows={2}
            className="wb-textarea"
            spellCheck={false}
            value={theirSig}
            aria-invalid={invalid}
            aria-describedby={describedBy}
            onChange={(e) => setTheirSig(e.target.value)}
          />
        )}
      </Field>

      <div aria-live="polite" className="grid gap-2.5">
        {preimageResult && 'diffs' in preimageResult ? (
          preimageResult.diffs!.length === 0 ? (
            <Callout tone="ok" title="Your preimage is byte-identical to the vector" />
          ) : (
            <Callout
              tone="bad"
              title={`Your preimage differs in ${preimageResult.diffs!.length} field${preimageResult.diffs!.length > 1 ? 's' : ''}`}
            >
              <ul className="m-0 list-disc pl-4">
                {preimageResult.diffs!.map((d) => (
                  <li key={d.name}>
                    <code>{d.name}</code> (bytes {d.offset}–{d.offset + d.size - 1})
                  </li>
                ))}
              </ul>
            </Callout>
          )
        ) : null}
        {sigResult && 'match' in sigResult ? (
          sigResult.match ? (
            <Callout tone="ok" title="Your signature equals the vector's signature" />
          ) : (
            <Callout tone="bad" title="Your signature differs from the vector's signature">
              <p>If the preimage matches, check that you sign the raw 256 bytes with no prefix or prehash.</p>
            </Callout>
          )
        ) : null}
      </div>
    </section>
  );
}

export function Vectors() {
  const [results, setResults] = useState<VectorResult[]>(() => runAllVectors());
  const [ranAt, setRanAt] = useState(() => new Date());
  const [filter, setFilter] = useState<'all' | 'valid' | 'invalid'>('all');
  const { openInInspect, openInVerify } = useHandoff();

  const passed = results.filter((r) => r.ok).length;
  const validCount = results.filter((r) => r.kind === 'valid').length;
  const invalidCount = results.filter((r) => r.kind === 'invalid').length;
  const visible = filter === 'all' ? results : results.filter((r) => r.kind === filter);

  return (
    <div className="mx-auto grid max-w-[1360px] gap-6 px-4 py-6 sm:px-6 md:py-8">
      <PageHeader
        title="Test vectors"
        lede="All 16 shared cross-language vectors (6 valid, 10 invalid) come from an independent reference encoder sharing zero code with coreflow-attest or @coreflow/sdk. Run live in this tab."
      >
        <Badge kind="local" />
        <a
          className="inline-flex items-center gap-1 font-mono text-xs font-medium text-[var(--accent-text)] no-underline hover:underline"
          href={repoLink('packages/test-vectors/vectors/claim-v1.json')}
          target="_blank"
          rel="noreferrer"
        >
          claim-v1.json
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </a>
      </PageHeader>

      <section className="wb-card grid gap-4" aria-labelledby="run-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div aria-live="polite">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 id="run-title" className="text-lg font-bold tracking-[-0.02em] text-[var(--text)]">
                {passed} of {results.length} vectors pass
              </h2>
              <span className="rounded-full border border-[var(--ok-bright)]/30 bg-[var(--ok-bright)]/10 px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--ok)]">
                {validCount} valid · {invalidCount} invalid
              </span>
            </div>
            <p className="mt-0.5 font-mono text-xs text-[var(--text-muted)]">
              Executed locally at {ranAt.toLocaleTimeString()} through @coreflow/sdk.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-1 text-xs">
              {(
                [
                  { id: 'all', label: `All (${results.length})` },
                  { id: 'valid', label: `Valid (${validCount})` },
                  { id: 'invalid', label: `Invalid (${invalidCount})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={`rounded-lg px-2.5 py-1 font-semibold transition cursor-pointer ${
                    filter === f.id
                      ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setResults(runAllVectors());
                setRanAt(new Date());
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] transition hover:bg-[var(--surface-2)] cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Run again
            </button>
          </div>
        </div>

        <div className="wb-table-wrap">
          <table className="wb-table">
            <caption className="visually-hidden">Result of each test vector</caption>
            <thead>
              <tr>
                <th scope="col">Vector</th>
                <th scope="col">Expectation</th>
                <th scope="col">Result</th>
                <th scope="col">Open</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={`${r.kind}-${r.vector.name}`}>
                  <th scope="row" className="min-w-[180px]">
                    <div className="flex items-center gap-2">
                      <code className="text-xs font-semibold text-[var(--text)]">{r.vector.name}</code>
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-xs font-semibold uppercase ${
                          r.kind === 'valid'
                            ? 'bg-[var(--ok-bright)]/12 text-[var(--ok)]'
                            : 'bg-[var(--bad-bright)]/12 text-[var(--bad)]'
                        }`}
                      >
                        {r.kind}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs font-normal text-[var(--text-muted)]">
                      {r.kind === 'valid' ? r.vector.description : r.vector.reason}
                    </div>
                  </th>
                  <td className="text-xs text-[var(--text)]">{r.expectation}</td>
                  <td>
                    {r.ok ? <Status kind="pass">Pass</Status> : <Status kind="fail">Fail</Status>}
                    <ul className="mt-1 list-disc pl-4 text-xs text-[var(--text-muted)]">
                      {r.checks.map((c) => (
                        <li key={c.label}>
                          <span className="visually-hidden">{c.ok ? 'passed: ' : 'failed: '}</span>
                          {c.label}
                          {c.detail ? ` (${c.detail})` : ''}
                        </li>
                      ))}
                    </ul>
                  </td>
                  <td>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={`Verify ${r.vector.name}`}
                        className="rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1 text-xs font-semibold text-[var(--text)] transition hover:border-[var(--accent)] hover:text-[var(--accent-text)] cursor-pointer"
                        onClick={() =>
                          openInVerify({
                            claimJSON: prettyJSON(vectorClaimJSON(r.vector.claim)),
                            signatureHex: r.vector.signature_hex,
                            passphrase: r.vector.context.network_passphrase,
                            contractId: r.vector.context.contract_id,
                            at: r.vector.now,
                            source: `test vector "${r.vector.name}"`,
                          })
                        }
                      >
                        Verify
                      </button>
                      {r.preimageHex ? (
                        <button
                          type="button"
                          aria-label={`Inspect ${r.vector.name}`}
                          className="rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1 text-xs font-semibold text-[var(--text)] transition hover:border-[var(--accent)] hover:text-[var(--accent-text)] cursor-pointer"
                          onClick={() =>
                            openInInspect({
                              preimageHex: r.preimageHex!,
                              signatureHex: r.vector.signature_hex,
                              passphrase: r.vector.context.network_passphrase,
                              contractId: r.vector.context.contract_id,
                              source: `test vector "${r.vector.name}"`,
                            })
                          }
                        >
                          Inspect
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-[var(--text-muted)]">
          For invalid vectors, Inspect opens the preimage the verifier would build. Signature vectors fail there because
          the issuer signed different bytes.
        </p>
      </section>

      <ConformanceHelper />
    </div>
  );
}
