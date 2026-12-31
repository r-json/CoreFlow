// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CLI_NPX, SCAFFOLD_CMD } from '../src/lib/cli';
import { claimFromJSON, fromHex } from '@coreflow/sdk';
import { buildCliCommands, buildCliJsonOutput } from '../src/lib/cliEquivalent';
import {
  CLI_COMMANDS,
  CREATED_FILES,
  CREATE_OUTPUT,
  DIFF_ARGS,
  DIFF_OUTPUT,
  EXPLAIN_ARGS,
  EXPLAIN_OUTPUT,
  SAMPLE_CWD,
  VERIFY_ARGS,
  VERIFY_EXPIRED_OUTPUT,
  VERIFY_PASS_OUTPUT,
} from '../src/lib/cliSamples';
import { vectorClaimJSON } from '../src/lib/claims';
import { VECTORS } from '../src/lib/data';
import { runVerification } from '../src/lib/verification';

/**
 * Runs the commands and samples the site shows through the CLI in packages/cli.
 * import.meta.glob keeps `tsc` out of that package, which is not installed here.
 */
interface CliIO {
  stdout: (chunk: string) => void;
  stderr: (chunk: string) => void;
  env: Record<string, string | undefined>;
  readStdin: () => Promise<string>;
}
type CliModule = { runCli: (argv: string[], io: CliIO) => Promise<number> };
const loadCli = Object.values(import.meta.glob<CliModule>('../../../packages/cli/src/cli.ts'))[0]!;

async function run(command: string) {
  const { runCli } = await loadCli();
  const argv = command.replace(`${CLI_NPX} `, '').replace(/\\\n/g, ' ').trim().split(/\s+/);
  let stdout = '';
  let stderr = '';
  const exitCode = await runCli(argv, {
    stdout: (chunk) => (stdout += chunk),
    stderr: (chunk) => (stderr += chunk),
    env: {},
    readStdin: async () => '',
  });
  return { exitCode, stdout, stderr };
}

const vector = VECTORS.valid.find((v) => v.name === 'unique-id')!;
const expiredAt = BigInt(vector.claim.expires_at) + 1n;
/** The signed claim in one file, so `verify` needs no other flags. */
const bundle = {
  claim: vectorClaimJSON(vector.claim),
  signatureHex: vector.signature_hex,
  context: { networkPassphrase: vector.context.network_passphrase, contractId: vector.context.contract_id },
};
const originalCwd = process.cwd();
let dir: string;

beforeEach(() => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'coreflow-cli-parity-')));
  process.chdir(dir);
});
afterEach(() => {
  process.chdir(originalCwd);
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('commands the Workbench offers to copy', () => {
  const { verifyCmd, inspectCmd } = buildCliCommands({
    claimJSON: vectorClaimJSON(vector.claim),
    signatureHex: vector.signature_hex,
    preimageHex: vector.preimage_hex,
    network: 'testnet',
    passphrase: vector.context.network_passphrase,
    contractId: vector.context.contract_id,
    verifyContractId: vector.context.contract_id,
    now: BigInt(vector.now),
    attack: 'none',
  });

  it('inspect runs as copied and decodes the full preimage', async () => {
    expect(inspectCmd).toContain(vector.preimage_hex);
    expect(inspectCmd).not.toContain('...');
    const { exitCode, stdout, stderr } = await run(inspectCmd);
    expect({ exitCode, stderr }).toEqual({ exitCode: 0, stderr: '' });
    expect(stdout).toContain(`Matches ${vector.context.contract_id}`);
    expect(stdout).toContain(`Matches "${vector.context.network_passphrase}"`);
  });

  it('verify runs as copied next to the downloaded claim.json', async () => {
    fs.writeFileSync('claim.json', JSON.stringify(vectorClaimJSON(vector.claim)));
    const { exitCode, stdout } = await run(verifyCmd);
    expect(exitCode).toBe(0);
    expect(JSON.parse(stdout)).toMatchObject({ ok: true });
  });
});

describe('the "coreflow verify --json" output in Compose', () => {
  const tampered = { ...bundle.claim, subject: 'ff'.repeat(32) };
  const badWindow = { ...bundle.claim, expires_at: bundle.claim.issued_at };
  it.each([
    ['a valid claim', bundle.claim, BigInt(vector.now), 0],
    ['an expired claim', bundle.claim, expiredAt, 1],
    ['a tampered claim', tampered, BigInt(vector.now), 1],
    ['an empty window', badWindow, BigInt(vector.now), 1],
  ])('matches the CLI for %s', async (_name, claim, now, code) => {
    fs.writeFileSync('claim.json', JSON.stringify({ ...bundle, claim }));
    const { exitCode, stdout } = await run(`${VERIFY_ARGS} --now ${now} --json`);
    const report = runVerification(claimFromJSON(claim), bundle.context, fromHex(bundle.signatureHex), now);
    expect(exitCode).toBe(code);
    expect(buildCliJsonOutput(report)).toEqual(JSON.parse(stdout));
  });
});

describe('landing page CLI samples', () => {
  it('shows what verify prints before and after expiry', async () => {
    fs.writeFileSync('claim.json', JSON.stringify(bundle));
    const pass = await run(`${VERIFY_ARGS} --now ${vector.now}`);
    expect(pass).toMatchObject({ exitCode: 0, stdout: `${VERIFY_PASS_OUTPUT}\n` });
    const expired = await run(`${VERIFY_ARGS} --now ${expiredAt}`);
    expect(expired).toMatchObject({ exitCode: 1, stdout: `${VERIFY_EXPIRED_OUTPUT}\n` });
  });

  it('lists exactly the commands the CLI has', async () => {
    const { stdout } = await run('--help --json');
    expect(CLI_COMMANDS).toEqual(JSON.parse(stdout).commands);
  });

  it('shows what create prints and writes', async () => {
    const { exitCode, stdout } = await run(SCAFFOLD_CMD);
    expect(exitCode).toBe(0);
    expect(stdout.replace(dir, SAMPLE_CWD).trim()).toBe(CREATE_OUTPUT);
    for (const file of CREATED_FILES) expect(fs.existsSync(file), file).toBe(true);
  });

  it('shows what explain prints', async () => {
    const { exitCode, stdout } = await run(EXPLAIN_ARGS);
    expect(exitCode).toBe(0);
    expect(stdout.trim()).toBe(EXPLAIN_OUTPUT);
  });

  it('shows what diff prints', async () => {
    const otherSubject = 'd4dda5eb099587801d5c1e2058c172599aef02233dd9f346c11b2b5dadd00b9b';
    fs.writeFileSync('signer.hex', vector.preimage_hex!);
    fs.writeFileSync('contract.hex', vector.preimage_hex!.replace(vector.claim.subject_hex, otherSubject));
    const { exitCode, stdout } = await run(DIFF_ARGS);
    expect(exitCode).toBe(1);
    expect(stdout.trim()).toBe(DIFF_OUTPUT);
  });
});
