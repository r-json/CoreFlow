#!/usr/bin/env node
/**
 * Proof that the property suite catches encoder bugs. Each seeded fault is
 * applied to src/encode.ts in a temporary copy of the package, and the property
 * tests must then fail. Exits 1 if the clean copy fails or a fault goes unnoticed.
 */
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const FAULTS = [
  ['nonce written little-endian', 'view.setBigUint64(200, nonce);', 'view.setBigUint64(200, nonce, true);'],
  ['subject replaced by claim_type', 'out.set(claim.subject, 134);', 'out.set(claim.claimType, 134);'],
  ['expires_at replaced by issued_at', 'view.setBigUint64(248, claim.expiresAt);', 'view.setBigUint64(248, claim.issuedAt);'],
];

const pkgRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const root = mkdtempSync(join(tmpdir(), 'sdk-encoder-fault-'));
const pkg = join(root, 'packages', 'sdk');
const target = join(pkg, 'src', 'encode.ts');

function propertyTests() {
  const args = [join(pkgRoot, 'node_modules/vitest/vitest.mjs'), 'run', 'test/property.test.ts', '--reporter=json'];
  const env = { ...process.env, COREFLOW_PROPERTY_RUNS: '1000' };
  const { status, stdout } = spawnSync(process.execPath, args, { cwd: pkg, env, encoding: 'utf8', maxBuffer: 1 << 26 });
  const report = JSON.parse(stdout.slice(stdout.indexOf('{')));
  return { passed: status === 0, failed: report.numFailedTests };
}

try {
  mkdirSync(pkg, { recursive: true });
  cpSync(pkgRoot, pkg, { recursive: true, filter: (p) => !/(^|[\\/])(node_modules|dist)$/.test(p) });
  cpSync(resolve(pkgRoot, '../test-vectors/vectors'), join(root, 'packages/test-vectors/vectors'), { recursive: true });
  symlinkSync(join(pkgRoot, 'node_modules'), join(pkg, 'node_modules'), 'dir');
  const clean = readFileSync(target, 'utf8');

  if (!propertyTests().passed) throw new Error('the property suite fails without a fault');
  let missed = 0;
  for (const [name, from, to] of FAULTS) {
    if (clean.split(from).length !== 2) throw new Error(`fault "${name}" no longer matches src/encode.ts exactly once`);
    writeFileSync(target, clean.replace(from, to));
    const { passed, failed } = propertyTests();
    // No failing test means the copy broke some other way, which proves nothing.
    const caught = !passed && failed > 0;
    if (!caught) missed++;
    console.log(`${caught ? 'CAUGHT' : 'MISSED'}  ${name} (${failed} failing tests)`);
  }
  console.log(`\n${FAULTS.length - missed}/${FAULTS.length} seeded encoder faults caught`);
  process.exitCode = missed ? 1 : 0;
} finally {
  rmSync(root, { recursive: true, force: true });
}
