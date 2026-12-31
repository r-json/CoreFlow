import { useState } from 'react';
import { CoreFlowMark } from '../components/BrandMark';
import { Button, LinkButton } from '../components/kit';

const FILE = (name: string) => `./brand/${name}.svg`;
const PNG = (name: string) => `./brand/png/${name}.png`;

const VERSIONS: { file: string; name: string; use: string; dark?: boolean }[] = [
  { file: 'logo-color-on-light', name: 'Logo, full colour', use: 'First choice on light backgrounds' },
  { file: 'logo-color-on-dark', name: 'Logo, full colour', use: 'First choice on dark backgrounds', dark: true },
  { file: 'logo-black', name: 'Logo, solid black', use: 'One-colour print and stamps' },
  { file: 'logo-white', name: 'Logo, solid white', use: 'One colour on dark backgrounds', dark: true },
  { file: 'mark-color', name: 'Mark, full colour', use: 'Where the name is already nearby' },
  { file: 'mark-outline-black', name: 'Mark, outline', use: 'Large sizes only' },
  { file: 'mark-outline-blue', name: 'Mark, blue outline', use: 'Large sizes only' },
  { file: 'mark-outline-white', name: 'Mark, white outline', use: 'Large sizes on dark backgrounds', dark: true },
  { file: 'mark-black', name: 'Mark, solid black', use: 'One-colour print and stamps' },
  { file: 'mark-white', name: 'Mark, solid white', use: 'One colour on dark backgrounds', dark: true },
  { file: 'app-icon-light', name: 'App icon', use: 'App stores and profile pictures' },
  { file: 'app-icon-dark', name: 'App icon, dark', use: 'App stores and profile pictures', dark: true },
];

const COLOURS = [
  { name: 'Azure', from: '#006EFF', to: '#009EFE' },
  { name: 'Harbor', from: '#0E4F96', to: '#0C6696' },
  { name: 'Sky', from: '#009AFF', to: '#01C9FE' },
  { name: 'Core', from: '#FF007A', to: '#7A00FE' },
  { name: 'Brace', from: '#E8E8EA', to: '#E8E8EA' },
  { name: 'Ink', from: '#1D1D1F', to: '#1D1D1F' },
];

const RULES = [
  'Leave clear space on every side, as wide as the hole in the ring.',
  'Keep the mark at least 24 px wide, the logo with the name 80 px, and outlines 96 px.',
  'Use a one-colour version on photos and busy backgrounds.',
  'Do not stretch, tilt, recolour or add shadows.',
];

const H2 = 'text-2xl font-bold tracking-[-0.028em] sm:text-4xl';

export function Brand() {
  const [run, setRun] = useState(0);
  return (
    <div className="mx-auto max-w-5xl px-4 pb-24 pt-14 sm:px-6 sm:pt-20">
      <div className="grid items-center gap-10 md:grid-cols-[1.1fr_1fr]">
        <div>
          <h1 className="text-4xl font-bold leading-[1.06] tracking-[-0.038em] sm:text-6xl">CoreFlow brand kit</h1>
          <p className="mt-4 max-w-lg text-lg text-[var(--text-muted)]">
            Two loops, one centre and a pair of code braces. Both halves are mirror images around the ring.
          </p>
          <LinkButton large className="mt-7" href="./brand/coreflow-brand-kit.zip" download>
            Download all files
          </LinkButton>
        </div>
        <div className="grid justify-items-center gap-3">
          <CoreFlowMark key={run} draw className="h-auto w-full max-w-sm" />
          <Button look="plain" onClick={() => setRun((n) => n + 1)}>
            Play again
          </Button>
        </div>
      </div>

      <h2 className={`${H2} mt-24`}>Versions</h2>
      <ul className="m-0 mt-8 grid list-none gap-x-5 gap-y-8 p-0 sm:grid-cols-2 lg:grid-cols-3">
        {VERSIONS.map((v) => (
          <li key={v.file}>
            <div
              className={`grid h-44 place-items-center rounded-2xl border border-[var(--border)] p-8 ${
                v.file.startsWith('app-icon') ? 'bg-[var(--bg-subtle)]' : v.dark ? 'bg-[#0b0b0c]' : 'bg-white'
              }`}
            >
              <img
                src={FILE(v.file)}
                alt=""
                className={
                  v.file.startsWith('app-icon') ? 'h-28 w-28 rounded-3xl border border-black/10' : 'w-full max-w-56'
                }
              />
            </div>
            <p className="mt-3 font-medium">{v.name}</p>
            <p className="text-sm text-[var(--text-muted)]">{v.use}</p>
            <p className="flex gap-4 text-sm">
              <a
                href={FILE(v.file)}
                download
                aria-label={`${v.name}, ${v.use}, SVG`}
                className="py-1 text-[var(--accent-text)]"
              >
                SVG
              </a>
              <a
                href={PNG(v.file)}
                download
                aria-label={`${v.name}, ${v.use}, PNG`}
                className="py-1 text-[var(--accent-text)]"
              >
                PNG
              </a>
            </p>
          </li>
        ))}
      </ul>

      <h2 className={`${H2} mt-24`}>Colours</h2>
      <ul className="m-0 mt-8 grid list-none grid-cols-2 gap-5 p-0 sm:grid-cols-3 lg:grid-cols-6">
        {COLOURS.map((c) => (
          <li key={c.name}>
            <div
              className="h-24 rounded-2xl border border-[var(--border)]"
              style={{ background: `linear-gradient(135deg, ${c.from}, ${c.to})` }}
            />
            <p className="mt-2 font-medium">{c.name}</p>
            <p className="font-mono text-[0.8125rem] text-[var(--text-muted)]">
              {c.from}
              {c.to === c.from ? null : (
                <>
                  <br />
                  {c.to}
                </>
              )}
            </p>
          </li>
        ))}
      </ul>

      <div className="mt-24 grid gap-14 md:grid-cols-2">
        <section>
          <h2 className={H2}>Type</h2>
          <p className="mt-6 text-5xl font-semibold tracking-[-0.035em]" style={{ fontFamily: "'Inter Variable'" }}>
            Inter Semibold
          </p>
          <p className="mt-2 text-[var(--text-muted)]">For the name and headings. Use Inter Regular for text.</p>
          <p className="mt-6 text-2xl" style={{ fontFamily: "'JetBrains Mono'" }}>
            JetBrains Mono
          </p>
          <p className="mt-2 text-[var(--text-muted)]">For code.</p>
        </section>
        <section>
          <h2 className={H2}>Rules</h2>
          <ul className="m-0 mt-6 grid list-disc gap-3 pl-5">
            {RULES.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
