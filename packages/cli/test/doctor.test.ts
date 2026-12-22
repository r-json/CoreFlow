import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { runDoctor, type DoctorProbe } from '../src/commands/doctor.js';
import { EXIT_OK, EXIT_VERIFICATION_FAILED } from '../src/exitCodes.js';
import { invokeCli } from './helpers.js';

function makeIo() {
  let stdout = '';
  let stderr = '';
  return {
    io: {
      stdout: (c: string) => {
        stdout += c;
      },
      stderr: (c: string) => {
        stderr += c;
      },
      env: {},
      readStdin: async () => '',
    },
    getStdout: () => stdout,
    getStderr: () => stderr,
  };
}

describe('coreflow doctor', () => {
  it('passes all 4 checks (Node >=22, pinned rustc +1.97.1, wasm32v1-none on pinned toolchain, stellar >=30.0) and handles stellar warnings', async () => {
    const calls: [string, string[]][] = [];
    const probe: DoctorProbe = {
      nodeVersion: '24.16.0',
      exec: (cmd, args) => {
        calls.push([cmd, args]);
        if (cmd === 'rustc') return { ok: true, stdout: 'rustc 1.97.1 (8bab26f4f 2026-07-14)\n', stderr: '' };
        if (cmd === 'rustup') return { ok: true, stdout: 'wasm32v1-none\nx86_64-unknown-linux-gnu\n', stderr: '' };
        if (cmd === 'stellar') {
          return {
            ok: true,
            stdout:
              '⚠️  settings.dotenv_parent_resolution is not set...\n\nstellar 30.1.0 (91ab0ef)\nstellar-xdr 30.0.0\n',
            stderr: '',
          };
        }
        return { ok: false, stdout: '', stderr: 'unknown' };
      },
    };

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'coreflow-doctor-'));
    const toolchainFile = path.join(dir, 'rust-toolchain.toml');
    fs.writeFileSync(toolchainFile, '[toolchain]\nchannel = "1.97.1"\ntargets = ["wasm32v1-none"]\n');

    try {
      const cap = makeIo();
      const code = await runDoctor(['--toolchain-file', toolchainFile, '--json'], cap.io, true, probe);
      expect(code).toBe(EXIT_OK);
      expect(cap.getStderr()).toBe('');

      // Verify doctor explicitly queried the pinned toolchain, not just the global default.
      expect(calls).toContainEqual(['rustc', ['+1.97.1', '--version']]);
      expect(calls).toContainEqual(['rustup', ['target', 'list', '--installed', '--toolchain', '1.97.1']]);

      const out = JSON.parse(cap.getStdout());
      expect(out.ok).toBe(true);
      expect(out.exitCode).toBe(EXIT_OK);
      expect(out.checks.map((c: { id: string; status: string }) => [c.id, c.status])).toEqual([
        ['node', 'pass'],
        ['rust', 'pass'],
        ['wasm-target', 'pass'],
        ['stellar-cli', 'pass'],
      ]);
      expect(out.checks[3].found).toBe('30.1.0');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('exits 1 with actionable nextStep when Node <22, pinned Rust missing, wasm32v1-none missing, or stellar <30', async () => {
    const probe: DoctorProbe = {
      nodeVersion: '20.19.0',
      exec: (cmd) => {
        if (cmd === 'rustc') return { ok: false, stdout: '', stderr: "error: toolchain '1.97.1' is not installed" };
        if (cmd === 'rustup') return { ok: true, stdout: 'x86_64-unknown-linux-gnu\n', stderr: '' };
        if (cmd === 'stellar') return { ok: true, stdout: 'stellar 27.1.0 (8e402ea)\n', stderr: '' };
        return { ok: false, stdout: '', stderr: '' };
      },
    };

    const cap = makeIo();
    const code = await runDoctor(['--json'], cap.io, true, probe);
    expect(code).toBe(EXIT_VERIFICATION_FAILED);
    expect(cap.getStderr()).toBe('');
    const out = JSON.parse(cap.getStdout());
    expect(out.ok).toBe(false);
    expect(out.exitCode).toBe(EXIT_VERIFICATION_FAILED);
    for (const check of out.checks) {
      expect(check.status, check.id).toBe('fail');
      expect(typeof check.nextStep, check.id).toBe('string');
      expect(check.nextStep.length, check.id).toBeGreaterThan(5);
    }
  });

  it(
    'runs live via coreflow doctor --json against packages/attest/rust-toolchain.toml',
    async () => {
      const tcPath = path.resolve(import.meta.dirname, '../../attest/rust-toolchain.toml');
      const res = await invokeCli(['doctor', '--toolchain-file', tcPath, '--json']);
      expect(res.stderr).toBe('');
      const out = JSON.parse(res.stdout);
      expect(out.pinnedRust).toBe('1.97.1');
      expect(out.checks).toHaveLength(4);
      expect(out.checks.find((c: { id: string }) => c.id === 'node')?.status).toBe('pass');

      const probeEnv = { ...process.env, RUSTUP_AUTO_INSTALL: '0' };
      const hasStellar = spawnSync('stellar', ['--version'], { encoding: 'utf8', env: probeEnv }).status === 0;
      const hasPinnedRust = spawnSync('rustc', ['+1.97.1', '--version'], { encoding: 'utf8', env: probeEnv }).status === 0;
      if (hasStellar && hasPinnedRust) {
        expect(res.exitCode).toBe(EXIT_OK);
        expect(out.ok).toBe(true);
        expect(out.checks.every((c: { status: string }) => c.status === 'pass')).toBe(true);
      } else {
        // On Node-only CI runners (e.g. `cli` job; `scaffold-e2e` validates live exit 0 with full Rust + Stellar CLI).
        expect([EXIT_OK, EXIT_VERIFICATION_FAILED]).toContain(res.exitCode);
      }
    },
    15_000,
  );
});
