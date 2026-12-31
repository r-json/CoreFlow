import { useState, type CSSProperties, type ReactNode } from 'react';
import { SCAFFOLD_CMD } from '../../lib/cli';
import { CREATE_OUTPUT, EXPLAIN_ARGS, EXPLAIN_OUTPUT } from '../../lib/cliSamples';
import { hrefFor } from '../../lib/router';
import { CliNpmNote } from '../CliNpmNote';

function Output({ text, label }: { text: string; label: string }) {
  return (
    <div className="relative">
      <pre
        tabIndex={0}
        aria-label={label}
        className="cascade m-0 h-64 overflow-auto px-6 pb-10 pt-4 font-mono text-[0.8125rem] leading-relaxed text-[#b9b9c2]"
      >
        {text.split('\n').map((line, i) => (
          <span key={i} className="block" style={{ '--i': i } as CSSProperties}>
            {line || ' '}
          </span>
        ))}
      </pre>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#080808] to-transparent" />
    </div>
  );
}

const Pill = ({ children }: { children: ReactNode }) => <code className="oled-pill">{children}</code>;

const TRAVEL: ReactNode[] = [
  <>
    The school’s server signs 256 bytes with <Pill>signClaim</Pill>. It pays no network fee.
  </>,
  <>
    Your contract calls <Pill>verify_claim</Pill>, which checks who signed, for which contract, and whether it has
    expired.
  </>,
  <>
    It records the claim in <Pill>CfaUsed</Pill>, so sending it again fails with <Pill>1106</Pill>.
  </>,
];

export function DeveloperSection() {
  const [copied, setCopied] = useState(false);
  return (
    <section className="bg-black text-white">
      <div className="mx-auto max-w-5xl px-4 py-20 sm:px-6 sm:py-28">
        <h2 className="max-w-3xl text-balance text-3xl font-bold tracking-[-0.03em] sm:text-5xl sm:leading-[1.08]">
          Built on an open-source kit you can use yourself.
        </h2>
        <p className="mt-4 max-w-2xl text-lg text-[#a6a6ad]">
          Sign a fact on your server and check it inside a Soroban contract. One command gives you a working project
          with tests.
        </p>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(SCAFFOLD_CMD).then(() => setCopied(true));
          }}
          className="mt-7 flex max-w-full cursor-pointer items-center gap-4 rounded-full border border-[#2a2a2d] bg-[#141414] py-2.5 pl-5 pr-4 text-left font-mono text-sm hover:border-[#4a4a50]"
        >
          <span className="[overflow-wrap:anywhere]">{SCAFFOLD_CMD}</span>
          <span className="shrink-0 font-sans text-[#6cb6ff]" aria-live="polite">
            {copied ? 'Copied' : 'Copy'}
          </span>
        </button>
        <CliNpmNote className="mt-3 text-[#a6a6ad] [&_a]:text-white" />

        <div className="mt-12 grid gap-4 md:grid-cols-2">
          <div className="oled-card min-w-0">
            <h3 className="px-6 pt-6 text-lg font-bold">Start a project</h3>
            <Output label="Output of coreflow create" text={CREATE_OUTPUT} />
          </div>
          <div className="oled-card min-w-0">
            <h3 className="px-6 pt-6 text-lg font-bold">Look up a refusal</h3>
            <Output label={`Output of coreflow ${EXPLAIN_ARGS}`} text={EXPLAIN_OUTPUT} />
          </div>
        </div>

        <div className="mt-16 grid gap-8 md:grid-cols-[1fr_1.4fr] md:gap-16">
          <h3 className="text-2xl font-bold tracking-[-0.025em]">How one confirmation travels</h3>
          <ol className="m-0 list-none p-0">
            {TRAVEL.map((t, i) => (
              <li
                key={i}
                className="relative border-l border-[#2a2a2d] pb-9 pl-8 leading-loose text-[#d5d5da] last:pb-0"
              >
                <span className="absolute -left-[5px] top-3 h-[9px] w-[9px] rounded-full bg-white" aria-hidden="true" />
                {t}
              </li>
            ))}
          </ol>
        </div>
        <a
          href={hrefFor('developers')}
          className="mt-12 inline-flex min-h-12 items-center rounded-full bg-white px-6 font-medium text-black no-underline hover:bg-[#dedee3]"
        >
          Open developer tools
        </a>
      </div>
    </section>
  );
}
