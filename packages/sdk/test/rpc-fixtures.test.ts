import { readFileSync } from 'node:fs';
import { nativeToScVal } from '@stellar/stellar-base';
import { describe, expect, it, vi } from 'vitest';
import { ClaimError, claimFromJSON, fromHex } from '../src/index.js';
import {
  RpcError,
  assertTestnetTarget,
  isClaimUsed,
  readIssuerStatus,
  readNextNonce,
  simulateAct,
  type RpcOptions,
} from '../src/rpc.js';

/**
 * Recorded with `npm run record:rpc` from Stellar Testnet, protocol 30.
 * Cases that Testnet cannot produce on demand are built below from a recorded
 * answer and say so in their name ("constructed").
 */
interface Case {
  name: string;
  source: string;
  helper: string;
  input: Record<string, never>;
  options?: { functionName?: string; leadingU32?: number };
  requests?: Record<string, unknown>;
  responses: Record<string, { result: Record<string, unknown> }>;
}
const file = JSON.parse(readFileSync(new URL('./fixtures/rpc-recorded.json', import.meta.url), 'utf8')) as {
  contractId: string;
  cases: Case[];
};
const { contractId } = file;
const recorded = (name: string) => structuredClone(file.cases.find((c) => c.name === name)!);

const MAINNET = 'Public Global Stellar Network ; September 2015';

/** Answers from the recording and keeps what was asked. */
function replay(responses: Case['responses']) {
  const asked: { method: string; params?: unknown }[] = [];
  const fetch = vi.fn(async (_url: unknown, init: RequestInit) => {
    const { method, params } = JSON.parse(String(init.body));
    asked.push({ method, ...(params ? { params } : {}) });
    return new Response(JSON.stringify(responses[method]), { status: 200 });
  });
  return { asked, fetch: fetch as unknown as typeof globalThis.fetch, spy: fetch };
}

/** A well-formed claim for cases that are not about the claim. */
const anyClaim = recorded('error-1103').input as unknown as { claim: unknown; signatureHex: string };

async function run(c: Case, options: RpcOptions = {}) {
  const { asked, fetch } = replay(c.responses);
  const io = { fetch, ...options };
  let result: unknown;
  if (c.helper === 'simulateAct') {
    const { claim, signatureHex } = (c.input ?? anyClaim) as unknown as typeof anyClaim;
    const { functionName, leadingU32 } = c.options ?? {};
    result = await simulateAct(contractId, claimFromJSON(claim), fromHex(signatureHex), {
      ...io,
      ...(functionName ? { functionName } : {}),
      ...(leadingU32 ? { leadingArgs: [nativeToScVal(leadingU32, { type: 'u32' })] } : {}),
    });
  } else {
    const input = Object.fromEntries(Object.entries(c.input).map(([k, v]) => [k, fromHex(v)])) as never;
    if (c.helper === 'readIssuerStatus') result = await readIssuerStatus(contractId, input['issuer'], io);
    else if (c.helper === 'readNextNonce') result = await readNextNonce(contractId, input, io);
    else result = await isClaimUsed(contractId, input, io);
  }
  return { result, asked };
}

const EXPECTED: Record<string, object> = {
  // Testnet returns archived entries with their value, and liveUntilLedgerSeq 0.
  'issuer-archived': {
    registered: true,
    entry: {
      kind: 'CfaIssuer',
      status: 'archived',
      durability: 'persistent',
      liveUntilLedgerSeq: 0,
      lastModifiedLedgerSeq: 5253640, // the deploy, see the evidence file
    },
  },
  'issuer-absent': { registered: false, entry: { kind: 'CfaIssuer', status: 'absent' } },
  'used-archived': { used: true, entry: { kind: 'CfaUsed', status: 'archived', durability: 'persistent' } },
  'used-absent': { used: false, entry: { kind: 'CfaUsed', status: 'absent' } },
  'nonce-absent': { nextNonce: 0n, entry: { kind: 'CfaSeq', status: 'absent' } },
  'error-1101': { status: 'coreflow-error', contractCode: 1101, error: { code: 'IssuerNotRegistered' } },
  'error-1102': { status: 'coreflow-error', contractCode: 1102, error: { code: 'InvalidWindow' } },
  'error-1103': { status: 'coreflow-error', contractCode: 1103, error: { code: 'ClaimExpired' } },
  'error-1104': { status: 'coreflow-error', contractCode: 1104, error: { code: 'InvalidReplayFields' } },
  'error-1105': { status: 'coreflow-error', contractCode: 1105, error: { code: 'NonceMismatch' } },
  'error-1106': { status: 'coreflow-error', contractCode: 1106, error: { code: 'ClaimAlreadyUsed' } },
  'host-trap-signature': { status: 'host-trap', errorType: 'Crypto', errorCode: 'InvalidInput' },
  'host-trap-missing-function': { status: 'host-trap', errorType: 'WasmVm', errorCode: 'MissingValue' },
  'contract-error': { status: 'contract-error', contractCode: 2 },
  'success-auto-restore': { status: 'success', returnValue: true, restoredEntries: 3 },
  'success-live': { status: 'success', returnValue: 7, restoredEntries: 0 },
};

describe('recorded Testnet answers', () => {
  it('covers every recording', () => {
    expect(file.cases.map((c) => c.name).sort()).toEqual(Object.keys(EXPECTED).sort());
    expect(file.cases.every((c) => c.source === 'recorded')).toBe(true);
  });

  it.each(Object.entries(EXPECTED))('%s', async (name, expected) => {
    const c = recorded(name);
    const { result, asked } = await run(c);
    expect(result).toMatchObject(expected);

    // The server proves its network first, and only one read follows.
    expect(asked.map((a) => a.method)).toEqual([
      'getNetwork',
      c.helper === 'simulateAct' ? 'simulateTransaction' : 'getLedgerEntries',
    ]);
    // Testnet answered this exact request, so the bytes sent must not change.
    if (c.requests) expect(asked[1]!.params).toEqual(Object.values(c.requests)[0]);
  });
});

describe('constructed from a recorded answer', () => {
  type Entry = { liveUntilLedgerSeq?: number; key: string; xdr: string };
  const withEntry = (name: string, change: (entry: Entry, result: Record<string, unknown>) => void) => {
    const c = recorded(name);
    const { result } = c.responses.getLedgerEntries!;
    change((result.entries as Entry[])[0]!, result);
    return c;
  };

  it('live: an entry is live through its last ledger, and archived after it', async () => {
    const at = async (offset: number) => {
      const c = withEntry('used-archived', (e, r) => (e.liveUntilLedgerSeq = (r.latestLedger as number) + offset));
      return (await run(c)).result;
    };
    expect(await at(1_000)).toMatchObject({ used: true, entry: { status: 'live' } });
    expect(await at(0)).toMatchObject({ used: true, entry: { status: 'live' } });
    expect(await at(-1)).toMatchObject({ used: true, entry: { status: 'archived' } });
  });

  it('sequence: returns a stored nonce above 2^53 exactly', async () => {
    const c = recorded('nonce-absent');
    const key = (c.requests!.getLedgerEntries as { keys: string[] }).keys[0]!;
    // LedgerEntryData::ContractData: type 6, ext 0, the key's address and ScVal, persistent, then ScVal u64.
    const body = Buffer.from(key, 'base64').subarray(4);
    const value = Buffer.from('00000005ffffffffffffffff', 'hex');
    const xdr = Buffer.concat([Buffer.from('0000000600000000', 'hex'), body, value]).toString('base64');
    c.responses.getLedgerEntries!.result.entries = [{ key, xdr, liveUntilLedgerSeq: 9_999_999 }];
    expect((await run(c)).result).toMatchObject({ nextNonce: 0xffffffffffffffffn, entry: { status: 'live' } });
  });

  it('restorePreamble: asks for a separate restore first', async () => {
    const c = recorded('success-auto-restore');
    const { result } = c.responses.simulateTransaction!;
    const preamble = { minResourceFee: '40000', transactionData: result.transactionData };
    result.restorePreamble = preamble;
    expect((await run(c)).result).toMatchObject({ status: 'restore-required', restore: preamble });
  });

  it.each([
    ['no result', (c: Case) => ((c.responses.simulateTransaction as { result?: unknown }).result = undefined)],
    ['an empty result', (c: Case) => (c.responses.simulateTransaction!.result = { latestLedger: 1 })],
    ['no ledger', (c: Case) => (c.responses.simulateTransaction!.result = {})],
    ['an unknown failure', (c: Case) => (c.responses.simulateTransaction!.result = { latestLedger: 1, error: 'boom' })],
    [
      'an incomplete restorePreamble',
      (c: Case) => (c.responses.simulateTransaction!.result = { latestLedger: 1, restorePreamble: {} }),
    ],
  ])('unusable simulation: %s', async (_name, change) => {
    const c = recorded('error-1103');
    change(c);
    await expect(run(c)).rejects.toMatchObject({ code: 'UnexpectedResponse' });
  });

  it('unusable entry: another key, no rent, or the wrong type is never read as "absent"', async () => {
    for (const change of [
      (e: Entry) => (e.key = 'AAAA'),
      (e: Entry) => delete e.liveUntilLedgerSeq,
      (e: Entry) => (e.xdr = 'AAAA'),
    ]) {
      await expect(run(withEntry('issuer-archived', change))).rejects.toMatchObject({ code: 'UnexpectedResponse' });
    }
  });
});

describe('Mainnet refusal', () => {
  const issuer = fromHex((recorded('issuer-archived').input as unknown as { issuer: string }).issuer);
  const refuse = async (options: RpcOptions, responses: Case['responses'] = {}) => {
    const { asked, fetch, spy } = replay(responses);
    const error = await readIssuerStatus(contractId, issuer, { fetch, ...options }).then(
      () => undefined,
      (e: unknown) => e as RpcError,
    );
    expect(error).toBeInstanceOf(RpcError);
    return { code: error!.code, message: error!.message, asked, spy };
  };

  it.each([MAINNET, ` ${MAINNET} `])('refuses the passphrase %j without any request', async (networkPassphrase) => {
    const { code, spy } = await refuse({ networkPassphrase });
    expect(code).toBe('MainnetRefused');
    expect(spy).not.toHaveBeenCalled();
  });

  it.each([
    'https://mainnet.sorobanrpc.com',
    'https://soroban-rpc.mainnet.stellar.gateway.fm',
    'https://horizon.stellar.org',
    'https://rpc.example.com/stellar/PUBNET/v1',
    'https://stellar-mainnet.example.com/key',
  ])('refuses the endpoint %s without any request', async (rpcUrl) => {
    const { code, spy } = await refuse({ rpcUrl });
    expect(code).toBe('MainnetRefused');
    expect(spy).not.toHaveBeenCalled();
  });

  it('refuses an unlabelled server that serves Mainnet, before reading any state', async () => {
    const { code, asked } = await refuse(
      { rpcUrl: 'https://rpc.example.com' },
      { getNetwork: { result: { passphrase: MAINNET } } },
    );
    expect(code).toBe('MainnetRefused');
    expect(asked.map((a) => a.method)).toEqual(['getNetwork']);
  });

  it('refuses any other network', async () => {
    expect((await refuse({ networkPassphrase: 'Test SDF Future Network ; October 2022' })).code).toBe('NetworkRefused');
    const other = await refuse({}, { getNetwork: { result: { passphrase: 'Standalone Network ; February 2017' } } });
    expect(other.code).toBe('NetworkRefused');
  });

  it('refuses http and never repeats a URL that may hold an API key', async () => {
    for (const rpcUrl of ['http://rpc.example.com/secret-key', 'https://mainnet.example.com/secret-key', 'secret-key']) {
      const { code, message, spy } = await refuse({ rpcUrl });
      expect(['InvalidRpcUrl', 'MainnetRefused']).toContain(code);
      expect(message).not.toContain('secret-key');
      expect(spy).not.toHaveBeenCalled();
    }
  });

  it('accepts the default Testnet endpoint', () => {
    expect(assertTestnetTarget().href).toBe('https://soroban-testnet.stellar.org/');
  });
});

describe('transport failures', () => {
  const issuer = new Uint8Array(32);
  const failWith = (fetch: () => Promise<Response>) =>
    readIssuerStatus(contractId, issuer, { fetch: fetch as unknown as typeof globalThis.fetch });

  it.each([
    ['no connection', () => Promise.reject(new TypeError('fetch failed')), 'RpcUnavailable'],
    ['HTTP 503', async () => new Response('busy', { status: 503 }), 'RpcUnavailable'],
    ['a web page', async () => new Response('<html>'), 'UnexpectedResponse'],
    // Testnet's own words, 1 January 2027.
    ['a busy server', async () => new Response('{"error":{"message":"preflight queue full; retry later"}}'), 'RpcUnavailable'],
    ['a JSON-RPC error', async () => new Response('{"error":{"message":"method not found"}}'), 'RpcRejected'],
    ['no passphrase', async () => new Response('{"result":{}}'), 'UnexpectedResponse'],
  ])('%s', async (_name, fetch, code) => {
    await expect(failWith(fetch)).rejects.toMatchObject({ name: 'RpcError', code });
  });

  it('gives up after timeoutMs', async () => {
    const hang = ((_url: unknown, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal!.addEventListener('abort', () => reject(init.signal!.reason));
      })) as unknown as typeof fetch;
    await expect(readIssuerStatus(contractId, issuer, { fetch: hang, timeoutMs: 20 })).rejects.toThrow('within 20 ms');
  });

  it('never follows a redirect and sends nothing but reads', async () => {
    const c = recorded('issuer-archived');
    const { fetch, spy } = replay(c.responses);
    await readIssuerStatus(contractId, fromHex((c.input as unknown as { issuer: string }).issuer), { fetch });
    for (const [, init] of spy.mock.calls) expect(init.redirect).toBe('error');
    const source = readFileSync(new URL('../src/rpc.ts', import.meta.url), 'utf8');
    expect(source).not.toMatch(/sendTransaction|\.sign\(|Keypair/);
  });
});

describe('bad arguments fail before any request', () => {
  const { fetch, spy } = replay({});
  const { claim, signatureHex } = anyClaim;
  it.each([
    ['contract id', () => readIssuerStatus('GABC', new Uint8Array(32), { fetch })],
    ['issuer', () => readIssuerStatus(contractId, new Uint8Array(31), { fetch })],
    ['simulated contract id', () => simulateAct('C', claimFromJSON(claim), fromHex(signatureHex), { fetch })],
    ['signature', () => simulateAct(contractId, claimFromJSON(claim), new Uint8Array(63), { fetch })],
    [
      'function name',
      () => simulateAct(contractId, claimFromJSON(claim), fromHex(signatureHex), { fetch, functionName: 'a b' }),
    ],
  ])('%s', async (_name, call) => {
    await expect(call()).rejects.toBeInstanceOf(ClaimError);
    expect(spy).not.toHaveBeenCalled();
  });
});
