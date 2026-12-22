import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { EXIT_OK, EXIT_USAGE_OR_INPUT } from '../src/exitCodes.js';
import { invokeCli } from './helpers.js';

const CLI_DIR = path.resolve(import.meta.dirname, '..');
const CLI_VERSION: string = JSON.parse(fs.readFileSync(path.join(CLI_DIR, 'package.json'), 'utf8')).version;

describe('coreflow create scaffold', () => {
  for (const replayMode of ['sequence', 'unique-id'] as const) {
    it(`generates a complete claim-gated workspace for --replay ${replayMode} with clean dynamic registry versions`, async () => {
      const base = fs.mkdtempSync(path.join(os.tmpdir(), `coreflow-create-${replayMode}-`));
      const target = path.join(base, 'demo-app');
      try {
        const res = await invokeCli(['create', target, '--replay', replayMode, '--json']);
        expect(res.exitCode).toBe(EXIT_OK);
        expect(res.stderr).toBe('');
        const out = JSON.parse(res.stdout);
        expect(out.ok).toBe(true);
        expect(out.replayMode).toBe(replayMode);

        // Required scaffold files exist (including dotfile .gitignore and .github/workflows/release-wasm.yml)
        const expectedFiles = [
          '.gitignore',
          '.github/workflows/release-wasm.yml',
          'Cargo.toml',
          'rust-toolchain.toml',
          'contracts/demo_app/Cargo.toml',
          'contracts/demo_app/src/lib.rs',
          'contracts/demo_app/tests/contract.rs',
          'package.json',
          'tsconfig.json',
          'src/sign-claim.ts',
          'src/testnet-run.ts',
          'test/claim.test.ts',
          'scripts/mutation-check.sh',
          'README.md',
        ];
        for (const rel of expectedFiles) {
          expect(fs.existsSync(path.join(target, rel)), `missing ${rel}`).toBe(true);
        }

        // Dynamic registry versions synced to @coreflow/cli version (zero file:/path leaks by default)
        const pkgJson = JSON.parse(fs.readFileSync(path.join(target, 'package.json'), 'utf8'));
        expect(pkgJson.dependencies['@coreflow/sdk']).toBe(`^${CLI_VERSION}`);
        expect(JSON.stringify(pkgJson.dependencies)).not.toContain('file:');

        const crateToml = fs.readFileSync(path.join(target, 'contracts/demo_app/Cargo.toml'), 'utf8');
        expect(crateToml).toContain('soroban-sdk = "=29.0.1"');
        expect(crateToml).toContain(`coreflow-attest = "=${CLI_VERSION}"`);
        expect(crateToml).not.toContain('path =');

        // Contract invariants: __constructor(admin), admin-gated registry + set_subject, act(claim, signature)
        const libRs = fs.readFileSync(path.join(target, 'contracts/demo_app/src/lib.rs'), 'utf8');
        expect(libRs).toContain('pub fn __constructor(env: Env, admin: Address)');
        expect(libRs).toContain('pub fn add_issuer(');
        expect(libRs).toContain('pub fn remove_issuer(');
        expect(libRs).toContain('pub fn rotate_issuer(');
        expect(libRs).toContain('pub fn set_subject(');
        expect(libRs).toContain('pub fn act(env: Env, claim: Claim, signature: BytesN<64>)');
        expect(libRs).toContain(replayMode === 'sequence' ? 'ReplayMode::Sequence' : 'ReplayMode::UniqueId');

        // Exact-auth Rust tests: ZERO mock_all_auths, negative non-admin tests cover all 4 admin methods
        const testRs = fs.readFileSync(path.join(target, 'contracts/demo_app/tests/contract.rs'), 'utf8');
        expect(testRs).not.toContain('mock_all_auths');
        expect(testRs).toContain('non_admin_cannot_manage_issuers_or_subject');

        // SEP-55 workflow checks
        const wasmWf = fs.readFileSync(path.join(target, '.github/workflows/release-wasm.yml'), 'utf8');
        expect(wasmWf).toContain('source_repo=github:${{ github.repository }}');
        expect(wasmWf).toContain('actions/attest-build-provenance@4d101475d8b20a2381f78447822ac1eab6504dd8');
        expect(wasmWf).toContain('workflow_dispatch');
        expect(wasmWf).toContain('SHA256SUMS.txt');

        // Mainnet refusal in testnet-run.ts and secret hygiene in sign-claim.ts
        const testnetTs = fs.readFileSync(path.join(target, 'src/testnet-run.ts'), 'utf8');
        expect(testnetTs).toContain('Public Global Stellar Network ; September 2015');
        expect(testnetTs).toContain('https://soroban-testnet.stellar.org');

        const signTs = fs.readFileSync(path.join(target, 'src/sign-claim.ts'), 'utf8');
        expect(signTs).toContain('--key-env');
        expect(signTs).toContain('--key-file');
      } finally {
        fs.rmSync(base, { recursive: true, force: true });
      }
    });
  }

  it('rejects missing directory, invalid --replay mode, and non-empty target without --force with exit 2 and valid --json', async () => {
    const noDir = await invokeCli(['create', '--replay', 'sequence', '--json']);
    expect(noDir.exitCode).toBe(EXIT_USAGE_OR_INPUT);
    expect(noDir.stderr).toBe('');
    expect(JSON.parse(noDir.stdout)).toMatchObject({ ok: false, exitCode: EXIT_USAGE_OR_INPUT });

    const badReplay = await invokeCli(['create', '/tmp/unused-dir', '--replay', 'bogus', '--json']);
    expect(badReplay.exitCode).toBe(EXIT_USAGE_OR_INPUT);
    expect(JSON.parse(badReplay.stdout)).toMatchObject({ ok: false, exitCode: EXIT_USAGE_OR_INPUT });

    const existing = fs.mkdtempSync(path.join(os.tmpdir(), 'coreflow-nonempty-'));
    fs.writeFileSync(path.join(existing, 'keep.txt'), 'hello');
    try {
      const refused = await invokeCli(['create', existing, '--replay', 'sequence', '--json']);
      expect(refused.exitCode).toBe(EXIT_USAGE_OR_INPUT);
      expect(JSON.parse(refused.stdout)).toMatchObject({ ok: false, exitCode: EXIT_USAGE_OR_INPUT });
    } finally {
      fs.rmSync(existing, { recursive: true, force: true });
    }
  });

  it(
    'preserves all template files (including _gitignore and _github/workflows/release-wasm.yml) inside npm pack --dry-run',
    () => {
      const out = execFileSync('npm', ['pack', '--dry-run', '--json'], {
        cwd: CLI_DIR,
        encoding: 'utf8',
      });
      const parsed = JSON.parse(out) as [{ files: { path: string }[] }];
      const filePaths = parsed[0].files.map((f) => f.path);
      expect(filePaths).toContain('templates/_gitignore');
      expect(filePaths).toContain('templates/_github/workflows/release-wasm.yml');
      expect(filePaths).toContain('templates/contracts/src/lib.rs.tmpl');
      expect(filePaths).toContain('templates/contracts/tests/contract.rs.tmpl');
      expect(filePaths).toContain('templates/scripts/mutation-check.sh.tmpl');
    },
    20_000,
  );
});
