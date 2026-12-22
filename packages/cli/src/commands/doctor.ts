import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { CliFailure, EXIT_IO_OR_ENV, EXIT_OK, EXIT_VERIFICATION_FAILED, type ExitCode } from '../exitCodes.js';
import { emitJson, type CliIO } from '../io.js';

export const DEFAULT_PINNED_RUST = '1.97.1';
export const REQUIRED_NODE_MAJOR = 22;
export const REQUIRED_WASM_TARGET = 'wasm32v1-none';
export const REQUIRED_STELLAR_CLI_MAJOR = 30;

export interface ExecOutcome {
  ok: boolean;
  stdout: string;
  stderr: string;
}

export interface DoctorProbe {
  nodeVersion: string;
  exec: (cmd: string, args: string[]) => ExecOutcome;
}

export interface DoctorCheck {
  id: 'node' | 'rust' | 'wasm-target' | 'stellar-cli';
  name: string;
  required: string;
  found: string | null;
  status: 'pass' | 'fail';
  nextStep?: string;
}

const DEFAULT_PROBE: DoctorProbe = {
  nodeVersion: process.versions.node,
  exec: (cmd, args) => {
    const r = spawnSync(cmd, args, {
      encoding: 'utf8',
      timeout: 4000,
      env: { ...process.env, RUSTUP_AUTO_INSTALL: '0' },
    });
    if (r.error) {
      return { ok: false, stdout: '', stderr: r.error.message };
    }
    return {
      ok: r.status === 0,
      stdout: r.stdout ?? '',
      stderr: r.stderr ?? '',
    };
  },
};

export function parseRustToolchainChannel(tomlText: string): string | undefined {
  const m = /^\s*channel\s*=\s*"([^"]+)"/m.exec(tomlText);
  return m?.[1]?.trim();
}

function discoverToolchainFile(explicitPath?: string): { filePath?: string; channel: string } {
  if (explicitPath !== undefined) {
    if (!fs.existsSync(explicitPath)) {
      throw new CliFailure(EXIT_IO_OR_ENV, 'FileReadError', `Could not read rust-toolchain file "${explicitPath}".`);
    }
    const content = fs.readFileSync(explicitPath, 'utf8');
    const channel = parseRustToolchainChannel(content) ?? DEFAULT_PINNED_RUST;
    return { filePath: explicitPath, channel };
  }

  for (const candidate of [
    path.resolve(process.cwd(), 'rust-toolchain.toml'),
    path.resolve(process.cwd(), 'packages/attest/rust-toolchain.toml'),
  ]) {
    if (fs.existsSync(candidate)) {
      const channel = parseRustToolchainChannel(fs.readFileSync(candidate, 'utf8'));
      if (channel) return { filePath: candidate, channel };
    }
  }
  return { channel: DEFAULT_PINNED_RUST };
}

function parseSemverTuple(text: string): [number, number, number] | null {
  const m = /(\d+)\.(\d+)\.(\d+)/.exec(text);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

export async function runDoctor(
  argv: string[],
  io: CliIO,
  jsonMode: boolean,
  probe: DoctorProbe = DEFAULT_PROBE,
): Promise<ExitCode> {
  const parsed = parseArgs({
    args: argv,
    options: {
      'toolchain-file': { type: 'string' },
      json: { type: 'boolean', default: false },
    },
    allowPositionals: false,
    strict: true,
  });

  const useJson = jsonMode || Boolean(parsed.values.json);
  const { filePath: toolchainFile, channel: pinnedRust } = discoverToolchainFile(parsed.values['toolchain-file']);

  const checks: DoctorCheck[] = [];

  // 1. Node.js >= 22
  const nodeTuple = parseSemverTuple(probe.nodeVersion);
  const nodeOk = nodeTuple !== null && nodeTuple[0] >= REQUIRED_NODE_MAJOR;
  checks.push({
    id: 'node',
    name: 'Node.js',
    required: `>=${REQUIRED_NODE_MAJOR}.0.0`,
    found: probe.nodeVersion || null,
    status: nodeOk ? 'pass' : 'fail',
    ...(nodeOk ? {} : { nextStep: `Install Node.js ${REQUIRED_NODE_MAJOR}+ (e.g. via nvm install ${REQUIRED_NODE_MAJOR}).` }),
  });

  // 2. Pinned Rust toolchain (explicit +<channel>)
  const rustRes = probe.exec('rustc', [`+${pinnedRust}`, '--version']);
  const rustCombined = `${rustRes.stdout}\n${rustRes.stderr}`;
  const rustMatch = /rustc\s+([0-9]+\.[0-9]+\.[0-9]+[^\s]*)/.exec(rustCombined);
  const rustFound = rustRes.ok && rustMatch ? rustMatch[1]! : null;
  const rustOk = rustFound !== null && (rustFound === pinnedRust || rustFound.startsWith(`${pinnedRust}-`));
  checks.push({
    id: 'rust',
    name: 'Rust toolchain (pinned)',
    required: pinnedRust,
    found: rustFound,
    status: rustOk ? 'pass' : 'fail',
    ...(rustOk
      ? {}
      : { nextStep: `Install the pinned Rust toolchain: rustup toolchain install ${pinnedRust}` }),
  });

  // 3. wasm32v1-none target on the pinned toolchain
  const targetRes = probe.exec('rustup', ['target', 'list', '--installed', '--toolchain', pinnedRust]);
  const installedTargets = targetRes.ok
    ? targetRes.stdout
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
    : [];
  const wasmOk = installedTargets.includes(REQUIRED_WASM_TARGET);
  checks.push({
    id: 'wasm-target',
    name: `Rust target (${REQUIRED_WASM_TARGET})`,
    required: `${REQUIRED_WASM_TARGET} on ${pinnedRust}`,
    found: wasmOk ? REQUIRED_WASM_TARGET : installedTargets.length > 0 ? installedTargets.join(', ') : null,
    status: wasmOk ? 'pass' : 'fail',
    ...(wasmOk
      ? {}
      : { nextStep: `Add the Soroban Wasm target: rustup target add ${REQUIRED_WASM_TARGET} --toolchain ${pinnedRust}` }),
  });

  // 4. Stellar CLI >= 30.0.0
  const stellarRes = probe.exec('stellar', ['--version']);
  const stellarCombined = `${stellarRes.stdout}\n${stellarRes.stderr}`;
  const stellarMatch = /^stellar\s+(\d+\.\d+\.\d+(?:-[^\s]+)?)/m.exec(stellarCombined);
  const stellarFound = stellarRes.ok && stellarMatch ? stellarMatch[1]! : null;
  const stellarTuple = stellarFound ? parseSemverTuple(stellarFound) : null;
  const stellarOk = stellarTuple !== null && stellarTuple[0] >= REQUIRED_STELLAR_CLI_MAJOR;
  checks.push({
    id: 'stellar-cli',
    name: 'Stellar CLI',
    required: `>=${REQUIRED_STELLAR_CLI_MAJOR}.0.0`,
    found: stellarFound,
    status: stellarOk ? 'pass' : 'fail',
    ...(stellarOk
      ? {}
      : {
          nextStep:
            'Install or upgrade Stellar CLI 30.0+: curl -fsSL https://raw.githubusercontent.com/stellar/stellar-cli/main/install.sh | sh -s -- --user',
        }),
  });

  const ok = checks.every((c) => c.status === 'pass');
  const exitCode: ExitCode = ok ? EXIT_OK : EXIT_VERIFICATION_FAILED;

  if (useJson) {
    emitJson(io, {
      ok,
      exitCode,
      ...(toolchainFile ? { toolchainFile } : {}),
      pinnedRust,
      checks,
    });
    return exitCode;
  }

  const lines: string[] = [
    ok ? 'PASS: CoreFlow Kit toolchain is ready.' : 'FAIL: One or more toolchain requirements are not met.',
    ...checks.flatMap((c) => [
      `  [${c.status.toUpperCase()}] ${c.name}: found=${c.found ?? 'missing'} (required ${c.required})`,
      ...(c.nextStep ? [`         Next step: ${c.nextStep}`] : []),
    ]),
  ];
  io.stdout(lines.join('\n') + '\n');
  return exitCode;
}
