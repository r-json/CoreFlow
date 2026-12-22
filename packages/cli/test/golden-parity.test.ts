import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { claimFromJSON, encodeClaim, fromHex, toHex } from '@coreflow/sdk';
import { runVerification } from '../../../apps/workbench/src/lib/verification.js';
import { inspectPreimage as wbInspect } from '../../../apps/workbench/src/lib/inspect.js';
import { lookupError as wbLookup } from '../../../apps/workbench/src/lib/errorCatalog.js';
import { EXIT_OK, EXIT_VERIFICATION_FAILED } from '../src/exitCodes.js';
import { VECTORS, invokeCli, vectorToClaimJSON } from './helpers.js';

const GOLDEN_PATH = path.resolve(import.meta.dirname, 'fixtures/golden-vectors.json');

describe('Workbench 16-vector golden-file parity', () => {
  it('matches apps/workbench runVerification and committed golden fixtures on all 16 canonical vectors', async () => {
    const golden = JSON.parse(fs.readFileSync(GOLDEN_PATH, 'utf8'));
    const allVectors = [
      ...VECTORS.valid.map((v) => ({ kind: 'valid' as const, v })),
      ...VECTORS.invalid.map((v) => ({ kind: 'invalid' as const, v })),
    ];
    expect(allVectors).toHaveLength(16);

    for (const { kind, v } of allVectors) {
      const claim = claimFromJSON(vectorToClaimJSON(v));
      const ctx = { networkPassphrase: v.context.network_passphrase, contractId: v.context.contract_id };
      const wb = runVerification(claim, ctx, fromHex(v.signature_hex), BigInt(v.now));

      const jsonRes = await invokeCli(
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

      const expectedExit = kind === 'valid' ? EXIT_OK : EXIT_VERIFICATION_FAILED;
      expect(jsonRes.exitCode, v.name).toBe(expectedExit);
      expect(jsonRes.stderr, v.name).toBe('');
      const cliOut = JSON.parse(jsonRes.stdout);

      expect(cliOut.ok, v.name).toBe(wb.ok);
      expect(cliOut.steps, v.name).toEqual(wb.steps);
      expect(cliOut.failure, v.name).toEqual(wb.failure);
      expect(cliOut.preimageHex, v.name).toBe(wb.preimageHex);
      expect(cliOut.now, v.name).toBe(wb.now.toString());
      expect(cliOut, `golden verify ${v.name}`).toEqual(golden.verify[v.name]);

      // Human-readable output also exits cleanly with the same exit code
      const textRes = await invokeCli(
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
        ],
        { stdin: JSON.stringify(vectorToClaimJSON(v)) },
      );
      expect(textRes.exitCode, `${v.name} text`).toBe(expectedExit);
      expect(textRes.stdout.length, `${v.name} text stdout`).toBeGreaterThan(20);
    }
  });

  it('matches apps/workbench inspectPreimage and committed golden fixtures across all 16 canonical vectors', async () => {
    const golden = JSON.parse(fs.readFileSync(GOLDEN_PATH, 'utf8'));
    const allVectors = [...VECTORS.valid, ...VECTORS.invalid];
    expect(allVectors).toHaveLength(16);

    for (const v of allVectors) {
      const claim = claimFromJSON(vectorToClaimJSON(v));
      const ctx = { networkPassphrase: v.context.network_passphrase, contractId: v.context.contract_id };
      const preimageHex = v.preimage_hex ?? toHex(encodeClaim(claim, ctx));
      const wb = wbInspect(fromHex(preimageHex), {
        now: BigInt(v.now),
        expectedPassphrase: v.context.network_passphrase,
        expectedContractId: v.context.contract_id,
      });

      const res = await invokeCli([
        'inspect',
        preimageHex,
        '--network-passphrase',
        v.context.network_passphrase,
        '--contract',
        v.context.contract_id,
        '--now',
        v.now,
        '--json',
      ]);

      expect(res.exitCode, v.name).toBe(EXIT_OK);
      expect(res.stderr, v.name).toBe('');
      const cliOut = JSON.parse(res.stdout);
      expect(cliOut.rows, v.name).toEqual(wb.rows);
      expect(cliOut.warnings, v.name).toEqual(wb.warnings);
      expect(cliOut, `golden inspect ${v.name}`).toEqual(golden.inspect[v.name]);
    }
  });

  it('matches apps/workbench lookupError and committed golden fixtures for 1101-1109, host trap, SDK errors, and caveats', async () => {
    const golden = JSON.parse(fs.readFileSync(GOLDEN_PATH, 'utf8'));
    const queries = [
      '1101',
      '1102',
      '1103',
      '1104',
      '1105',
      '1106',
      '1107',
      '1108',
      '1109',
      'Error(Crypto, InvalidInput)',
      'InvalidSignature',
      'IssuerMismatch',
      'InvalidInput',
      '9999',
    ];

    for (const q of queries) {
      const wb = wbLookup(q)!;
      const res = await invokeCli(['explain', q, '--json']);
      expect(res.exitCode, q).toBe(EXIT_OK);
      const cliOut = JSON.parse(res.stdout);
      expect(cliOut.matched, q).toBe(wb.matched);
      expect(cliOut.entries, q).toEqual(wb.entries);
      expect(cliOut.caveat, q).toEqual(wb.caveat);
      expect(cliOut, `golden explain ${q}`).toEqual(golden.explain[q]);
    }
  });
});
