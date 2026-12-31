import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { StrKey } from '@stellar/stellar-base';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  ClaimError,
  claimFromJSON,
  claimToJSON,
  comparePreimages,
  decodePreimage,
  encodeClaim,
  issuerPublicKey,
  signClaim,
  toHex,
  verifyClaim,
  verifyPreimage,
  type Claim,
  type ClaimContext,
} from '../src/index.js';
import { claimToScVal, issuerLedgerKey, sequenceLedgerKey, usedClaimLedgerKey } from '../src/rpc.js';

/** 10,000 claims per run in CI. The mutation checks lower it, because they rerun the suite per mutant. */
const RUNS = Number(process.env.COREFLOW_PROPERTY_RUNS ?? 10_000);
/** Ed25519 costs about a millisecond each way, so properties that sign use fewer runs. */
const SIGNED_RUNS = Math.min(RUNS, 1_000);

const U64_MAX = 0xffffffffffffffffn;
const sha = (data: Uint8Array | string) => new Uint8Array(createHash('sha256').update(data).digest());
const vectors = new URL('../../test-vectors/vectors/', import.meta.url);
const load = (name: string) => JSON.parse(readFileSync(new URL(name, vectors), 'utf8'));
const contractStrkey = (hash: Uint8Array) => StrKey.encodeContract(hash as never);

// ---- generators ----
const bytes32 = fc.uint8Array({ minLength: 32, maxLength: 32 });
/** Half the draws are near the edges, where byte order and sign bugs hide. */
const u64 = fc.oneof(
  fc.bigInt({ min: 0n, max: U64_MAX }),
  fc.constantFrom(0n, 1n, 255n, 256n, 1n << 32n, 1n << 63n, U64_MAX - 1n, U64_MAX),
);
const replay: fc.Arbitrary<Claim['replay']> = fc.oneof(
  u64.map((nonce) => ({ mode: 'sequence' as const, nonce })),
  bytes32.map((claimId) => ({ mode: 'unique-id' as const, claimId })),
);
const claimArb: fc.Arbitrary<Claim> = fc.record({
  issuer: bytes32,
  claimType: bytes32,
  subject: bytes32,
  payloadHash: bytes32,
  payloadEncoding: fc.constantFrom('raw' as const, 'xdr' as const),
  replay,
  issuedAt: u64,
  expiresAt: u64,
});
const contextArb = fc.record({ networkPassphrase: fc.string({ unit: 'binary' }), contractHash: bytes32 });
const toContext = (c: { networkPassphrase: string; contractHash: Uint8Array }): ClaimContext => ({
  networkPassphrase: c.networkPassphrase,
  contractId: contractStrkey(c.contractHash),
});

/** The layout of claim-format.md section 2, written out again from the specification. */
function specPreimage(claim: Claim, networkPassphrase: string, contractHash: Uint8Array): Buffer {
  const be = (n: bigint) => {
    const b = Buffer.alloc(8);
    b.writeBigUInt64BE(n);
    return b;
  };
  return Buffer.concat([
    Buffer.from('CFCL'),
    Buffer.from([0, 1]),
    sha(Buffer.from(networkPassphrase, 'utf8')),
    sha(Buffer.concat([Buffer.from('0000001200000001', 'hex'), contractHash])),
    claim.issuer,
    claim.claimType,
    claim.subject,
    claim.payloadHash,
    Buffer.from([claim.payloadEncoding === 'raw' ? 0 : 1, claim.replay.mode === 'sequence' ? 0 : 1]),
    be(claim.replay.mode === 'sequence' ? claim.replay.nonce : 0n),
    claim.replay.mode === 'unique-id' ? claim.replay.claimId : Buffer.alloc(32),
    be(claim.issuedAt),
    be(claim.expiresAt),
  ]);
}

const codeOf = (run: () => unknown) => {
  try {
    run();
  } catch (e) {
    return e instanceof ClaimError ? e.code : `unexpected ${String(e)}`;
  }
  return 'accepted';
};

describe(`encoding properties (${RUNS} generated claims)`, () => {
  it('writes 256 bytes with every field at its offset, and decodes back to the same claim', () => {
    fc.assert(
      fc.property(claimArb, contextArb, (claim, context) => {
        const preimage = encodeClaim(claim, toContext(context));
        const expected = specPreimage(claim, context.networkPassphrase, context.contractHash);
        if (preimage.length !== 256 || Buffer.compare(preimage, expected) !== 0) {
          throw new Error(`${toHex(preimage)} is not ${expected.toString('hex')}`);
        }
        const d = decodePreimage(preimage);
        const decoded: Claim = {
          issuer: d.issuer,
          claimType: d.claimType,
          subject: d.subject,
          payloadHash: d.payloadHash,
          payloadEncoding: d.payloadEncoding === 1 ? 'xdr' : 'raw',
          replay:
            d.replayMode === 1 ? { mode: 'unique-id', claimId: d.claimId } : { mode: 'sequence', nonce: d.nonce },
          issuedAt: d.issuedAt,
          expiresAt: d.expiresAt,
        };
        expect(decoded).toEqual(claim);
      }),
      { numRuns: RUNS },
    );
  }, 120_000);

  it('survives a trip through JSON', () => {
    fc.assert(
      fc.property(claimArb, (claim) => {
        const json = claimToJSON(claim);
        expect(claimToJSON(claimFromJSON(JSON.stringify(json)))).toEqual(json);
      }),
      { numRuns: RUNS },
    );
  }, 120_000);
});

describe('signature properties', () => {
  const secret = sha('coreflow property test issuer');
  const issuer = issuerPublicKey(secret);
  const signable = claimArb.map((claim) => {
    const [a, b] = [claim.issuedAt, claim.expiresAt];
    return { ...claim, issuer, issuedAt: a < b ? a : b, expiresAt: a < b ? b : a === U64_MAX ? a : a + 1n };
  });

  it('accepts what it signed, and rejects it after any single bit changes', () => {
    fc.assert(
      fc.property(signable, contextArb, fc.nat(2047), fc.nat(511), (claim, context, bit, signatureBit) => {
        fc.pre(claim.issuedAt < claim.expiresAt);
        const ctx = toContext(context);
        const { preimage, signature } = signClaim(claim, ctx, secret);
        expect(codeOf(() => verifyClaim(claim, ctx, signature, { now: claim.expiresAt }))).toBe('accepted');

        const flipped = preimage.slice();
        flipped[bit >> 3]! ^= 1 << (bit & 7);
        expect(codeOf(() => verifyPreimage(flipped, signature))).not.toBe('accepted');
        expect(comparePreimages(preimage, flipped)).toHaveLength(1);

        const badSignature = signature.slice();
        badSignature[signatureBit >> 3]! ^= 1 << (signatureBit & 7);
        expect(codeOf(() => verifyClaim(claim, ctx, badSignature, { now: claim.expiresAt }))).toBe('InvalidSignature');
      }),
      { numRuns: SIGNED_RUNS },
    );
  }, 120_000);
});

describe('malformed input is refused', () => {
  const ctx = toContext({ networkPassphrase: 'x', contractHash: new Uint8Array(32) });
  const field = fc.constantFrom('issuer' as const, 'claimType' as const, 'subject' as const, 'payloadHash' as const);
  const wrongLength = fc.uint8Array({ maxLength: 80 }).filter((b) => b.length !== 32);
  const notU64 = fc.oneof(
    fc.bigInt({ min: U64_MAX + 1n, max: U64_MAX * 4n }),
    fc.bigInt({ min: -U64_MAX, max: -1n }),
    fc.integer(),
    fc.double(),
    fc.string(),
    fc.constant(null),
  );
  const malformed = fc.oneof(
    fc.tuple(claimArb, field, wrongLength).map(([c, f, b]) => ({ ...c, [f]: b })),
    fc.tuple(claimArb, wrongLength).map(([c, claimId]) => ({ ...c, replay: { mode: 'unique-id', claimId } })),
    fc.tuple(claimArb, notU64).map(([c, nonce]) => ({ ...c, replay: { mode: 'sequence', nonce } })),
    fc.tuple(claimArb, fc.constantFrom('issuedAt', 'expiresAt'), notU64).map(([c, f, n]) => ({ ...c, [f]: n })),
    fc
      .tuple(claimArb, fc.string())
      .filter(([, s]) => s !== 'raw' && s !== 'xdr')
      .map(([c, s]) => ({ ...c, payloadEncoding: s })),
    fc
      .tuple(claimArb, fc.string())
      .filter(([, s]) => s !== 'sequence' && s !== 'unique-id')
      .map(([c, mode]) => ({ ...c, replay: { mode, nonce: 0n } })),
  );

  it('encodeClaim reports InvalidInput for a wrong length, integer, encoding or mode', () => {
    fc.assert(
      fc.property(malformed, (claim) => {
        expect(codeOf(() => encodeClaim(claim as unknown as Claim, ctx))).toBe('InvalidInput');
      }),
      { numRuns: RUNS },
    );
  }, 120_000);

  it('verifyClaim names the window and replay-field errors before it looks at the signature', () => {
    fc.assert(
      fc.property(claimArb, u64, bytes32, (claim, low, otherId) => {
        const signature = new Uint8Array(64);
        const [issuedAt, expiresAt] = claim.issuedAt >= low ? [claim.issuedAt, low] : [low, claim.issuedAt];
        const window = codeOf(() => verifyClaim({ ...claim, issuedAt, expiresAt }, ctx, signature, { now: 0n }));
        expect(window).toBe('InvalidWindow');

        fc.pre(otherId.some((b) => b !== 0));
        const both =
          claim.replay.mode === 'sequence'
            ? { ...claim.replay, claimId: otherId }
            : { ...claim.replay, nonce: low === 0n ? 1n : low };
        const mixed = { ...claim, replay: both as Claim['replay'], issuedAt: 0n, expiresAt: 1n };
        expect(codeOf(() => verifyClaim(mixed, ctx, signature, { now: 1n }))).toBe('InvalidReplayFields');
      }),
      { numRuns: RUNS },
    );
  }, 120_000);

  it('decodePreimage refuses bytes that are not a wire-v1 claim', () => {
    const valid = encodeClaim(
      {
        issuer: sha('i'),
        claimType: sha('t'),
        subject: sha('s'),
        payloadHash: sha('p'),
        payloadEncoding: 'raw',
        replay: { mode: 'sequence', nonce: 1n },
        issuedAt: 1n,
        expiresAt: 2n,
      },
      ctx,
    );
    const wrongSize = fc.uint8Array({ maxLength: 600 }).filter((b) => b.length !== 256);
    const badHeader = fc.tuple(fc.nat(5), fc.integer({ min: 1, max: 255 })).map(([at, by]) => {
      const out = valid.slice();
      out[at]! ^= by;
      return out;
    });
    fc.assert(
      fc.property(fc.oneof(wrongSize, badHeader), (bytes) => {
        expect(codeOf(() => decodePreimage(bytes))).toBe('InvalidInput');
      }),
      { numRuns: RUNS },
    );
  }, 120_000);
});

// ---- shared corpus: rule in packages/test-vectors/src/corpus.mjs ----

function corpusClaim(seed: string, i: number): { claim: Claim; ctx: ClaimContext } {
  const h = (name: string) => sha(`${seed}:${i}:${name}`);
  const number = (name: string) => {
    const d = h(name);
    const edges = [0n, 1n, U64_MAX, U64_MAX - 1n, 1n << 63n];
    return edges[d[0]! % 8] ?? new DataView(d.buffer).getBigUint64(8);
  };
  const shape = h('shape');
  return {
    ctx: toContext({ networkPassphrase: `Corpus network ${toHex(h('network').slice(0, 4))}`, contractHash: h('contract') }),
    claim: {
      issuer: h('issuer'),
      claimType: h('claim_type'),
      subject: h('subject'),
      payloadHash: h('payload_hash'),
      payloadEncoding: shape[0]! & 1 ? 'xdr' : 'raw',
      replay:
        shape[1]! & 1 ? { mode: 'unique-id', claimId: h('claim_id') } : { mode: 'sequence', nonce: number('nonce') },
      issuedAt: number('issued_at'),
      expiresAt: number('expires_at'),
    },
  };
}

describe('shared corpus', () => {
  const corpus = load('corpus-v1.json') as { seed: string; count: number; chunk: number; chunk_sha256: string[] };

  // Whole groups only, at least one: the mutation checks ask for fewer claims.
  const count = Math.min(corpus.count, Math.ceil(RUNS / corpus.chunk) * corpus.chunk);

  it(`builds the same ${count} preimages as the reference encoder`, () => {
    const digests: string[] = [];
    for (let start = 0; start < count; start += corpus.chunk) {
      const hash = createHash('sha256');
      for (let i = start; i < start + corpus.chunk; i++) {
        const { claim, ctx } = corpusClaim(corpus.seed, i);
        hash.update(encodeClaim(claim, ctx));
      }
      digests.push(hash.digest('hex'));
    }
    expect(digests).toEqual(corpus.chunk_sha256.slice(0, count / corpus.chunk));
  }, 60_000);

  // CI gives both languages a fresh seed, then compares the two files byte for byte.
  it.runIf(process.env.COREFLOW_CORPUS_OUT)('writes the preimages of a seed chosen by the caller', () => {
    const seed = process.env.COREFLOW_CORPUS_SEED ?? corpus.seed;
    const preimages = Array.from({ length: corpus.count }, (_, i) => {
      const { claim, ctx } = corpusClaim(seed, i);
      return encodeClaim(claim, ctx);
    });
    writeFileSync(process.env.COREFLOW_CORPUS_OUT!, Buffer.concat(preimages));
  }, 60_000);

  it('builds the ledger keys and Claim argument that coreflow-attest uses', () => {
    const layout = load('storage-v1.json') as { seed: string; cases: Record<string, string>[] };
    expect(layout.cases).toHaveLength(8);
    layout.cases.forEach((expected, i) => {
      const { claim } = corpusClaim(layout.seed, i);
      const contract = expected.contract_id!;
      const claimId = claim.replay.mode === 'unique-id' ? claim.replay.claimId : new Uint8Array(32);
      const hex = (key: string) => Buffer.from(key, 'base64').toString('hex');
      // LedgerKey::ContractData = type 6, contract address, key ScVal, durability 1 (persistent).
      const ledgerKey = (scVal: string) =>
        `0000000600000001${Buffer.from(StrKey.decodeContract(contract)).toString('hex')}${scVal}00000001`;
      expect(hex(issuerLedgerKey(contract, claim.issuer))).toBe(ledgerKey(expected.issuer_key!));
      expect(hex(sequenceLedgerKey(contract, claim))).toBe(ledgerKey(expected.sequence_key!));
      expect(hex(usedClaimLedgerKey(contract, claim.issuer, claimId))).toBe(ledgerKey(expected.used_key!));
      expect(claimToScVal(claim).toXDR('hex')).toBe(expected.claim);
    });
  });
});
