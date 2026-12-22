#!/usr/bin/env node
/**
 * Validates that a release tag (`v<semver>`) matches every publishable CoreFlow Kit
 * package manifest and that npm/crates.io trusted-publishing invariants hold.
 *
 * Checks:
 *   - `@coreflow/test-vectors` (`packages/test-vectors/package.json`)
 *   - `@coreflow/sdk`          (`packages/sdk/package.json`)
 *   - `@coreflow/cli`          (`packages/cli/package.json`, when present)
 *   - `coreflow-attest`        (`packages/attest/Cargo.toml` + `Cargo.lock` if present)
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const EXPECTED_NPM_REPO_URL = 'git+https://github.com/r-json/CoreFlow.git';
const EXPECTED_CRATES_REPO_URL = 'https://github.com/r-json/CoreFlow';
const EXPECTED_LICENSE = 'Apache-2.0';
const SEMVER_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

/**
 * Determine the npm dist-tag for a semver string:
 *   - `0.1.1` -> `latest`
 *   - `0.2.0-alpha` / `0.2.0-alpha.0` -> `alpha`
 *   - `1.0.0-rc.1` -> `rc`
 */
export function computeNpmDistTag(version) {
  const match = SEMVER_RE.exec(version);
  if (!match) {
    throw new Error(`Invalid semver version: "${version}"`);
  }
  const prerelease = match[4];
  if (!prerelease) return 'latest';
  const firstId = prerelease.split('.')[0];
  return /^[A-Za-z][0-9A-Za-z-]*$/.test(firstId) ? firstId : 'next';
}

function parseCargoPackageSection(tomlText) {
  const lines = tomlText.split(/\r?\n/);
  let inPackage = false;
  const fields = {};
  let collectingArrayKey = null;
  let arrayBuf = '';

  for (const rawLine of lines) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) continue;

    if (line.startsWith('[')) {
      if (collectingArrayKey) {
        fields[collectingArrayKey] = arrayBuf;
        collectingArrayKey = null;
        arrayBuf = '';
      }
      inPackage = line === '[package]';
      continue;
    }

    if (!inPackage) continue;

    if (collectingArrayKey) {
      arrayBuf += ' ' + line;
      if (line.includes(']')) {
        fields[collectingArrayKey] = arrayBuf;
        collectingArrayKey = null;
        arrayBuf = '';
      }
      continue;
    }

    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    const val = line.slice(eqIdx + 1).trim();

    if (val.startsWith('[') && !val.includes(']')) {
      collectingArrayKey = key;
      arrayBuf = val;
    } else {
      fields[key] = val;
    }
  }

  if (collectingArrayKey) {
    fields[collectingArrayKey] = arrayBuf;
  }

  const unquote = (v) => {
    if (typeof v !== 'string') return undefined;
    const m = /^"(.*)"$/.exec(v.trim());
    return m ? m[1] : undefined;
  };

  const parseStringArray = (v) => {
    if (typeof v !== 'string') return undefined;
    const m = /^\[(.*)\]$/.exec(v.trim());
    if (!m) return undefined;
    const items = [];
    const re = /"([^"]*)"/g;
    let hit;
    while ((hit = re.exec(m[1])) !== null) {
      items.push(hit[1]);
    }
    return items;
  };

  return {
    name: unquote(fields.name),
    version: unquote(fields.version),
    license: unquote(fields.license),
    repository: unquote(fields.repository),
    exclude: parseStringArray(fields.exclude),
  };
}

function parseCargoLockPackageVersion(lockText, crateName) {
  const blocks = lockText.split(/\r?\n\[\[package\]\]\r?\n/);
  for (const block of blocks) {
    const nameMatch = /^name\s*=\s*"([^"]+)"/m.exec(block);
    if (nameMatch?.[1] === crateName) {
      const verMatch = /^version\s*=\s*"([^"]+)"/m.exec(block);
      return verMatch?.[1];
    }
  }
  return undefined;
}

function validateNpmPackage(root, relDir, expectedName, expectedVersion, errors, packages) {
  const manifestPath = path.join(root, relDir, 'package.json');
  if (!fs.existsSync(manifestPath)) {
    errors.push(`Missing manifest: ${relDir}/package.json`);
    return;
  }

  let pkg;
  try {
    pkg = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch (err) {
    errors.push(`${relDir}/package.json: invalid JSON (${err.message})`);
    return;
  }

  if (pkg.name !== expectedName) {
    errors.push(`${relDir}/package.json: expected name "${expectedName}", found "${pkg.name}"`);
  }
  if (pkg.version !== expectedVersion) {
    errors.push(`${expectedName} (${relDir}/package.json): version "${pkg.version}" does not match tag version "${expectedVersion}"`);
  }
  if (pkg.license !== EXPECTED_LICENSE) {
    errors.push(`${expectedName}: license must be "${EXPECTED_LICENSE}", found "${pkg.license}"`);
  }
  if (pkg.publishConfig?.access !== 'public') {
    errors.push(`${expectedName}: publishConfig.access must be "public" for scoped npm publishing`);
  }
  if (pkg.repository?.url !== EXPECTED_NPM_REPO_URL) {
    errors.push(`${expectedName}: repository.url must match GitHub casing "${EXPECTED_NPM_REPO_URL}", found "${pkg.repository?.url}"`);
  }
  if (pkg.repository?.directory !== relDir) {
    errors.push(`${expectedName}: repository.directory must be "${relDir}", found "${pkg.repository?.directory}"`);
  }

  for (const [dep, spec] of Object.entries(pkg.dependencies ?? {})) {
    if (typeof spec === 'string' && /^(file:|link:|workspace:)/.test(spec)) {
      errors.push(`${expectedName}: dependency "${dep}" uses non-publishable specifier "${spec}"`);
    }
  }

  packages.push({
    name: pkg.name ?? expectedName,
    kind: 'npm',
    path: relDir,
    version: pkg.version ?? null,
  });
}

function validateCargoCrate(root, relDir, expectedName, expectedVersion, errors, packages) {
  const manifestPath = path.join(root, relDir, 'Cargo.toml');
  if (!fs.existsSync(manifestPath)) {
    errors.push(`Missing manifest: ${relDir}/Cargo.toml`);
    return;
  }

  const parsed = parseCargoPackageSection(fs.readFileSync(manifestPath, 'utf8'));
  if (parsed.name !== expectedName) {
    errors.push(`${relDir}/Cargo.toml: expected name "${expectedName}", found "${parsed.name}"`);
  }
  if (parsed.version !== expectedVersion) {
    errors.push(`${expectedName} (${relDir}/Cargo.toml): version "${parsed.version}" does not match tag version "${expectedVersion}"`);
  }
  if (parsed.license !== EXPECTED_LICENSE) {
    errors.push(`${expectedName}: license must be "${EXPECTED_LICENSE}", found "${parsed.license}"`);
  }
  if (parsed.repository !== EXPECTED_CRATES_REPO_URL) {
    errors.push(`${expectedName}: repository must be "${EXPECTED_CRATES_REPO_URL}", found "${parsed.repository}"`);
  }

  const excludes = parsed.exclude ?? [];
  const excludesTests = excludes.includes('tests/') || excludes.includes('tests/vectors.rs');
  const excludesScripts = excludes.includes('scripts/');
  if (!excludesTests || !excludesScripts) {
    errors.push(`${expectedName}: Cargo.toml package.exclude must exclude both "tests/" (or "tests/vectors.rs") and "scripts/"`);
  }

  const lockPath = path.join(root, relDir, 'Cargo.lock');
  if (fs.existsSync(lockPath)) {
    const lockVersion = parseCargoLockPackageVersion(fs.readFileSync(lockPath, 'utf8'), expectedName);
    if (lockVersion && lockVersion !== expectedVersion) {
      errors.push(`${expectedName} (${relDir}/Cargo.lock): lockfile version "${lockVersion}" does not match "${expectedVersion}" — run cargo check in ${relDir} to sync Cargo.lock`);
    }
  }

  packages.push({
    name: parsed.name ?? expectedName,
    kind: 'crates',
    path: relDir,
    version: parsed.version ?? null,
  });
}

export function verifyReleaseVersions({ root = process.cwd(), tag }) {
  const errors = [];
  const packages = [];

  if (!tag || typeof tag !== 'string') {
    return {
      ok: false,
      tag: tag ?? null,
      version: null,
      npmDistTag: null,
      isPrerelease: false,
      hasCli: false,
      packages,
      errors: ['Release tag is required (pass --tag v<semver> or set GITHUB_REF_NAME).'],
    };
  }

  if (!tag.startsWith('v')) {
    errors.push(`Release tag "${tag}" must start with "v" (e.g. v0.1.1 or v0.2.0-alpha).`);
  }

  const expectedVersion = tag.startsWith('v') ? tag.slice(1) : tag;
  const semverMatch = SEMVER_RE.exec(expectedVersion);
  if (!semverMatch) {
    errors.push(`Release tag "${tag}" does not contain a valid semver version ("${expectedVersion}").`);
    return {
      ok: false,
      tag,
      version: expectedVersion,
      npmDistTag: null,
      isPrerelease: false,
      hasCli: false,
      packages,
      errors,
    };
  }

  const npmDistTag = computeNpmDistTag(expectedVersion);
  const isPrerelease = Boolean(semverMatch[4]);

  validateNpmPackage(root, 'packages/test-vectors', '@coreflow/test-vectors', expectedVersion, errors, packages);
  validateNpmPackage(root, 'packages/sdk', '@coreflow/sdk', expectedVersion, errors, packages);

  const hasCli = fs.existsSync(path.join(root, 'packages/cli/package.json'));
  if (hasCli) {
    validateNpmPackage(root, 'packages/cli', '@coreflow/cli', expectedVersion, errors, packages);
  }

  validateCargoCrate(root, 'packages/attest', 'coreflow-attest', expectedVersion, errors, packages);

  return {
    ok: errors.length === 0,
    tag,
    version: expectedVersion,
    npmDistTag,
    isPrerelease,
    hasCli,
    packages,
    errors,
  };
}

function parseCliArgs(argv) {
  const opts = {
    root: process.cwd(),
    tag: process.env.GITHUB_REF_NAME,
    json: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--json') {
      opts.json = true;
    } else if (arg === '--tag' && argv[i + 1]) {
      opts.tag = argv[++i];
    } else if (arg === '--root' && argv[i + 1]) {
      opts.root = path.resolve(argv[++i]);
    } else {
      throw new Error(`Unknown or incomplete argument: ${arg}`);
    }
  }
  return opts;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const opts = parseCliArgs(process.argv.slice(2));
    const result = verifyReleaseVersions(opts);
    if (opts.json) {
      process.stdout.write(JSON.stringify(result, null, 2) + '\n');
    } else if (result.ok) {
      console.log(`OK: ${result.tag} (${result.packages.map((p) => `${p.name}@${p.version}`).join(', ')}; npm dist-tag=${result.npmDistTag})`);
    } else {
      for (const err of result.errors) {
        console.error(`ERROR: ${err}`);
      }
    }
    process.exit(result.ok ? 0 : 1);
  } catch (err) {
    console.error(`ERROR: ${err.message}`);
    process.exit(2);
  }
}
