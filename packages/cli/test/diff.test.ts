import { describe, expect, it } from 'vitest';
import { EXIT_IO_OR_ENV, EXIT_OK, EXIT_USAGE_OR_INPUT, EXIT_VERIFICATION_FAILED } from '../src/exitCodes.js';
import { VECTORS, invokeCli } from './helpers.js';

describe('coreflow diff', () => {
  it('exits 0 when two 256-byte preimages are byte-identical', async () => {
    const hex = VECTORS.valid[0]!.preimage_hex;
    const res = await invokeCli(['diff', hex, hex, '--json']);

    expect(res.exitCode).toBe(EXIT_OK);
    expect(res.stderr).toBe('');
    const out = JSON.parse(res.stdout);
    expect(out).toMatchObject({
      ok: true,
      exitCode: EXIT_OK,
      identical: true,
      firstDiff: null,
      diffs: [],
    });
  });

  it('exits 1 and pinpoints exact field name and byte offset on a single-bit flip at offset 135 (subject)', async () => {
    const hexA = VECTORS.valid[0]!.preimage_hex;
    // Flip 1 bit in byte 135 (hex chars 270..271, inside subject [134..166))
    const byte135 = parseInt(hexA.slice(270, 272), 16);
    const flipped = (byte135 ^ 0x01).toString(16).padStart(2, '0');
    const hexB = hexA.slice(0, 270) + flipped + hexA.slice(272);

    const res = await invokeCli(['diff', hexA, hexB, '--json']);
    expect(res.exitCode).toBe(EXIT_VERIFICATION_FAILED);
    expect(res.stderr).toBe('');
    const out = JSON.parse(res.stdout);
    expect(out.ok).toBe(false);
    expect(out.identical).toBe(false);
    expect(out.firstDiff).toEqual({
      field: 'subject',
      fieldOffset: 134,
      byteOffset: 135,
      byteA: byte135.toString(16).padStart(2, '0'),
      byteB: flipped,
    });
    expect(out.diffs).toHaveLength(1);
    expect(out.diffs[0]).toMatchObject({
      name: 'subject',
      offset: 134,
      size: 32,
      firstByteOffset: 135,
    });
  });

  it('diffing sequence-first vs sequence-next pinpoints nonce at byte offset 207', async () => {
    const a = VECTORS.valid[0]!.preimage_hex;
    const b = VECTORS.valid[1]!.preimage_hex;
    const res = await invokeCli(['diff', a, b, '--json']);

    expect(res.exitCode).toBe(EXIT_VERIFICATION_FAILED);
    const out = JSON.parse(res.stdout);
    expect(out.firstDiff).toMatchObject({ field: 'nonce', fieldOffset: 200, byteOffset: 207 });
    expect(out.diffs.map((d: { name: string }) => d.name)).toEqual(['nonce']);
  });

  it('exits 2 on malformed input and exits 3 on missing --file-a/--file-b with valid --json stdout', async () => {
    const bad = await invokeCli(['diff', 'abcd', VECTORS.valid[0]!.preimage_hex, '--json']);
    expect(bad.exitCode).toBe(EXIT_USAGE_OR_INPUT);
    expect(bad.stderr).toBe('');
    expect(JSON.parse(bad.stdout)).toMatchObject({ ok: false, exitCode: EXIT_USAGE_OR_INPUT });

    const missing = await invokeCli(['diff', '--file-a', '/missing/a.hex', '--file-b', '/missing/b.hex', '--json']);
    expect(missing.exitCode).toBe(EXIT_IO_OR_ENV);
    expect(missing.stderr).toBe('');
    expect(JSON.parse(missing.stdout)).toMatchObject({ ok: false, exitCode: EXIT_IO_OR_ENV });
  });
});
