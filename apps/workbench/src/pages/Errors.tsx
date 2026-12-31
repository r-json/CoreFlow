import { ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { CliNpmNote } from '../components/CliNpmNote';
import { Badge, Callout, CopyButton, Field, PageHeader } from '../components/ui';
import { CLI_NPX } from '../lib/cli';
import { repoLink } from '../lib/data';
import { EXAMPLE_ERRORS, HOST_ERRORS, KIT_ERRORS, SDK_ERRORS, lookupError, type ErrorEntry } from '../lib/errorCatalog';

const EXAMPLES = ['Error(Contract, #1106)', '1103', 'Error(Crypto, InvalidInput)', 'NonceMismatch'];

function ErrorTable({
  entries,
  caption,
  showCode = true,
}: {
  entries: ErrorEntry[];
  caption: string;
  showCode?: boolean;
}) {
  return (
    <div className="wb-table-wrap">
      <table className="wb-table">
        <caption className="visually-hidden">{caption}</caption>
        <thead>
          <tr>
            {showCode ? <th scope="col">Code</th> : null}
            <th scope="col">Name</th>
            <th scope="col">Meaning</th>
            <th scope="col">Next step</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((e) => (
            <tr key={`${e.scope}-${e.name}`}>
              {showCode ? <td className="mono font-semibold text-[#0070F3]">{e.code ?? 'none'}</td> : null}
              <th scope="row" className="min-w-[160px]">
                <code className="text-xs font-semibold text-[var(--text)]">{e.name}</code>
                {e.step ? (
                  <div className="mt-0.5 font-mono text-[11px] font-normal text-[var(--text-muted)]">Step {e.step}</div>
                ) : null}
              </th>
              <td className="text-xs leading-relaxed text-[var(--text)]">{e.meaning}</td>
              <td className="text-xs leading-relaxed text-[var(--text-muted)]">{e.nextStep}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Errors() {
  const [query, setQuery] = useState('');
  const result = lookupError(query);

  return (
    <div className="mx-auto grid max-w-[1360px] gap-6 px-4 py-6 sm:px-6 md:py-8">
      <PageHeader
        eyebrow="Deterministic Diagnostics · 1101–1109"
        title="Error codes"
        lede="Paste what stellar-cli, an RPC response, or a failing test printed. The Workbench maps it to the exact coreflow-attest error, Soroban host abort, or example code—with the CLI explain equivalent."
      >
        <Badge kind="local" />
        <a
          className="inline-flex items-center gap-1 font-mono text-xs font-medium text-[#0070F3] no-underline hover:underline"
          href={repoLink('docs/kit/claim-format.md#6-error-codes')}
          target="_blank"
          rel="noreferrer"
        >
          Spec section 6
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </a>
      </PageHeader>

      <section className="wb-card grid gap-4" aria-labelledby="lookup-title">
        <h2 id="lookup-title" className="text-base font-bold tracking-[-0.02em] text-[var(--text)]">
          Look up an error
        </h2>
        <Field
          label="Error text or code"
          hint="For example a line containing Error(Contract, #1106), a bare number, or an error name."
        >
          {({ id, describedBy }) => (
            <textarea
              id={id}
              rows={3}
              className="wb-textarea"
              spellCheck={false}
              aria-describedby={describedBy}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          )}
        </Field>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-[var(--text-muted)]">Try:</span>
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => setQuery(ex)}
              className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1 font-mono text-xs font-medium text-[var(--text)] transition hover:border-[#0070F3] hover:text-[#0070F3] cursor-pointer"
            >
              {ex}
            </button>
          ))}
        </div>

        <div aria-live="polite">
          {query.trim() === '' ? null : result ? (
            <div className="grid gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-[var(--text-muted)]">
                  Recognised <code className="font-semibold text-[var(--text)]">{result.matched}</code>.
                </p>
                {result.entries[0] ? (
                  <div className="flex items-center gap-2">
                    <code className="rounded bg-black px-2 py-1 font-mono text-xs text-neutral-200">
                      {CLI_NPX} explain {result.entries[0].code ?? result.entries[0].name}
                    </code>
                    <CopyButton
                      text={`${CLI_NPX} explain ${result.entries[0].code ?? result.entries[0].name}`}
                      label="Copy CLI"
                    />
                  </div>
                ) : null}
              </div>
              {result.entries[0] ? <CliNpmNote className="text-[var(--text-muted)]" /> : null}
              {result.caveat ? <Callout tone="warn">{result.caveat}</Callout> : null}
              {result.entries.map((e) => (
                <Callout
                  key={`${e.scope}-${e.name}`}
                  tone={e.scope === 'example' ? 'info' : 'bad'}
                  title={`${e.code ? `${e.code} ` : ''}${e.name}`}
                >
                  <p>{e.meaning}</p>
                  <p>
                    <strong>Next step:</strong> {e.nextStep}
                  </p>
                </Callout>
              ))}
            </div>
          ) : (
            <Callout tone="warn" title="No known error found">
              <p>
                Look for <code>Error(Contract, #N)</code> in the output. Host errors other than a bad signature come
                from Soroban itself, not from the kit.
              </p>
            </Callout>
          )}
        </div>
      </section>

      <section className="wb-card grid gap-3" aria-labelledby="kit-title">
        <div>
          <h2 id="kit-title" className="text-base font-bold text-[var(--text)]">
            coreflow-attest contract errors (1101–1109)
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            A reserved numeric range so verifier errors never collide with your host contract's own codes.
          </p>
        </div>
        <ErrorTable entries={KIT_ERRORS} caption="coreflow-attest error codes" />
      </section>

      <section className="wb-card grid gap-3" aria-labelledby="sdk-title">
        <div>
          <h2 id="sdk-title" className="text-base font-bold text-[var(--text)]">
            Off-chain only and host errors
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Reported by @coreflow/sdk before you submit, or by the Soroban host when an Ed25519 signature fails.
          </p>
        </div>
        <ErrorTable entries={[...SDK_ERRORS, ...HOST_ERRORS]} caption="Off-chain and host errors" showCode={false} />
      </section>

      <section className="wb-card grid gap-3" aria-labelledby="example-title">
        <div>
          <h2 id="example-title" className="text-base font-bold text-[var(--text)]">
            marketplace-hold example errors (1–7)
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            These belong to the worked marketplace-hold example contract. In your contract, numbers below 1101 mean
            whatever you define.
          </p>
        </div>
        <ErrorTable entries={EXAMPLE_ERRORS} caption="marketplace-hold error codes" />
      </section>
    </div>
  );
}
