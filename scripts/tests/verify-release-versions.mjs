import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { verifyReleaseVersions, computeNpmDistTag, semverSatisfies } from '../verify-release-versions.mjs';

const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..');
const SCRIPT_PATH = path.resolve(import.meta.dirname, '..', 'verify-release-versions.mjs');

function makeFixtureRepo(overrides = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'coreflow-release-test-'));
  const version = overrides.version ?? '0.1.1';

  const writeJson = (rel, obj) => {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, JSON.stringify(obj, null, 2) + '\n');
  };

  writeJson('packages/test-vectors/package.json', {
    name: '@coreflow/test-vectors',
    version: overrides.vectorsVersion ?? version,
    license: 'Apache-2.0',
    repository: {
      type: 'git',
      url: overrides.vectorsRepoUrl ?? 'git+https://github.com/r-json/CoreFlow.git',
      directory: 'packages/test-vectors',
    },
    publishConfig: overrides.vectorsPublishConfig ?? { access: 'public' },
    dependencies: { '@noble/ed25519': '^3.2.0' },
  });

  writeJson('packages/sdk/package.json', {
    name: '@coreflow/sdk',
    version: overrides.sdkVersion ?? version,
    license: 'Apache-2.0',
    repository: {
      type: 'git',
      url: overrides.sdkRepoUrl ?? 'git+https://github.com/r-json/CoreFlow.git',
      directory: 'packages/sdk',
    },
    publishConfig: overrides.sdkPublishConfig ?? { access: 'public' },
    dependencies: { '@stellar/stellar-base': '^15.0.0' },
  });

  if (overrides.includeCli) {
    writeJson('packages/cli/package.json', {
      name: '@coreflow/cli',
      version: overrides.cliVersion ?? version,
      license: 'Apache-2.0',
      repository: {
        type: 'git',
        url: 'git+https://github.com/r-json/CoreFlow.git',
        directory: 'packages/cli',
      },
      publishConfig: { access: 'public' },
      dependencies: overrides.cliDependencies ?? { '@coreflow/sdk': `^${version}` },
    });
  }

  const cargoDir = path.join(dir, 'packages/attest');
  fs.mkdirSync(cargoDir, { recursive: true });
  const excludeLine =
    overrides.attestExclude === false
      ? ''
      : `exclude = ${overrides.attestExclude ?? '["scripts/", "test_snapshots/", "tests/"]'}\n`;
  fs.writeFileSync(
    path.join(cargoDir, 'Cargo.toml'),
    `[package]
name = "coreflow-attest"
version = "${overrides.attestVersion ?? version}"
edition = "2021"
license = "Apache-2.0"
repository = "${overrides.attestRepoUrl ?? 'https://github.com/r-json/CoreFlow'}"
${excludeLine}
[dependencies]
soroban-sdk = "=29.0.1"
`,
  );

  return dir;
}

describe('computeNpmDistTag', () => {
  it('returns latest for stable versions and alpha for -alpha prereleases', () => {
    assert.equal(computeNpmDistTag('0.1.1'), 'latest');
    assert.equal(computeNpmDistTag('0.1.0'), 'latest');
    assert.equal(computeNpmDistTag('0.2.0-alpha'), 'alpha');
    assert.equal(computeNpmDistTag('0.2.0-alpha.0'), 'alpha');
    assert.equal(computeNpmDistTag('1.0.0-rc.1'), 'rc');
  });
});

describe('semverSatisfies (npm prerelease & 0.x semantics)', () => {
  it('enforces npm 0.x caret bounds and prerelease opt-in rules', () => {
    assert.equal(semverSatisfies('0.2.0-alpha', '^0.2.0-alpha'), true);
    assert.equal(semverSatisfies('0.2.0-alpha', '0.2.0-alpha'), true);
    assert.equal(semverSatisfies('0.2.0-alpha', '=0.2.0-alpha'), true);
    assert.equal(semverSatisfies('0.2.0-alpha', '~0.2.0-alpha'), true);
    assert.equal(semverSatisfies('0.2.0-alpha', '^0.1.0-alpha'), false);
    assert.equal(semverSatisfies('0.2.0-alpha', '^0.2.0'), false);
    assert.equal(semverSatisfies('0.2.0', '^0.2.0-alpha'), true);
    assert.equal(semverSatisfies('0.1.1', '^0.1.0'), true);
    assert.equal(semverSatisfies('0.1.1', '^0.1.1'), true);
    assert.equal(semverSatisfies('0.1.1', '^0.2.0'), false);
    assert.equal(semverSatisfies('1.2.3', '^1.0.0'), true);
    assert.equal(semverSatisfies('2.0.0', '^1.0.0'), false);
  });
});

describe('verifyReleaseVersions', () => {
  it('passes for v0.1.1 across the 3 pure-v0.1 packages (without packages/cli)', () => {
    const dir = makeFixtureRepo({ version: '0.1.1', includeCli: false });
    try {
      const result = verifyReleaseVersions({ root: dir, tag: 'v0.1.1' });
      assert.equal(result.ok, true, JSON.stringify(result.errors));
      assert.equal(result.version, '0.1.1');
      assert.equal(result.npmDistTag, 'latest');
      assert.deepEqual(
        result.packages.map((p) => p.name),
        ['@coreflow/test-vectors', '@coreflow/sdk', 'coreflow-attest'],
      );
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('passes for v0.2.0-alpha when packages/cli is present and uses semver @coreflow/sdk dep', () => {
    const dir = makeFixtureRepo({ version: '0.2.0-alpha', includeCli: true });
    try {
      const result = verifyReleaseVersions({ root: dir, tag: 'v0.2.0-alpha' });
      assert.equal(result.ok, true, JSON.stringify(result.errors));
      assert.equal(result.npmDistTag, 'alpha');
      assert.deepEqual(
        result.packages.map((p) => p.name),
        ['@coreflow/test-vectors', '@coreflow/sdk', '@coreflow/cli', 'coreflow-attest'],
      );
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('fails fast on tag-to-manifest version mismatch', () => {
    const dir = makeFixtureRepo({ version: '0.1.1', sdkVersion: '0.1.0-alpha' });
    try {
      const result = verifyReleaseVersions({ root: dir, tag: 'v0.1.1' });
      assert.equal(result.ok, false);
      assert.ok(result.errors.some((e) => e.includes('@coreflow/sdk') && e.includes('0.1.0-alpha')));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('rejects tags not prefixed with v or invalid semver', () => {
    const dir = makeFixtureRepo({ version: '0.1.1' });
    try {
      const r1 = verifyReleaseVersions({ root: dir, tag: '0.1.1' });
      assert.equal(r1.ok, false);
      assert.ok(r1.errors.some((e) => e.includes('must start with "v"')));

      const r2 = verifyReleaseVersions({ root: dir, tag: 'vnot-a-version' });
      assert.equal(r2.ok, false);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('fails when publishConfig.access is missing or not public', () => {
    const dir = makeFixtureRepo({ version: '0.1.1', sdkPublishConfig: {} });
    try {
      const result = verifyReleaseVersions({ root: dir, tag: 'v0.1.1' });
      assert.equal(result.ok, false);
      assert.ok(result.errors.some((e) => e.includes('publishConfig.access')));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('fails when repository.url GitHub casing does not match r-json/CoreFlow exactly', () => {
    const dir = makeFixtureRepo({
      version: '0.1.1',
      sdkRepoUrl: 'git+https://github.com/r-json/coreflow.git',
    });
    try {
      const result = verifyReleaseVersions({ root: dir, tag: 'v0.1.1' });
      assert.equal(result.ok, false);
      assert.ok(result.errors.some((e) => e.includes('repository.url')));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('fails when packages/cli depends on a non-publishable file: specifier', () => {
    const dir = makeFixtureRepo({
      version: '0.2.0-alpha',
      includeCli: true,
      cliDependencies: { '@coreflow/sdk': 'file:../sdk' },
    });
    try {
      const result = verifyReleaseVersions({ root: dir, tag: 'v0.2.0-alpha' });
      assert.equal(result.ok, false);
      assert.ok(result.errors.some((e) => e.includes('file:')));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('fails when packages/cli @coreflow/sdk semver range does not satisfy the target release version', () => {
    const dir = makeFixtureRepo({
      version: '0.2.0-alpha',
      includeCli: true,
      cliDependencies: { '@coreflow/sdk': '^0.1.0-alpha' },
    });
    try {
      const result = verifyReleaseVersions({ root: dir, tag: 'v0.2.0-alpha' });
      assert.equal(result.ok, false);
      assert.ok(result.errors.some((e) => e.includes('@coreflow/sdk') && e.includes('0.2.0-alpha')));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('fails when packages/attest/Cargo.toml omits tests/ or scripts/ from exclude', () => {
    const dir = makeFixtureRepo({ version: '0.1.1', attestExclude: false });
    try {
      const result = verifyReleaseVersions({ root: dir, tag: 'v0.1.1' });
      assert.equal(result.ok, false);
      assert.ok(result.errors.some((e) => e.includes('exclude')));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('fails when packages/attest/Cargo.lock drifts from Cargo.toml version', () => {
    const dir = makeFixtureRepo({ version: '0.1.1' });
    fs.writeFileSync(
      path.join(dir, 'packages/attest/Cargo.lock'),
      'version = 4\n\n[[package]]\nname = "coreflow-attest"\nversion = "0.1.0-alpha"\n',
    );
    try {
      const result = verifyReleaseVersions({ root: dir, tag: 'v0.1.1' });
      assert.equal(result.ok, false);
      assert.ok(result.errors.some((e) => e.includes('Cargo.lock') && e.includes('0.1.0-alpha')));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('CLI invocation exits 0 with valid JSON on match and exits 1 on mismatch', () => {
    const dir = makeFixtureRepo({ version: '0.1.1' });
    try {
      const out = execFileSync(process.execPath, [SCRIPT_PATH, '--root', dir, '--tag', 'v0.1.1', '--json'], {
        encoding: 'utf8',
      });
      const parsed = JSON.parse(out);
      assert.equal(parsed.ok, true);
      assert.equal(parsed.version, '0.1.1');

      assert.throws(
        () =>
          execFileSync(process.execPath, [SCRIPT_PATH, '--root', dir, '--tag', 'v0.1.9', '--json'], {
            encoding: 'utf8',
            stdio: 'pipe',
          }),
        (err) => err.status === 1 && JSON.parse(err.stdout).ok === false,
      );
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('validates the live CoreFlow repository manifests against their current version', () => {
    const sdkPkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'packages/sdk/package.json'), 'utf8'));
    const result = verifyReleaseVersions({ root: REPO_ROOT, tag: `v${sdkPkg.version}` });
    assert.equal(result.ok, true, JSON.stringify(result.errors));
  });
});
