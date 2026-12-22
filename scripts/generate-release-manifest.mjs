#!/usr/bin/env node
/**
 * Generates release distribution artifacts for SOW Deliverable 1:
 *   - `SHA256SUMS.txt`         (sorted SHA-256 checksums for all `.tgz` and `.crate` archives)
 *   - `release-metadata.json`  (structured version, commit, provenance URL, and artifact metadata)
 *   - `RELEASE_NOTES.md`       (GitHub Release body with registry links, provenance commands,
 *                               checksums, and extracted changelog entries)
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Extract the section for `version` (e.g. `## [0.1.1] - 2026-12-23`) from a
 * Keep a Changelog file, falling back to `## [Unreleased]` if the version
 * section is not present yet.
 */
export function extractChangelogSection(markdown, version) {
  const extractByHeading = (heading) => {
    const startRe = new RegExp(`^##\\s+\\[${escapeRegex(heading)}\\][^\\n]*\\r?\\n`, 'm');
    const match = startRe.exec(markdown);
    if (!match) return null;
    const rest = markdown.slice(match.index + match[0].length);
    const nextHeading = rest.search(/^##\s+\[/m);
    const body = (nextHeading === -1 ? rest : rest.slice(0, nextHeading)).trim();
    return body.length > 0 ? body : null;
  };

  return extractByHeading(version) ?? extractByHeading('Unreleased') ?? '_No changelog entries recorded for this version._';
}

function sha256File(filePath) {
  const data = fs.readFileSync(filePath);
  return {
    sha256: crypto.createHash('sha256').update(data).digest('hex'),
    bytes: data.length,
  };
}

function listArchiveFiles(artifactsDir) {
  if (!fs.existsSync(artifactsDir)) {
    throw new Error(`Artifacts directory does not exist: ${artifactsDir}`);
  }
  const results = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && (entry.name.endsWith('.tgz') || entry.name.endsWith('.crate'))) {
        results.push(full);
      }
    }
  };
  walk(artifactsDir);
  results.sort((a, b) => path.basename(a).localeCompare(path.basename(b)));
  return results;
}

export function generateReleaseManifest({
  root = process.cwd(),
  artifactsDir,
  outDir,
  tag,
  commitSha = process.env.GITHUB_SHA ?? 'unknown',
  runUrl = '',
}) {
  if (!tag || !tag.startsWith('v')) {
    throw new Error(`Tag must start with "v", received: "${tag}"`);
  }
  const version = tag.slice(1);
  const files = listArchiveFiles(artifactsDir);
  if (files.length === 0) {
    throw new Error(`No .tgz or .crate files found under ${artifactsDir}`);
  }

  fs.mkdirSync(outDir, { recursive: true });

  const artifacts = files.map((filePath) => {
    const filename = path.basename(filePath);
    const { sha256, bytes } = sha256File(filePath);
    const kind = filename.endsWith('.crate') ? 'crates' : 'npm';
    return { filename, kind, bytes, sha256 };
  });

  const sha256SumsText = artifacts.map((a) => `${a.sha256}  ${a.filename}`).join('\n') + '\n';
  fs.writeFileSync(path.join(outDir, 'SHA256SUMS.txt'), sha256SumsText);

  const packageDefs = [
    { name: '@coreflow/sdk', changelog: 'packages/sdk/CHANGELOG.md', registryUrl: `https://www.npmjs.com/package/@coreflow/sdk/v/${version}` },
    { name: '@coreflow/test-vectors', changelog: 'packages/test-vectors/CHANGELOG.md', registryUrl: `https://www.npmjs.com/package/@coreflow/test-vectors/v/${version}` },
    { name: 'coreflow-attest', changelog: 'packages/attest/CHANGELOG.md', registryUrl: `https://crates.io/crates/coreflow-attest/${version}` },
  ];
  if (fs.existsSync(path.join(root, 'packages/cli/CHANGELOG.md'))) {
    packageDefs.splice(2, 0, {
      name: '@coreflow/cli',
      changelog: 'packages/cli/CHANGELOG.md',
      registryUrl: `https://www.npmjs.com/package/@coreflow/cli/v/${version}`,
    });
  }

  const changelogs = packageDefs
    .filter((p) => fs.existsSync(path.join(root, p.changelog)))
    .map((p) => ({
      name: p.name,
      registryUrl: p.registryUrl,
      notes: extractChangelogSection(fs.readFileSync(path.join(root, p.changelog), 'utf8'), version),
    }));

  const metadata = {
    tag,
    version,
    status: 'unaudited-testnet-only',
    license: 'Apache-2.0',
    commitSha,
    runUrl,
    generatedAt: new Date().toISOString(),
    packages: changelogs.map(({ name, registryUrl }) => ({ name, version, registryUrl })),
    artifacts,
  };
  fs.writeFileSync(path.join(outDir, 'release-metadata.json'), JSON.stringify(metadata, null, 2) + '\n');

  const lines = [
    `# CoreFlow Kit \`${tag}\``,
    '',
    '> **Status:** Unaudited, Stellar Testnet only. Do not use to protect real value.',
    '',
    `- **Version:** \`${version}\``,
    `- **Commit:** \`${commitSha}\``,
    ...(runUrl ? [`- **CI Provenance Workflow Run:** ${runUrl}`] : []),
    '',
    '## Published Packages',
    '',
    ...changelogs.map((c) => `- [\`${c.name}@${version}\`](${c.registryUrl})`),
    '',
    '## Verify Provenance',
    '',
    '```bash',
    `npm install @coreflow/sdk@${version} @coreflow/test-vectors@${version}`,
    'npm audit signatures',
    `cargo search coreflow-attest`,
    '```',
    '',
    '## Artifact SHA-256 Checksums',
    '',
    '```text',
    ...artifacts.map((a) => `${a.sha256}  ${a.filename}`),
    '```',
    '',
    '## Changelog',
    '',
    ...changelogs.flatMap((c) => [`### \`${c.name}\``, '', c.notes, '']),
  ];
  fs.writeFileSync(path.join(outDir, 'RELEASE_NOTES.md'), lines.join('\n'));

  return metadata;
}

function parseCliArgs(argv) {
  const opts = {
    root: process.cwd(),
    artifactsDir: '',
    outDir: '',
    tag: process.env.GITHUB_REF_NAME ?? '',
    commitSha: process.env.GITHUB_SHA ?? 'unknown',
    runUrl: '',
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--root' && argv[i + 1]) opts.root = path.resolve(argv[++i]);
    else if (arg === '--artifacts-dir' && argv[i + 1]) opts.artifactsDir = path.resolve(argv[++i]);
    else if (arg === '--out-dir' && argv[i + 1]) opts.outDir = path.resolve(argv[++i]);
    else if (arg === '--tag' && argv[i + 1]) opts.tag = argv[++i];
    else if (arg === '--commit' && argv[i + 1]) opts.commitSha = argv[++i];
    else if (arg === '--run-url' && argv[i + 1]) opts.runUrl = argv[++i];
    else throw new Error(`Unknown or incomplete argument: ${arg}`);
  }
  return opts;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const opts = parseCliArgs(process.argv.slice(2));
    const meta = generateReleaseManifest(opts);
    console.log(`Generated release manifest for ${meta.tag} (${meta.artifacts.length} artifacts).`);
  } catch (err) {
    console.error(`ERROR: ${err.message}`);
    process.exit(1);
  }
}
