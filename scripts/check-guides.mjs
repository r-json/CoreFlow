#!/usr/bin/env node
/**
 * Run every command in the guides, so they cannot go out of date.
 *
 *   node scripts/check-guides.mjs              offline commands (CI)
 *   node scripts/check-guides.mjs --testnet    also the ones marked <!-- testnet -->
 *   node scripts/check-guides.mjs --only cli,replay
 *
 * Each ```bash block runs in order, one shell per guide, stopping at the first failure.
 * Each line of a ```text block must appear in the output of the block before it.
 * `git clone` of this repository is redirected to this checkout, so a pull
 * request is tested against its own code. Only committed code is cloned.
 */
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const GUIDES = ['getting-started', 'cli', 'rpc', 'encoding', 'replay', 'troubleshooting'];
const args = process.argv.slice(2);
const testnet = args.includes('--testnet');
const only = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : GUIDES;
const unknown = only.filter((name) => !GUIDES.includes(name));
if (unknown.length > 0) throw new Error(`Unknown guide: ${unknown.join(', ')}`);

/** The blocks of a guide: { line, lang, body, testnet }. */
function blocks(markdown) {
  const found = [];
  const lines = markdown.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const open = /^```(\w+)\s*$/.exec(lines[i]);
    if (!open) continue;
    const start = i;
    while (++i < lines.length && lines[i] !== '```');
    if (i === lines.length) throw new Error(`Unclosed block at line ${start + 1}`);
    found.push({
      line: start + 1,
      lang: open[1],
      body: lines.slice(start + 1, i).join('\n'),
      testnet: lines[start - 1]?.trim() === '<!-- testnet -->',
    });
  }
  return found;
}

const work = mkdtempSync(path.join(tmpdir(), 'coreflow-guides-'));
const env = {
  ...process.env,
  GIT_CONFIG_COUNT: '1',
  GIT_CONFIG_KEY_0: `url.file://${ROOT}.insteadOf`,
  GIT_CONFIG_VALUE_0: 'https://github.com/r-json/CoreFlow.git',
  // `npx` must use the packages the guide installed, never download one.
  npm_config_yes: 'false',
  npm_config_audit: 'false',
  npm_config_fund: 'false',
  // Throwaway Stellar keys go here, never into the real key store.
  XDG_CONFIG_HOME: path.join(work, 'config'),
};

const first = path.join(work, 'getting-started');
let failures = 0;
let ran = 0;
let skipped = 0;

function run(name, cwd, stopAfter = Infinity) {
  const all = blocks(readFileSync(path.join(ROOT, 'docs/kit', `${name}.md`), 'utf8'));
  const MARK = '@@coreflow-guide-block';
  const steps = [];
  for (const [i, block] of all.entries()) {
    if (block.lang !== 'bash') continue;
    if (steps.length === stopAfter) break;
    if (block.testnet && !testnet) {
      skipped++;
      continue;
    }
    const expected = all[i + 1]?.lang === 'text' ? all[i + 1].body.split('\n').map((l) => l.trim()).filter(Boolean) : [];
    steps.push({ ...block, expected });
  }
  if (steps.length === 0) return;
  const script = ['set -euo pipefail', ...steps.flatMap((s, i) => [`echo "${MARK} ${i}"`, s.body]), `echo "${MARK} end"`].join('\n');
  const result = spawnSync('bash', ['-c', `exec 2>&1\n${script}`], { cwd, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const outputs = result.stdout.split(new RegExp(`^${MARK} (?:\\d+|end)\\n`, 'm')).slice(1);
  steps.forEach((step, i) => {
    const where = `docs/kit/${name}.md:${step.line}`;
    const output = outputs[i];
    if (output === undefined) return;
    const finished = outputs[i + 1] !== undefined;
    const missing = finished ? step.expected.filter((line) => !output.includes(line)) : [];
    ran++;
    if (finished && missing.length === 0) return console.log(`ok    ${where}`);
    failures++;
    console.log(`FAIL  ${where}${finished ? `\n  not in the output: ${missing.join('\n  not in the output: ')}` : ' (a command failed)'}`);
    console.log(output.split('\n').slice(-25).map((l) => `    ${l}`).join('\n'));
  });
  if (result.status !== 0 && failures === 0) throw new Error(`${name}: bash exited with ${result.status}`);
}

try {
  mkdirSync(first);
  // The first two blocks of Getting started install the tool for every guide.
  run('getting-started', first, only.includes('getting-started') ? Infinity : 2);
  for (const name of only.filter((n) => n !== 'getting-started')) {
    if (failures > 0) break;
    const cwd = path.join(work, name);
    mkdirSync(cwd);
    for (const file of ['package.json', 'package-lock.json']) cpSync(path.join(first, file), path.join(cwd, file));
    for (const dir of ['node_modules', 'CoreFlow']) symlinkSync(path.join(first, dir), path.join(cwd, dir));
    run(name, cwd);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
console.log(`\n${ran - failures} blocks passed, ${failures} failed${skipped ? `, ${skipped} need --testnet` : ''}`);
process.exit(failures > 0 ? 1 : 0);
