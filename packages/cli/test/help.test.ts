import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { COMMANDS } from '../src/help.js';
import { invokeCli } from './helpers.js';

const SRC = path.resolve(import.meta.dirname, '../src');

/** Every flag a command's source passes to parseArgs. */
function flagsInSource(command: string): string[] {
  const read = (file: string) => fs.readFileSync(path.join(SRC, file), 'utf8');
  const block = (text: string, start: string, end: string) => {
    const from = text.indexOf(start);
    expect(from, `${start} not found for ${command}`).toBeGreaterThan(-1);
    return text.slice(from, text.indexOf(end, from));
  };
  const source = read(`commands/${command}.ts`);
  let options = block(source, 'options: {', '\n    },');
  if (options.includes('...RPC_FLAGS')) options += block(read('rpcInput.ts'), 'RPC_FLAGS = {', '} as const');
  return [...options.matchAll(/^\s*'?([a-z-]+)'?: \{ type:/gm)].map((m) => m[1]!);
}

describe('command help', () => {
  it.each(COMMANDS)('%s --help names every flag the command accepts and exits 0', async (command) => {
    const flags = flagsInSource(command);
    expect(flags).toContain('json');
    for (const help of ['--help', '-h']) {
      const { exitCode, stdout: text, stderr } = await invokeCli([command, help]);
      expect(exitCode).toBe(0);
      expect(text).toContain(`coreflow ${command}`);
      for (const flag of flags) expect(text, `--${flag} is missing`).toMatch(new RegExp(`--${flag}(?![a-z-])`));
      for (const [, shown] of text.matchAll(/(?<![a-z-])--([a-z-]+)/g)) {
        expect([...flags, 'help'], `--${shown} does not exist`).toContain(shown);
      }
      expect(stderr).toBe('');
    }
  });

  it('gives help before reading anything else on the line', async () => {
    const { exitCode, stdout } = await invokeCli(['sign', '--help', '--json']);
    expect(exitCode).toBe(0);
    const out = JSON.parse(stdout) as { ok: boolean; command: string; help: string };
    expect(out).toMatchObject({ ok: true, command: 'sign' });
    expect(out.help).toContain('--key-env');
  });

  it('never repeats a secret passed next to --help', async () => {
    const secret = 'ab'.repeat(32);
    const { stdout, stderr } = await invokeCli(['sign', '--secret', secret, '--help']);
    expect(stdout + stderr).not.toContain(secret);
  });

  it('an unknown command still fails', async () => {
    expect((await invokeCli(['nope', '--help'])).exitCode).toBe(2);
  });
});
