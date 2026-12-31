#!/usr/bin/env node
/**
 * Record real Stellar Testnet RPC answers for test/rpc-fixtures.test.ts.
 *
 *   npm run build && npm run record:rpc
 *
 * Read-only: it calls the package's own helpers, which cannot sign or submit.
 * The contract is the marketplace-hold deployment of the 18 October 2026 run
 * (examples/marketplace-hold/evidence/testnet-e2e-20261018T024823Z.json).
 *
 * Testnet is reset from time to time. After a reset this contract is gone, so
 * keep the committed recordings rather than recording again.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { claimFromJSON, fromHex, sha256, toHex } from '../dist/index.js';
import { isClaimUsed, readIssuerStatus, readNextNonce, simulateAct } from '../dist/rpc.js';
import { Account, Networks, Operation, StrKey, TransactionBuilder, nativeToScVal } from '@stellar/stellar-base';

const evidence = JSON.parse(
  readFileSync(
    new URL('../../../examples/marketplace-hold/evidence/testnet-e2e-20261018T024823Z.json', import.meta.url),
    'utf8',
  ),
);
const step = (name) => evidence.steps.find((s) => s.name === name);
const contractId = evidence.contractId;
const signed = step('sign-claim');
const usedClaim = signed.claim;
const signatureHex = signed.signatureHex;
const issuer = usedClaim.issuer;
const unknownIssuer = toHex(sha256('coreflow rpc fixture: a key nobody registered'));
const freshId = toHex(sha256('coreflow rpc fixture: a claim id nobody used'));

// The real claim with a far expiry. Its signature no longer matches, which only
// matters for the signature check: every earlier check still answers for itself.
const base = { ...usedClaim, claim_id: freshId, expires_at: 4102444800 };
const zero = '00'.repeat(32);
const release = { functionName: 'release', leadingU32: 2 };

const reads = [
  ['issuer-archived', 'A registered issuer key whose rent ran out', 'readIssuerStatus', { issuer }],
  ['issuer-absent', 'A key that was never registered', 'readIssuerStatus', { issuer: unknownIssuer }],
  ['used-archived', 'A claim that paid out on 18 October 2026, marker archived since', 'isClaimUsed', { issuer, claimId: usedClaim.claim_id }],
  ['used-absent', 'A claim id that was never used', 'isClaimUsed', { issuer, claimId: freshId }],
  ['nonce-absent', 'A sequence scope that was never used', 'readNextNonce', {
    issuer, claimType: usedClaim.claim_type, subject: usedClaim.subject,
  }],
];
const simulations = [
  ['error-1101', 'Issuer not registered', { ...base, issuer: unknownIssuer }, release],
  ['error-1102', 'Window ends before it starts', { ...base, expires_at: base.issued_at }, release],
  ['error-1103', 'The original claim, now expired', { ...usedClaim }, release],
  ['error-1104', 'Unique-id claim with a nonce', { ...base, nonce: 7 }, release],
  ['error-1105', 'Sequence claim with the wrong nonce', { ...base, replay_mode: 0, nonce: 5, claim_id: zero }, release],
  ['error-1106', 'A claim id that was already used', { ...base, claim_id: usedClaim.claim_id }, release],
  ['host-trap-signature', 'Every check passes except the signature', base, release],
  ['host-trap-missing-function', 'The contract has no function called act', base, {}],
  ['contract-error', 'The contract refuses: hold 1 was already released', base, { ...release, leadingU32: 1 }],
];

async function record([name, description, helper, input, options], run) {
  const responses = {};
  const requests = {};
  const spy = async (url, init) => {
    const response = await fetch(url, init);
    const { method, params } = JSON.parse(init.body);
    if (params) requests[method] = params;
    const json = await response.json();
    responses[method] = json;
    return new Response(JSON.stringify(json), { status: response.status });
  };
  const outcome = await run({ fetch: spy });
  console.log(name.padEnd(28), JSON.stringify(outcome, (_k, v) => (typeof v === 'bigint' ? `${v}` : v)).slice(0, 200));
  return { name, description, source: 'recorded', helper, input, ...(options ? { options } : {}), requests, responses };
}

const helpers = { readIssuerStatus, readNextNonce, isClaimUsed };
const bytesOf = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, fromHex(v)]));
const cases = await Promise.all([
  ...reads.map((r) =>
    record(r, (io) => {
      const args = bytesOf(r[3]);
      return helpers[r[2]](contractId, r[2] === 'readIssuerStatus' ? args.issuer : args, io);
    }),
  ),
  ...simulations.map(([name, description, json, options]) => {
    const claim = { ...json, nonce: String(json.nonce), issued_at: String(json.issued_at), expires_at: String(json.expires_at) };
    return record([name, description, 'simulateAct', { claim, signatureHex }, options], (io) =>
      simulateAct(contractId, claimFromJSON(claim), fromHex(signatureHex), {
        ...io,
        ...(options.functionName ? { functionName: options.functionName } : {}),
        ...(options.leadingU32 ? { leadingArgs: [nativeToScVal(options.leadingU32, { type: 'u32' })] } : {}),
      }),
    );
  }),
]);
// A successful act() needs the issuer's key, which no longer exists. These two
// answers come from read functions instead; the test replays them to simulateAct
// to prove that it reads a real success, with and without automatic restoration.
async function recordSuccess(name, description, contract, functionName, args) {
  const operation = Operation.invokeContractFunction({ contract, function: functionName, args });
  const account = new Account(StrKey.encodeEd25519PublicKey(Buffer.alloc(32)), '0');
  const transaction = new TransactionBuilder(account, { fee: '100', networkPassphrase: Networks.TESTNET })
    .addOperation(operation)
    .setTimeout(0)
    .build()
    .toXDR();
  const rpc = async (method, params) => {
    const response = await fetch('https://soroban-testnet.stellar.org', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, ...(params ? { params } : {}) }),
    });
    return response.json();
  };
  const [getNetwork, simulateTransaction] = await Promise.all([
    rpc('getNetwork'),
    rpc('simulateTransaction', { transaction }),
  ]);
  console.log(name.padEnd(28), JSON.stringify(simulateTransaction).slice(0, 400));
  return {
    name,
    description,
    source: 'recorded',
    helper: 'simulateAct',
    recordedCall: { contract, functionName },
    responses: { getNetwork, simulateTransaction },
  };
}
cases.push(
  ...(await Promise.all([
    recordSuccess('success-auto-restore', 'A call to a contract whose instance is archived', contractId, 'is_issuer', [
      nativeToScVal(fromHex(issuer), { type: 'bytes' }),
    ]),
    recordSuccess('success-live', 'A call that touches no archived entry', evidence.token, 'decimals', []),
  ])),
);
const out = process.argv[2] ?? new URL('../test/fixtures/rpc-recorded.json', import.meta.url);
writeFileSync(out, JSON.stringify({ recordedAt: new Date().toISOString(), contractId, cases }, null, 1) + '\n');
