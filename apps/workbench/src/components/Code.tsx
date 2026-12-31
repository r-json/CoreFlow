import { Fragment } from 'react';

const RULES: [string, string][] = [
  ['c', '\\/\\/[^\\n]*'],
  ['s', '\'[^\'\\n]*\'|"[^"\\n]*"|`[^`]*`'],
  [
    'k',
    '\\b(?:import|from|const|let|mut|pub|fn|use|impl|struct|return|await|async|if|else|new|for|type|export|self|Self)\\b|#\\[[^\\]]+\\]',
  ],
  ['n', '\\b\\d[\\d_]*n?\\b'],
  ['t', '\\b[A-Z][A-Za-z0-9]*\\b'],
];
const TOKENS = new RegExp(RULES.map(([name, src]) => `(?<${name}>${src})`).join('|'), 'g');

/** Light-weight colouring for the short Rust and TypeScript samples. Copied text is unchanged. */
export function Code({ children, label }: { children: string; label: string }) {
  const out = [];
  let last = 0;
  for (const m of children.matchAll(TOKENS)) {
    const kind = Object.entries(m.groups ?? {}).find(([, v]) => v !== undefined)?.[0];
    out.push(children.slice(last, m.index));
    out.push(
      <span key={m.index} className={`tok-${kind}`}>
        {m[0]}
      </span>,
    );
    last = m.index + m[0].length;
  }
  out.push(children.slice(last));
  return (
    <pre className="m-0 overflow-x-auto p-5 font-mono text-sm leading-relaxed" tabIndex={0} aria-label={label}>
      <code>
        {out.map((part, i) => (
          <Fragment key={i}>{part}</Fragment>
        ))}
      </code>
    </pre>
  );
}
