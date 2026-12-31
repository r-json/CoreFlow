import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { invokeCli } from './helpers.js';

/** The recorded Testnet answers that packages/sdk/test/rpc-fixtures.test.ts also uses. */
const FIXTURES = path.resolve(import.meta.dirname, '../../sdk/test/fixtures/rpc-recorded.json');
interface Case {
  name: string;
  input?: { claim: Record<string, unknown>; signatureHex: string; issuer?: string; claimId?: string };
  requests?: Record<string, { keys?: string[] }>;
  responses: Record<string, { result: Record<string, unknown> }>;
}
const { contractId, cases } = JSON.parse(fs.readFileSync(FIXTURES, 'utf8')) as { contractId: string; cases: Case[] };
const fixture = (name: string) => structuredClone(cases.find((c) => c.name === name)!);

/** Answer `getLedgerEntries` by key and everything else from one recording. */
function server(answers: Case['responses']) {
  const methods: string[] = [];
  const byKey = new Map(cases.flatMap((c) => (c.requests?.getLedgerEntries?.keys ?? []).map((key) => [key, c])));
  const fetch = async (_url: unknown, init: RequestInit) => {
    const { method, params } = JSON.parse(String(init.body)) as { method: string; params?: { keys?: string[] } };
    methods.push(method);
    const recorded = byKey.get(params?.keys?.[0] ?? '');
    return new Response(JSON.stringify(recorded ? recorded.responses[method] : answers[method]));
  };
  return { methods, fetch: fetch as unknown as typeof globalThis.fetch };
}

const network = fixture('error-1103').responses.getNetwork!;
const bundle = (c: Case, networkPassphrase = 'Test SDF Network ; September 2015') =>
  JSON.stringify({ ...(c.input ?? fixture('error-1103').input), context: { contractId, networkPassphrase } });

const simulate = async (c: Case, ...args: string[]) => {
  const { fetch, methods } = server(c.responses);
  const result = await invokeCli(['simulate', '--claim', '-', ...args], { stdin: bundle(c), fetch });
  return { ...result, methods };
};

describe('coreflow simulate', () => {
  it.each([
    ['error-1101', 'IssuerNotRegistered', 1101],
    ['error-1102', 'InvalidWindow', 1102],
    ['error-1103', 'ClaimExpired', 1103],
    ['error-1104', 'InvalidReplayFields', 1104],
    ['error-1105', 'NonceMismatch', 1105],
    ['error-1106', 'ClaimAlreadyUsed', 1106],
  ])('%s is reported as %s with a next step', async (name, error, contractCode) => {
    const { exitCode, stdout, methods } = await simulate(fixture(name), '--json');
    expect(exitCode).toBe(1);
    expect(JSON.parse(stdout)).toMatchObject({ ok: false, status: 'coreflow-error', error, contractCode });
    expect(JSON.parse(stdout).nextStep).toBeTruthy();
    expect(methods).toEqual(['getNetwork', 'simulateTransaction']);
  });

  it('reports a bad signature as a host trap', async () => {
    const { exitCode, stdout } = await simulate(fixture('host-trap-signature'));
    expect(exitCode).toBe(1);
    expect(stdout).toContain('FAIL: The host would abort the call: Error(Crypto, InvalidInput).');
    expect(stdout).toContain('Next step: Run verifyClaim');
  });

  it('names the missing function when the contract has none', async () => {
    const { stdout } = await simulate(fixture('host-trap-missing-function'), '--function', 'approve');
    expect(stdout).toContain('has a function called approve');
  });

  it("reports the contract's own errors by number", async () => {
    const { exitCode, stdout } = await simulate(fixture('contract-error'), '--json');
    expect(exitCode).toBe(1);
    expect(JSON.parse(stdout)).toMatchObject({ status: 'contract-error', contractCode: 2 });
  });

  it('passes, and says when archived entries are restored on the way', async () => {
    const restored = await simulate(fixture('success-auto-restore'), '--json');
    expect(restored.exitCode).toBe(0);
    expect(JSON.parse(restored.stdout)).toMatchObject({ ok: true, returnValue: true, restoredEntries: 3 });
    const live = await simulate(fixture('success-live'));
    expect(live.exitCode).toBe(0);
    expect(live.stdout).toContain('PASS: act would succeed. Nothing was submitted.\n  Returns: 7');
  });

  it('hands over the restore data when a restorePreamble comes back', async () => {
    const c = fixture('success-auto-restore');
    const { result } = c.responses.simulateTransaction!;
    result.restorePreamble = { minResourceFee: '40000', transactionData: result.transactionData };
    const { exitCode, stdout } = await simulate(c, '--json');
    expect(exitCode).toBe(1);
    expect(JSON.parse(stdout)).toMatchObject({ status: 'restore-required', restore: { minResourceFee: '40000' } });
  });
});

describe('coreflow state', () => {
  const read = (args: string[], stdin?: string) => {
    const { fetch, methods } = server({ getNetwork: network });
    return invokeCli(['state', ...args], { stdin, fetch }).then((r) => ({ ...r, methods }));
  };
  const { issuer, claimId } = fixture('used-archived').input!;
  const { claim } = fixture('error-1103').input!;

  it('reads the issuer and the used marker of a claim file', async () => {
    const { exitCode, stdout, methods } = await read(['--claim', '-', '--json'], bundle(fixture('error-1103')));
    expect(exitCode).toBe(0);
    expect(JSON.parse(stdout)).toMatchObject({
      ok: true,
      network: 'testnet',
      contractId,
      issuer: { publicKey: issuer, registered: true, entry: { status: 'archived', durability: 'persistent' } },
      uniqueId: { claimId, used: true, entry: { status: 'archived', liveUntilLedgerSeq: 0 } },
    });
    expect(new Set(methods)).toEqual(new Set(['getNetwork', 'getLedgerEntries']));
  });

  it('reads the next nonce from flags, with the claim type by name or hash', async () => {
    const flags = ['--contract', contractId, '--issuer', issuer!, '--subject', String(claim.subject)];
    for (const type of ['marketplace.delivery.v1', String(claim.claim_type)]) {
      const { exitCode, stdout } = await read([...flags, '--claim-type', type, '--json']);
      expect(exitCode).toBe(0);
      expect(JSON.parse(stdout).sequence).toMatchObject({ nextNonce: '0', entry: { status: 'absent' } });
    }
  });

  it('explains the result in words', async () => {
    const { stdout } = await read(['--claim', '-'], bundle(fixture('error-1103')));
    expect(stdout).toContain(`Issuer ${issuer}: registered`);
    expect(stdout).toContain(`Claim id ${claimId}: already used (a replay fails with 1106)`);
    expect(stdout).toContain('archived (rent ran out');
  });

  it.each([
    ['no contract', ['--issuer', issuer!], 'Missing --contract'],
    ['no issuer', ['--contract', contractId], 'Missing --issuer'],
    ['half a scope', ['--contract', contractId, '--issuer', issuer!, '--subject', issuer!], 'both --claim-type'],
    ['a bad G address', ['--contract', contractId, '--issuer', 'GABC'], 'valid G... public key'],
  ])('refuses %s', async (_name, args, message) => {
    const { exitCode, stderr, methods } = await read(args);
    expect(exitCode).toBe(2);
    expect(stderr).toContain(message);
    expect(methods).toEqual([]);
  });
});

describe.each(['state', 'simulate'])('coreflow %s is Testnet-only', (command) => {
  const run = (args: string[], passphrase?: string, answers: Case['responses'] = {}) => {
    const { fetch, methods } = server(answers);
    const stdin = bundle(fixture('error-1103'), passphrase);
    return invokeCli([command, '--claim', '-', '--json', ...args], { stdin, fetch }).then((r) => ({
      code: JSON.parse(r.stdout).error?.code as string,
      exitCode: r.exitCode,
      methods,
    }));
  };
  const MAINNET = 'Public Global Stellar Network ; September 2015';

  it.each([
    ['--network mainnet', ['--network', 'mainnet'], undefined],
    ['the Mainnet passphrase', ['--network-passphrase', MAINNET], undefined],
    ['a Mainnet endpoint', ['--rpc-url', 'https://mainnet.sorobanrpc.com'], undefined],
    ['a claim file signed for Mainnet', [], MAINNET],
  ])('refuses %s before any request', async (_name, args, passphrase) => {
    expect(await run(args, passphrase)).toEqual({ code: 'MainnetRefused', exitCode: 2, methods: [] });
  });

  it('refuses a server that turns out to serve Mainnet', async () => {
    const result = await run([], undefined, { getNetwork: { result: { passphrase: MAINNET } } });
    expect(result).toMatchObject({ code: 'MainnetRefused', exitCode: 2 });
    expect(new Set(result.methods)).toEqual(new Set(['getNetwork']));
  });

  it('exits 3 when the server cannot be reached', async () => {
    const r = await invokeCli([command, '--claim', '-', '--json'], { stdin: bundle(fixture('error-1103')) });
    expect(r.exitCode).toBe(3);
    expect(JSON.parse(r.stdout).error.code).toBe('RpcUnavailable');
  });
});
