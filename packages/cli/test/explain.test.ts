import { describe, expect, it } from 'vitest';
import { EXIT_OK, EXIT_USAGE_OR_INPUT } from '../src/exitCodes.js';
import { invokeCli } from './helpers.js';

describe('coreflow explain', () => {
  it('resolves every kit error code 1101-1109 by number, #code, Error(Contract, #code), and name', async () => {
    const expected: [number, string][] = [
      [1101, 'IssuerNotRegistered'],
      [1102, 'InvalidWindow'],
      [1103, 'ClaimExpired'],
      [1104, 'InvalidReplayFields'],
      [1105, 'NonceMismatch'],
      [1106, 'ClaimAlreadyUsed'],
      [1107, 'NonceOverflow'],
      [1108, 'IssuerAlreadyRegistered'],
      [1109, 'IssuerNotFound'],
    ];

    for (const [code, name] of expected) {
      for (const query of [String(code), `#${code}`, `Error(Contract, #${code})`, name]) {
        const res = await invokeCli(['explain', query, '--json']);
        expect(res.exitCode, query).toBe(EXIT_OK);
        expect(res.stderr).toBe('');
        const out = JSON.parse(res.stdout);
        expect(out.ok).toBe(true);
        expect(out.entries).toHaveLength(1);
        expect(out.entries[0]).toMatchObject({ scope: 'kit', code, name });
        expect(typeof out.entries[0].meaning).toBe('string');
        expect(typeof out.entries[0].nextStep).toBe('string');
      }
    }
  });

  it('resolves Error(Crypto, InvalidInput) host trap and SDK errors verbatim', async () => {
    const trap = await invokeCli(['explain', 'Error(Crypto, InvalidInput)', '--json']);
    expect(trap.exitCode).toBe(EXIT_OK);
    const trapOut = JSON.parse(trap.stdout);
    expect(trapOut.entries[0]).toMatchObject({
      scope: 'host',
      name: 'Error(Crypto, InvalidInput)',
      step: 6,
    });

    for (const sdkName of ['InvalidSignature', 'IssuerMismatch', 'InvalidInput']) {
      const res = await invokeCli(['explain', sdkName, '--json']);
      expect(res.exitCode, sdkName).toBe(EXIT_OK);
      const out = JSON.parse(res.stdout);
      expect(out.entries[0]).toMatchObject({ scope: 'sdk', name: sdkName });
    }
  });

  it('explains out-of-range contract error numbers with Workbench caveat', async () => {
    const high = await invokeCli(['explain', '9999', '--json']);
    expect(high.exitCode).toBe(EXIT_OK);
    const highOut = JSON.parse(high.stdout);
    expect(highOut.entries).toEqual([]);
    expect(highOut.caveat).toBe('Contract error 9999 is not a coreflow-attest code (those are 1101-1109).');

    const low = await invokeCli(['explain', 'Error(Contract, #1)', '--json']);
    expect(low.exitCode).toBe(EXIT_OK);
    const lowOut = JSON.parse(low.stdout);
    expect(lowOut.entries[0]).toMatchObject({ scope: 'example', code: 1, name: 'HoldNotFound' });
    expect(lowOut.caveat).toContain('not by coreflow-attest');
  });

  it('exits 2 with valid JSON on unrecognized query or unknown command', async () => {
    const unknown = await invokeCli(['explain', 'TotallyMadeUpError', '--json']);
    expect(unknown.exitCode).toBe(EXIT_USAGE_OR_INPUT);
    expect(unknown.stderr).toBe('');
    expect(JSON.parse(unknown.stdout)).toMatchObject({ ok: false, exitCode: EXIT_USAGE_OR_INPUT });

    const badCmd = await invokeCli(['not-a-command', '--json']);
    expect(badCmd.exitCode).toBe(EXIT_USAGE_OR_INPUT);
    expect(badCmd.stderr).toBe('');
    expect(JSON.parse(badCmd.stdout)).toMatchObject({ ok: false, exitCode: EXIT_USAGE_OR_INPUT });
  });
});
