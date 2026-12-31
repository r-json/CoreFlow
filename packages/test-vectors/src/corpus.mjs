/**
 * The shared property-test corpus and storage layout, built by the independent
 * reference encoder. `coreflow-attest` and `@coreflow/sdk` generate the same
 * claims from the same seed and must reach the same bytes.
 *
 * Generation rule, repeated in packages/attest/tests/property.rs and
 * packages/sdk/test/property.test.ts. With h(name) = SHA-256("<seed>:<i>:<name>"):
 *
 *   network passphrase  "Corpus network " + hex(h("network")[0..4])
 *   contract hash, issuer, claim_type, subject, payload_hash   h(name)
 *   payload_encoding    h("shape")[0] & 1
 *   replay_mode         h("shape")[1] & 1
 *   nonce               u64("nonce") in sequence mode, else 0
 *   claim_id            h("claim_id") in unique-id mode, else 32 zero bytes
 *   issued_at, expires_at   u64(name)
 *
 *   u64(name): let d = h(name); by d[0] % 8:
 *     0 -> 0, 1 -> 1, 2 -> 2^64-1, 3 -> 2^64-2, 4 -> 2^63, else d[8..16] big-endian
 */
import { createHash } from 'node:crypto';
import { encodePreimage, encodeStrkey, sha256, toHex } from './index.mjs';

export const CORPUS_SEED = 'coreflow-corpus-v1';
export const CORPUS_COUNT = 10_000;
export const CORPUS_CHUNK = 1_000;

const U64_MAX = 0xffffffffffffffffn;
const EDGES = [0n, 1n, U64_MAX, U64_MAX - 1n, 1n << 63n];
const ZERO32 = new Uint8Array(32);

/** Claim number `i` of the corpus, with the context it is encoded under. */
export function corpusClaim(seed, i) {
  const h = (name) => sha256(`${seed}:${i}:${name}`);
  const u64 = (name) => {
    const d = h(name);
    return EDGES[d[0] % 8] ?? new DataView(d.buffer, d.byteOffset).getBigUint64(8);
  };
  const shape = h('shape');
  const replayMode = shape[1] & 1;
  return {
    ctx: { networkPassphrase: `Corpus network ${toHex(h('network').slice(0, 4))}`, contractHash: h('contract') },
    claim: {
      issuer: h('issuer'),
      claimType: h('claim_type'),
      subject: h('subject'),
      payloadHash: h('payload_hash'),
      payloadEncoding: shape[0] & 1,
      replayMode,
      nonce: replayMode === 0 ? u64('nonce') : 0n,
      claimId: replayMode === 1 ? h('claim_id') : ZERO32,
      issuedAt: u64('issued_at'),
      expiresAt: u64('expires_at'),
    },
  };
}

/** SHA-256 over every group of 1,000 preimages, so a mismatch names its group. */
export function buildCorpus(seed = CORPUS_SEED, count = CORPUS_COUNT) {
  const chunks = [];
  for (let start = 0; start < count; start += CORPUS_CHUNK) {
    const hash = createHash('sha256');
    for (let i = start; i < Math.min(start + CORPUS_CHUNK, count); i++) {
      const { claim, ctx } = corpusClaim(seed, i);
      hash.update(encodePreimage(claim, ctx));
    }
    chunks.push(hash.digest('hex'));
  }
  return {
    description:
      'Digest of the shared property-test corpus: SHA-256 over each group of 1,000 consecutive 256-byte preimages. ' +
      'Generation rule: packages/test-vectors/src/corpus.mjs.',
    seed,
    count,
    chunk: CORPUS_CHUNK,
    chunk_sha256: chunks,
  };
}

// ---- storage layout: hand-written XDR, independent of @stellar/stellar-base ----

const concat = (...parts) => Uint8Array.from(parts.flatMap((p) => [...p]));
const u32 = (n) => Uint8Array.from([n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
const u64be = (n) => {
  const out = new Uint8Array(8);
  new DataView(out.buffer).setBigUint64(0, n);
  return out;
};
const opaque = (b) => concat(u32(b.length), b, new Uint8Array((4 - (b.length % 4)) % 4));
const scU32 = (n) => concat(u32(3), u32(n));
const scU64 = (n) => concat(u32(5), u64be(n));
const scBytes = (b) => concat(u32(13), opaque(b));
const scSymbol = (s) => concat(u32(15), opaque(new TextEncoder().encode(s)));
const scVec = (...items) => concat(u32(16), u32(1), u32(items.length), ...items);
const scMap = (...entries) =>
  concat(u32(17), u32(1), u32(entries.length), ...entries.flatMap(([k, v]) => [scSymbol(k), v]));

/** The ScVal bytes of the crate's storage keys and of the `Claim` argument, for the first corpus claims. */
export function buildStorageLayout(seed = CORPUS_SEED, count = 8) {
  return {
    description:
      'XDR of the ScVals coreflow-attest uses: its three storage keys (packages/attest/src/storage.rs) and the Claim ' +
      'argument, for the first claims of the shared corpus.',
    seed,
    cases: Array.from({ length: count }, (_, index) => {
      const { claim: c, ctx } = corpusClaim(seed, index);
      const scope = sha256(concat(c.issuer, c.claimType, c.subject));
      return {
        index,
        contract_id: encodeStrkey('contract', ctx.contractHash),
        issuer_key: toHex(scVec(scSymbol('CfaIssuer'), scBytes(c.issuer))),
        sequence_key: toHex(scVec(scSymbol('CfaSeq'), scBytes(scope))),
        used_key: toHex(scVec(scSymbol('CfaUsed'), scBytes(c.issuer), scBytes(c.claimId))),
        claim: toHex(
          scMap(
            ['claim_id', scBytes(c.claimId)],
            ['claim_type', scBytes(c.claimType)],
            ['expires_at', scU64(c.expiresAt)],
            ['issued_at', scU64(c.issuedAt)],
            ['issuer', scBytes(c.issuer)],
            ['nonce', scU64(c.nonce)],
            ['payload_encoding', scU32(c.payloadEncoding)],
            ['payload_hash', scBytes(c.payloadHash)],
            ['replay_mode', scU32(c.replayMode)],
            ['subject', scBytes(c.subject)],
          ),
        ),
      };
    }),
  };
}
