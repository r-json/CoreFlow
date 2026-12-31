import { BookCheck, Bug, FileCheck2, FlaskConical, ScanSearch, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Code } from '../components/Code';
import { Button, Glyph, Group, Row, Title } from '../components/kit';
import { CopyButton } from '../components/ui';
import { CLI_FROM_REPO_URL, SCAFFOLD_CMD } from '../lib/cli';
import {
  CLI_COMMANDS,
  DEBUG_SAMPLE,
  SCAFFOLD_SAMPLE,
  VERIFY_ARGS,
  VERIFY_EXPIRED_OUTPUT,
  VERIFY_PASS_OUTPUT,
} from '../lib/cliSamples';
import { hrefFor, type Route } from '../lib/router';
import { RUST_SNIPPET, TS_SNIPPET } from '../lib/snippets';

const TOOLS: { route: Route; title: string; detail: string; icon: typeof Bug; color: string }[] = [
  {
    route: 'compose',
    title: 'Compose',
    detail: 'Build and sign a test claim, then try to break it',
    icon: ShieldCheck,
    color: 'blue',
  },
  {
    route: 'verify',
    title: 'Verify',
    detail: 'See which check a claim fails, and why',
    icon: FileCheck2,
    color: 'green',
  },
  {
    route: 'inspect',
    title: 'Inspect',
    detail: 'Read or compare the 256 signed bytes, field by field',
    icon: ScanSearch,
    color: 'purple',
  },
  {
    route: 'errors',
    title: 'Error codes',
    detail: 'What each contract error means and how to fix it',
    icon: Bug,
    color: 'orange',
  },
  {
    route: 'vectors',
    title: 'Test vectors',
    detail: '16 shared cases that every implementation must match',
    icon: FlaskConical,
    color: 'gray',
  },
  {
    route: 'evidence',
    title: 'Testnet evidence',
    detail: 'Recorded contract runs with their transactions',
    icon: BookCheck,
    color: 'gray',
  },
];

const SAMPLES = [
  { id: 'server', label: 'Your server', text: TS_SNIPPET },
  { id: 'contract', label: 'Your contract', text: RUST_SNIPPET },
] as const;

export function Developers() {
  const [sample, setSample] = useState<(typeof SAMPLES)[number]['id']>('server');
  const [expired, setExpired] = useState(false);
  const active = SAMPLES.find((s) => s.id === sample)!;

  return (
    <div className="mx-auto grid w-full max-w-4xl content-start gap-10 px-4 py-7 sm:px-8 sm:py-10">
      <Title lede="Sign a fact on your server. A Soroban contract checks it before it acts. This open-source kit does both halves, on Stellar Testnet.">
        Developers
      </Title>

      <section className="grid min-w-0 gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-[var(--fill)] p-0.5" role="tablist" aria-label="Code sample">
            {SAMPLES.map((s) => (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={s.id === sample}
                onClick={() => setSample(s.id)}
                className={`cursor-pointer rounded-lg px-4 py-1.5 text-sm ${
                  s.id === sample ? 'bg-[var(--surface)] font-medium shadow-sm' : 'text-[var(--text-muted)]'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
          <CopyButton text={active.text} label="Copy" />
        </div>
        <div className="overflow-hidden rounded-2xl bg-[var(--surface)]">
          <Code label={`Sample for ${active.label.toLowerCase()}`}>{active.text}</Code>
        </div>
      </section>

      <Group title="Tools" note="These run in your browser and send nothing. Use test keys only.">
        {TOOLS.map((t) => (
          <Row
            key={t.route}
            href={hrefFor(t.route)}
            lead={<Glyph icon={t.icon} color={t.color} />}
            title={t.title}
            detail={t.detail}
          />
        ))}
      </Group>

      <section className="grid min-w-0 gap-3">
        <h2 className="text-xl font-bold tracking-[-0.018em]">Command line</h2>
        <p className="text-[var(--text-muted)]">
          The CLI has {CLI_COMMANDS.length} commands: {CLI_COMMANDS.join(', ')}. It is not on npm yet, so{' '}
          <a href={CLI_FROM_REPO_URL} target="_blank" rel="noreferrer" className="text-[var(--accent-text)]">
            run it from the repository
          </a>
          .
        </p>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[var(--surface)] py-3 pl-5 pr-3">
          <code className="min-w-0 text-sm [overflow-wrap:anywhere]">{SCAFFOLD_CMD}</code>
          <CopyButton text={SCAFFOLD_CMD} label="Copy" />
        </div>
        <Terminal title="Start a project" text={SCAFFOLD_SAMPLE} />
        <div className="overflow-hidden rounded-2xl bg-[var(--surface)]">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-3">
            <code className="text-sm">coreflow {VERIFY_ARGS}</code>
            <span className="flex items-center gap-3">
              <span className={`text-sm ${expired ? 'text-[var(--bad)]' : 'text-[var(--ok)]'}`}>
                {expired ? 'Exit 1' : 'Exit 0'}
              </span>
              <Button look="secondary" onClick={() => setExpired((v) => !v)}>
                {expired ? 'Back to a valid claim' : 'Try an expired claim'}
              </Button>
            </span>
          </div>
          <Output text={expired ? VERIFY_EXPIRED_OUTPUT : VERIFY_PASS_OUTPUT} label="Output of coreflow verify" />
        </div>
        <Terminal title="Find out what went wrong" text={DEBUG_SAMPLE} />
      </section>

      <section className="grid gap-8 sm:grid-cols-2">
        <div>
          <h2 className="text-xl font-bold tracking-[-0.018em]">What the contract checks</h2>
          <ul className="m-0 mt-3 grid list-disc gap-2 pl-5 text-[var(--text-muted)]">
            <li>An issuer you registered signed it</li>
            <li>It was signed for this contract and this network</li>
            <li>It has not expired</li>
            <li>It has not been used before</li>
          </ul>
        </div>
        <div>
          <h2 className="text-xl font-bold tracking-[-0.018em]">What it cannot check</h2>
          <ul className="m-0 mt-3 grid list-disc gap-2 pl-5 text-[var(--text-muted)]">
            <li>Whether the issuer told the truth</li>
            <li>Whether your signing key was stolen. If it was, revoke it</li>
            <li>That the claim fits your app. Check its type and subject yourself</li>
          </ul>
        </div>
      </section>
    </div>
  );
}

function Terminal({ title, text }: { title: string; text: string }) {
  return (
    <details className="overflow-hidden rounded-2xl bg-[var(--surface)]">
      <summary className="cursor-pointer px-5 py-3.5 font-medium">{title}</summary>
      <Output text={text} label={title} />
    </details>
  );
}

function Output({ text, label }: { text: string; label: string }) {
  return (
    <pre
      className="m-0 max-h-96 overflow-auto whitespace-pre-wrap p-5 font-mono text-xs leading-relaxed [overflow-wrap:anywhere]"
      tabIndex={0}
      aria-label={label}
    >
      {text}
    </pre>
  );
}
