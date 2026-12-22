import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { generateReleaseManifest, extractChangelogSection } from '../generate-release-manifest.mjs';

const SCRIPT_PATH = path.resolve(import.meta.dirname, '..', 'generate-release-manifest.mjs');

describe('extractChangelogSection', () => {
  it('extracts the exact version section from Keep a Changelog markdown', () => {
    const md = `# Changelog

## [Unreleased]

- Pending item.

## [0.1.1] - 2026-12-23

### Added
- OIDC trusted publishing release pipeline.

## [0.1.0-alpha] - 2026-10-18

### Added
- Initial release.
`;
    const section = extractChangelogSection(md, '0.1.1');
    assert.ok(section.includes('OIDC trusted publishing release pipeline.'));
    assert.ok(!section.includes('Initial release.'));
    assert.ok(!section.includes('Pending item.'));
  });

  it('falls back to Unreleased section when version heading is not yet dated', () => {
    const md = `# Changelog

## [Unreleased]

- Draft notes for upcoming tag.

## [0.1.0-alpha] - 2026-10-18
- Old release.
`;
    const section = extractChangelogSection(md, '0.1.1');
    assert.ok(section.includes('Draft notes for upcoming tag.'));
  });
});

describe('generateReleaseManifest', () => {
  it('generates SHA256SUMS.txt, metadata JSON, and Markdown notes with provenance links', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'coreflow-manifest-test-'));
    const artifactsDir = path.join(dir, 'artifacts');
    const outDir = path.join(dir, 'out');
    fs.mkdirSync(artifactsDir, { recursive: true });
    fs.mkdirSync(path.join(dir, 'packages/sdk'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'packages/test-vectors'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'packages/attest'), { recursive: true });

    const tgzBytes = Buffer.from('fake-sdk-tarball-content');
    const crateBytes = Buffer.from('fake-attest-crate-content');
    fs.writeFileSync(path.join(artifactsDir, 'coreflow-sdk-0.1.1.tgz'), tgzBytes);
    fs.writeFileSync(path.join(artifactsDir, 'coreflow-attest-0.1.1.crate'), crateBytes);

    fs.writeFileSync(
      path.join(dir, 'packages/sdk/CHANGELOG.md'),
      '# Changelog\n\n## [0.1.1] - 2026-12-23\n\n- Published via OIDC.\n',
    );
    fs.writeFileSync(
      path.join(dir, 'packages/test-vectors/CHANGELOG.md'),
      '# Changelog\n\n## [0.1.1] - 2026-12-23\n\n- Vector package published.\n',
    );
    fs.writeFileSync(
      path.join(dir, 'packages/attest/CHANGELOG.md'),
      '# Changelog\n\n## [0.1.1] - 2026-12-23\n\n- Crate published via crates-io-auth-action.\n',
    );

    try {
      const result = generateReleaseManifest({
        root: dir,
        artifactsDir,
        outDir,
        tag: 'v0.1.1',
        commitSha: 'abcdef1234567890',
        runUrl: 'https://github.com/r-json/CoreFlow/actions/runs/42',
      });

      const expectedSdkHash = crypto.createHash('sha256').update(tgzBytes).digest('hex');
      const expectedCrateHash = crypto.createHash('sha256').update(crateBytes).digest('hex');

      assert.equal(result.artifacts.length, 2);
      const sums = fs.readFileSync(path.join(outDir, 'SHA256SUMS.txt'), 'utf8');
      assert.ok(sums.includes(`${expectedCrateHash}  coreflow-attest-0.1.1.crate`));
      assert.ok(sums.includes(`${expectedSdkHash}  coreflow-sdk-0.1.1.tgz`));

      const meta = JSON.parse(fs.readFileSync(path.join(outDir, 'release-metadata.json'), 'utf8'));
      assert.equal(meta.tag, 'v0.1.1');
      assert.equal(meta.version, '0.1.1');
      assert.equal(meta.commitSha, 'abcdef1234567890');
      assert.equal(meta.runUrl, 'https://github.com/r-json/CoreFlow/actions/runs/42');
      assert.equal(meta.artifacts.length, 2);

      const notes = fs.readFileSync(path.join(outDir, 'RELEASE_NOTES.md'), 'utf8');
      assert.ok(notes.includes('v0.1.1'));
      assert.ok(notes.includes('https://github.com/r-json/CoreFlow/actions/runs/42'));
      assert.ok(notes.includes('npm audit signatures'));
      assert.ok(notes.includes('Published via OIDC.'));
      assert.ok(notes.includes(expectedSdkHash));

      // Verify CLI entrypoint works too
      execFileSync(process.execPath, [
        SCRIPT_PATH,
        '--root',
        dir,
        '--artifacts-dir',
        artifactsDir,
        '--out-dir',
        outDir,
        '--tag',
        'v0.1.1',
        '--commit',
        'abcdef1234567890',
        '--run-url',
        'https://github.com/r-json/CoreFlow/actions/runs/42',
      ]);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
