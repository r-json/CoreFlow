import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { fromHex } from '@coreflow/sdk';
import { EXIT_IO_OR_ENV, EXIT_OK, EXIT_USAGE_OR_INPUT, EXIT_VERIFICATION_FAILED } from '../src/exitCodes.js';
import { VECTORS, invokeCli, vectorToClaimJSON } from './helpers.js';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** Pure Stellar Ed25519 secret seed strkey encoder (version byte 18 << 3 + CRC16-XModem). */
function encodeEd25519SecretStrkey(seed: Uint8Array): string {
  const payload = new Uint8Array(35);
  payload[0] = 18 << 3; // 'S'
  payload.set(seed, 1);
  let crc = 0x0000;
  for (let i = 0; i < 33; i++) {
    crc ^= payload[i]! << 8;
    for (let b = 0; b < 8; b++) {
      crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  payload[33] = crc & 0xff;
  payload[34] = (crc >> 8) & 0xff;
  let out = '';
  for (let i = 0; i < 35; i += 5) {
    const b0 = payload[i]!;
    const b1 = payload[i + 1]!;
    const b2 = payload[i + 2]!;
    const b3 = payload[i + 3]!;
    const b4 = payload[i + 4]!;
    out += BASE32_ALPHABET[b0 >> 3]!;
    out += BASE32_ALPHABET[((b0 & 0x07) << 2) | (b1 >> 6)]!;
    out += BASE32_ALPHABET[(b1 >> 1) & 0x1f]!;
    out += BASE32_ALPHABET[((b1 & 0x01) << 4) | (b2 >> 4)]!;
    out += BASE32_ALPHABET[((b2 & 0x0f) << 1) | (b3 >> 7)]!;
    out += BASE32_ALPHABET[(b3 >> 2) & 0x1f]!;
    out += BASE32_ALPHABET[((b3 & 0x03) << 3) | (b4 >> 5)]!;
    out += BASE32_ALPHABET[b4 & 0x1f]!;
  }
  return out;
}

describe('coreflow sign', () => {
  it('reproduces all 6 valid canonical vectors byte-for-byte via --key-env (hex seed)', async () => {
    for (const v of VECTORS.valid) {
      const issuer = VECTORS.issuers.find((i) => i.public_key_hex === v.claim.issuer_hex)!;
      const claimJson = JSON.stringify(vectorToClaimJSON(v));

      const res = await invokeCli(
        [
          'sign',
          '--claim',
          '-',
          '--network-passphrase',
          v.context.network_passphrase,
          '--contract',
          v.context.contract_id,
          '--key-env',
          'TEST_ISSUER_SEED',
          '--json',
        ],
        {
          stdin: claimJson,
          env: { TEST_ISSUER_SEED: issuer.seed_hex },
        },
      );

      expect(res.exitCode, v.name).toBe(EXIT_OK);
      expect(res.stderr).toBe('');
      expect(res.stdout).not.toContain(issuer.seed_hex);

      const out = JSON.parse(res.stdout);
      expect(out.ok).toBe(true);
      expect(out.exitCode).toBe(EXIT_OK);
      expect(out.preimageHex).toBe(v.preimage_hex);
      expect(out.signatureHex).toBe(v.signature_hex);
      expect(out.claim).toEqual(vectorToClaimJSON(v));
    }
  });

  it('signs via default COREFLOW_ISSUER_SECRET env var using S... strkey and via --key-file', async () => {
    const v = VECTORS.valid[0]!;
    const issuer = VECTORS.issuers[0]!;
    const strkeySecret = encodeEd25519SecretStrkey(fromHex(issuer.seed_hex));

    // Default env var
    const envRes = await invokeCli(
      [
        'sign',
        '--claim',
        '-',
        '--network',
        'testnet',
        '--contract',
        v.context.contract_id,
        '--json',
      ],
      {
        stdin: JSON.stringify(vectorToClaimJSON(v)),
        env: { COREFLOW_ISSUER_SECRET: strkeySecret },
      },
    );
    expect(envRes.exitCode).toBe(EXIT_OK);
    expect(envRes.stdout).not.toContain(strkeySecret);
    expect(JSON.parse(envRes.stdout).signatureHex).toBe(v.signature_hex);

    // Explicit --key-file
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'coreflow-cli-sign-'));
    const keyFile = path.join(dir, 'issuer.key');
    fs.writeFileSync(keyFile, `${strkeySecret}\n`, { mode: 0o600 });
    try {
      const fileRes = await invokeCli(
        [
          'sign',
          '--claim',
          '-',
          '--network',
          'testnet',
          '--contract',
          v.context.contract_id,
          '--key-file',
          keyFile,
          '--json',
        ],
        { stdin: JSON.stringify(vectorToClaimJSON(v)) },
      );
      expect(fileRes.exitCode).toBe(EXIT_OK);
      expect(fileRes.stdout).not.toContain(strkeySecret);
      expect(JSON.parse(fileRes.stdout).signatureHex).toBe(v.signature_hex);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('builds and signs a claim directly from CLI flags and derives issuer automatically', async () => {
    const v = VECTORS.valid[0]!;
    const issuer = VECTORS.issuers[0]!;

    const res = await invokeCli(
      [
        'sign',
        '--claim-type',
        'marketplace.delivery.v1',
        '--subject',
        v.claim.subject_hex,
        '--payload',
        'delivered',
        '--replay',
        'sequence',
        '--nonce',
        '0',
        '--issued-at',
        v.claim.issued_at,
        '--expires-at',
        v.claim.expires_at,
        '--network',
        'testnet',
        '--contract',
        v.context.contract_id,
        '--json',
      ],
      { env: { COREFLOW_ISSUER_SECRET: issuer.seed_hex } },
    );

    expect(res.exitCode).toBe(EXIT_OK);
    const out = JSON.parse(res.stdout);
    expect(out.preimageHex).toBe(v.preimage_hex);
    expect(out.signatureHex).toBe(v.signature_hex);
  });

  it('rejects raw secret flags (--secret, --key, --seed, --private-key, -s, -k) with exit 2 and never echoes the secret', async () => {
    const sentinel = 'SBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB';
    for (const flag of ['--secret', '--key', '--seed', '--private-key', '-s', '-k']) {
      const res = await invokeCli(['sign', flag, sentinel, '--json']);
      expect(res.exitCode, flag).toBe(EXIT_USAGE_OR_INPUT);
      expect(res.stdout, flag).not.toContain(sentinel);
      expect(res.stderr, flag).not.toContain(sentinel);
      const parsed = JSON.parse(res.stdout);
      expect(parsed.ok).toBe(false);
      expect(parsed.exitCode).toBe(EXIT_USAGE_OR_INPUT);
      expect(parsed.error.code).toBe('SecretArgForbidden');
    }
  });

  it('exits 3 with valid JSON when --key-env is unset or --key-file does not exist', async () => {
    const v = VECTORS.valid[0]!;
    const common = [
      'sign',
      '--claim',
      '-',
      '--network',
      'testnet',
      '--contract',
      v.context.contract_id,
      '--json',
    ];

    const missingEnv = await invokeCli([...common, '--key-env', 'UNSET_KEY_VAR'], {
      stdin: JSON.stringify(vectorToClaimJSON(v)),
      env: {},
    });
    expect(missingEnv.exitCode).toBe(EXIT_IO_OR_ENV);
    expect(missingEnv.stderr).toBe('');
    expect(JSON.parse(missingEnv.stdout)).toMatchObject({ ok: false, exitCode: EXIT_IO_OR_ENV });

    const missingFile = await invokeCli([...common, '--key-file', '/nonexistent/path/issuer.key'], {
      stdin: JSON.stringify(vectorToClaimJSON(v)),
    });
    expect(missingFile.exitCode).toBe(EXIT_IO_OR_ENV);
    expect(missingFile.stderr).toBe('');
    expect(JSON.parse(missingFile.stdout)).toMatchObject({ ok: false, exitCode: EXIT_IO_OR_ENV });
  });

  it('never leaks malformed secret content from env or file in stdout, stderr, or --json errors', async () => {
    const v = VECTORS.valid[0]!;
    const badSecret = 'SMALFORMED_SECRET_LEAK_SENTINEL_1234567890';
    const res = await invokeCli(
      [
        'sign',
        '--claim',
        '-',
        '--network',
        'testnet',
        '--contract',
        v.context.contract_id,
        '--json',
      ],
      {
        stdin: JSON.stringify(vectorToClaimJSON(v)),
        env: { COREFLOW_ISSUER_SECRET: badSecret },
      },
    );

    expect(res.exitCode).toBe(EXIT_USAGE_OR_INPUT);
    expect(res.stdout).not.toContain(badSecret);
    expect(res.stderr).not.toContain(badSecret);
    const parsed = JSON.parse(res.stdout);
    expect(parsed.ok).toBe(false);
    expect(parsed.exitCode).toBe(EXIT_USAGE_OR_INPUT);
  });

  it('returns exit 1 with IssuerMismatch and scrubs secrets when claim.issuer mismatches signing key', async () => {
    const v = VECTORS.valid[0]!; // signed by issuer 0
    const wrongIssuer = VECTORS.issuers[1]!;

    const res = await invokeCli(
      [
        'sign',
        '--claim',
        '-',
        '--network',
        'testnet',
        '--contract',
        v.context.contract_id,
        '--json',
      ],
      {
        stdin: JSON.stringify(vectorToClaimJSON(v)),
        env: { COREFLOW_ISSUER_SECRET: wrongIssuer.seed_hex },
      },
    );

    expect(res.exitCode).toBe(EXIT_VERIFICATION_FAILED);
    expect(res.stdout).not.toContain(wrongIssuer.seed_hex);
    expect(res.stderr).not.toContain(wrongIssuer.seed_hex);
    const parsed = JSON.parse(res.stdout);
    expect(parsed.ok).toBe(false);
    expect(parsed.error.code).toBe('IssuerMismatch');
  });

  it('rejects passing both --key-env and --key-file simultaneously with exit 2', async () => {
    const res = await invokeCli(['sign', '--key-env', 'FOO', '--key-file', 'bar.key', '--json']);
    expect(res.exitCode).toBe(EXIT_USAGE_OR_INPUT);
    expect(JSON.parse(res.stdout).ok).toBe(false);
  });

  it('rejects --secret=<value> syntax and bad-checksum 56-char S... keys without echoing secret bytes', async () => {
    const badChecksumKey = 'SAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

    const eqFlag = await invokeCli(['sign', `--secret=${badChecksumKey}`, '--json']);
    expect(eqFlag.exitCode).toBe(EXIT_USAGE_OR_INPUT);
    expect(eqFlag.stdout).not.toContain(badChecksumKey);
    expect(eqFlag.stderr).not.toContain(badChecksumKey);

    const v = VECTORS.valid[0]!;
    const badEnv = await invokeCli(
      ['sign', '--claim', '-', '--network', 'testnet', '--contract', v.context.contract_id, '--json'],
      { stdin: JSON.stringify(vectorToClaimJSON(v)), env: { COREFLOW_ISSUER_SECRET: badChecksumKey } },
    );
    expect(badEnv.exitCode).toBe(EXIT_USAGE_OR_INPUT);
    expect(badEnv.stdout).not.toContain(badChecksumKey);
    expect(badEnv.stderr).not.toContain(badChecksumKey);
    expect(JSON.parse(badEnv.stdout)).toMatchObject({ ok: false, exitCode: EXIT_USAGE_OR_INPUT });
  });

  it('produces readable human output when --json is omitted and still scrubs secret material', async () => {
    const v = VECTORS.valid[0]!;
    const issuer = VECTORS.issuers[0]!;
    const res = await invokeCli(
      ['sign', '--claim', '-', '--network', 'testnet', '--contract', v.context.contract_id],
      { stdin: JSON.stringify(vectorToClaimJSON(v)), env: { COREFLOW_ISSUER_SECRET: issuer.seed_hex } },
    );
    expect(res.exitCode).toBe(EXIT_OK);
    expect(res.stderr).toBe('');
    expect(res.stdout).toContain(`Preimage:  ${v.preimage_hex}`);
    expect(res.stdout).toContain(`Signature: ${v.signature_hex}`);
    expect(res.stdout).not.toContain(issuer.seed_hex);
  });
});
