import { describe, expect, it } from 'vitest';
import { EXIT_IO_OR_ENV, EXIT_OK, EXIT_USAGE_OR_INPUT, EXIT_VERIFICATION_FAILED } from '../src/exitCodes.js';
import { VECTORS, invokeCli } from './helpers.js';

describe('coreflow inspect', () => {
  it('decodes all 14 fields of a valid 256-byte preimage with exact offsets, sizes, and Workbench meanings', async () => {
    const v = VECTORS.valid[0]!;
    const res = await invokeCli([
      'inspect',
      v.preimage_hex,
      '--network-passphrase',
      v.context.network_passphrase,
      '--contract',
      v.context.contract_id,
      '--now',
      v.now,
      '--json',
    ]);

    expect(res.exitCode).toBe(EXIT_OK);
    expect(res.stderr).toBe('');
    const out = JSON.parse(res.stdout);
    expect(out.ok).toBe(true);
    expect(out.warnings).toEqual([]);
    expect(out.rows).toHaveLength(14);
    expect(out.rows[0]).toMatchObject({
      name: 'magic',
      offset: 0,
      size: 4,
      hex: '4346434c',
      meaning: '"CFCL", the CoreFlow claim marker',
      tone: 'ok',
    });
    expect(out.rows[1]).toMatchObject({
      name: 'version',
      offset: 4,
      size: 2,
      hex: '0001',
      meaning: 'Wire version 1 (claim-format v0.1)',
      tone: 'ok',
    });
    expect(out.rows[2]).toMatchObject({
      name: 'network_id',
      offset: 6,
      size: 32,
      meaning: `Matches "${v.context.network_passphrase}"`,
      tone: 'ok',
    });
    expect(out.rows[3]).toMatchObject({
      name: 'contract',
      offset: 38,
      size: 32,
      meaning: `Matches ${v.context.contract_id}`,
      tone: 'ok',
    });
    expect(out.rows[5]).toMatchObject({
      name: 'claim_type',
      offset: 102,
      size: 32,
      meaning: 'SHA-256("marketplace.delivery.v1")',
      tone: 'ok',
    });
    expect(out.rows[13]).toMatchObject({
      name: 'expires_at',
      offset: 248,
      size: 8,
    });
  });

  it('accepts 0x-prefixed/whitespace-formatted hex via --file - and reports expiry warnings', async () => {
    const v = VECTORS.valid[0]!;
    const formatted = '0x' + v.preimage_hex.slice(0, 64) + '\n  ' + v.preimage_hex.slice(64);
    const res = await invokeCli(
      ['inspect', '--file', '-', '--now', '1790099999', '--json'],
      { stdin: formatted },
    );

    expect(res.exitCode).toBe(EXIT_OK);
    const out = JSON.parse(res.stdout);
    expect(out.ok).toBe(true);
    expect(out.warnings).toContain('This claim has expired; a contract would now reject it with 1103 ClaimExpired.');
  });

  it('reports decodeError with exit 1 on a 256-byte buffer with bad magic while still returning all 14 raw rows', async () => {
    const badMagic = '00000000' + VECTORS.valid[0]!.preimage_hex.slice(8);
    const res = await invokeCli(['inspect', badMagic, '--json']);

    expect(res.exitCode).toBe(EXIT_VERIFICATION_FAILED);
    expect(res.stderr).toBe('');
    const out = JSON.parse(res.stdout);
    expect(out.ok).toBe(false);
    expect(out.decodeError).toMatch(/CFCL/);
    expect(out.rows).toHaveLength(14);
    expect(out.rows[0].tone).toBe('warn');
  });

  it('exits 2 on non-256-byte hex and exits 3 on unreadable file, with valid --json stdout', async () => {
    const short = await invokeCli(['inspect', 'deadbeef', '--json']);
    expect(short.exitCode).toBe(EXIT_USAGE_OR_INPUT);
    expect(short.stderr).toBe('');
    expect(JSON.parse(short.stdout)).toMatchObject({ ok: false, exitCode: EXIT_USAGE_OR_INPUT });

    const missing = await invokeCli(['inspect', '--file', '/missing/preimage.hex', '--json']);
    expect(missing.exitCode).toBe(EXIT_IO_OR_ENV);
    expect(missing.stderr).toBe('');
    expect(JSON.parse(missing.stdout)).toMatchObject({ ok: false, exitCode: EXIT_IO_OR_ENV });
  });
});
