import { describe, expect, it } from 'vitest';
import { EXIT_IO_OR_ENV, EXIT_OK, EXIT_USAGE_OR_INPUT, EXIT_VERIFICATION_FAILED } from '../src/exitCodes.js';
import { VECTORS, invokeCli, vectorToClaimJSON } from './helpers.js';

const EXPECTED_ON_CHAIN: Record<string, number | undefined> = {
  InvalidWindow: 1102,
  ClaimExpired: 1103,
  InvalidReplayFields: 1104,
  InvalidSignature: undefined,
};

describe('coreflow verify', () => {
  it('passes all 6 valid canonical vectors with exit 0 and exact 7-step Workbench layout', async () => {
    for (const v of VECTORS.valid) {
      const res = await invokeCli(
        [
          'verify',
          '--claim',
          '-',
          '--signature',
          v.signature_hex,
          '--network-passphrase',
          v.context.network_passphrase,
          '--contract',
          v.context.contract_id,
          '--now',
          v.now,
          '--json',
        ],
        { stdin: JSON.stringify(vectorToClaimJSON(v)) },
      );

      expect(res.exitCode, v.name).toBe(EXIT_OK);
      expect(res.stderr).toBe('');
      const out = JSON.parse(res.stdout);
      expect(out.ok).toBe(true);
      expect(out.exitCode).toBe(EXIT_OK);
      expect(out.preimageHex).toBe(v.preimage_hex);
      expect(out.now).toBe(v.now);
      expect(out.steps.map((s: { id: string; status: string }) => [s.id, s.status])).toEqual([
        ['registry', 'contract-only'],
        ['window', 'pass'],
        ['expiry', 'pass'],
        ['replay-fields', 'pass'],
        ['replay-state', 'contract-only'],
        ['signature', 'pass'],
        ['consume', 'contract-only'],
      ]);
    }
  });

  it('rejects all 10 invalid canonical vectors with exit 1 and exact error codes / nextStep', async () => {
    for (const v of VECTORS.invalid) {
      const res = await invokeCli(
        [
          'verify',
          '--claim',
          '-',
          '--signature',
          v.signature_hex,
          '--network-passphrase',
          v.context.network_passphrase,
          '--contract',
          v.context.contract_id,
          '--now',
          v.now,
          '--json',
        ],
        { stdin: JSON.stringify(vectorToClaimJSON(v)) },
      );

      expect(res.exitCode, v.name).toBe(EXIT_VERIFICATION_FAILED);
      expect(res.stderr).toBe('');
      const out = JSON.parse(res.stdout);
      expect(out.ok).toBe(false);
      expect(out.exitCode).toBe(EXIT_VERIFICATION_FAILED);
      expect(out.failure.code).toBe(v.expected_error);
      expect(out.failure.onChainCode).toBe(EXPECTED_ON_CHAIN[v.expected_error!]);
      expect(typeof out.failure.nextStep).toBe('string');
      expect(out.failure.nextStep.length).toBeGreaterThan(0);
    }
  });

  it('stops at 1102 InvalidWindow before 1103 ClaimExpired on multi-fault claims and marks later steps not-reached', async () => {
    const v = VECTORS.valid[0]!;
    const badClaim = {
      ...vectorToClaimJSON(v),
      issued_at: '1790003600',
      expires_at: '1790003600', // fails step 2 (1102 InvalidWindow)
      claim_id: '11'.repeat(32), // also fails step 4 (1104 InvalidReplayFields)
    };

    const res = await invokeCli(
      [
        'verify',
        '--claim',
        '-',
        '--signature',
        '00'.repeat(64), // also fails step 6 (InvalidSignature)
        '--network-passphrase',
        v.context.network_passphrase,
        '--contract',
        v.context.contract_id,
        '--now',
        '1790099999', // also fails step 3 (1103 ClaimExpired)
        '--json',
      ],
      { stdin: JSON.stringify(badClaim) },
    );

    expect(res.exitCode).toBe(EXIT_VERIFICATION_FAILED);
    const out = JSON.parse(res.stdout);
    expect(out.failure.code).toBe('InvalidWindow');
    expect(out.failure.onChainCode).toBe(1102);
    expect(out.steps.map((s: { id: string; status: string }) => [s.id, s.status])).toEqual([
      ['registry', 'contract-only'],
      ['window', 'fail'],
      ['expiry', 'not-reached'],
      ['replay-fields', 'not-reached'],
      ['replay-state', 'contract-only'],
      ['signature', 'not-reached'],
      ['consume', 'contract-only'],
    ]);
  });

  it('accepts a signed bundle directly piped from coreflow sign --json', async () => {
    const v = VECTORS.valid[0]!;
    const issuer = VECTORS.issuers[0]!;
    const signed = await invokeCli(
      [
        'sign',
        '--claim',
        '-',
        '--network-passphrase',
        v.context.network_passphrase,
        '--contract',
        v.context.contract_id,
        '--json',
      ],
      {
        stdin: JSON.stringify(vectorToClaimJSON(v)),
        env: { COREFLOW_ISSUER_SECRET: issuer.seed_hex },
      },
    );
    expect(signed.exitCode).toBe(EXIT_OK);

    const verified = await invokeCli(['verify', '--claim', '-', '--now', v.now, '--json'], {
      stdin: signed.stdout,
    });
    expect(verified.exitCode).toBe(EXIT_OK);
    expect(JSON.parse(verified.stdout).ok).toBe(true);
  });

  it('exits 2 on malformed JSON/signature and exits 3 on missing file with valid --json stdout', async () => {
    const badJson = await invokeCli(
      ['verify', '--claim', '-', '--signature', '00'.repeat(64), '--network', 'testnet', '--contract', VECTORS.valid[0]!.context.contract_id, '--json'],
      { stdin: '{not-json' },
    );
    expect(badJson.exitCode).toBe(EXIT_USAGE_OR_INPUT);
    expect(badJson.stderr).toBe('');
    expect(JSON.parse(badJson.stdout)).toMatchObject({ ok: false, exitCode: EXIT_USAGE_OR_INPUT });

    const missing = await invokeCli(['verify', '--claim', '/does/not/exist.json', '--json']);
    expect(missing.exitCode).toBe(EXIT_IO_OR_ENV);
    expect(missing.stderr).toBe('');
    expect(JSON.parse(missing.stdout)).toMatchObject({ ok: false, exitCode: EXIT_IO_OR_ENV });
  });
});
