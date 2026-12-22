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

function parseSemver(raw) {
  const m = SEMVER_RE.exec(raw.trim());
  if (!m) return null;
  return {
    major: Number(m[1]),
    minor: Number(m[2]),
    patch: Number(m[3]),
    prerelease: m[4] ? m[4].split('.') : [],
  };
}

function compareIdentifiers(a, b) {
  const aNum = /^\d+$/.test(a);
  const bNum = /^\d+$/.test(b);
  if (aNum && bNum) return Number(a) - Number(b);
  if (aNum) return -1;
  if (bNum) return 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

function compareSemver(a, b) {
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  if (a.patch !== b.patch) return a.patch - b.patch;
  const ap = a.prerelease;
  const bp = b.prerelease;
  if (ap.length === 0 && bp.length === 0) return 0;
  if (ap.length === 0) return 1;
  if (bp.length === 0) return -1;
  const len = Math.max(ap.length, bp.length);
  for (let i = 0; i < len; i++) {
    if (ap[i] === undefined) return -1;
    if (bp[i] === undefined) return 1;
    const cmp = compareIdentifiers(ap[i], bp[i]);
    if (cmp !== 0) return cmp;
  }
  return 0;
}

/**
 * Evaluate whether `version` satisfies a single npm semver range (`X.Y.Z`,
 * `=X.Y.Z`, `^X.Y.Z`, or `~X.Y.Z`), enforcing npm 0.x caret ceilings and
 * prerelease opt-in rules.
 */
export function semverSatisfies(version, range) {
  const v = parseSemver(version);
  if (!v || typeof range !== 'string') return false;
  const trimmed = range.trim();
  const opMatch = /^(\^|~|=)?(.+)$/.exec(trimmed);
  if (!opMatch) return false;
  const op = opMatch[1] ?? '=';
  const target = parseSemver(opMatch[2]);
  if (!target) return false;

  // npm prerelease rule: a prerelease version only matches a comparator on the
  // same [major, minor, patch] tuple that itself declares a prerelease tag.
  if (v.prerelease.length > 0) {
    if (
      target.prerelease.length === 0 ||
      v.major !== target.major ||
      v.minor !== target.minor ||
      v.patch !== target.patch
    ) {
      return false;
    }
  }

  if (op === '=') {
    return compareSemver(v, target) === 0;
  }

  if (compareSemver(v, target) < 0) return false;

  let upper;
  if (op === '~') {
    upper = { major: target.major, minor: target.minor + 1, patch: 0, prerelease: [] };
  } else {
    // Caret (^)
    if (target.major > 0) {
      upper = { major: target.major + 1, minor: 0, patch: 0, prerelease: [] };
    } else if (target.minor > 0) {
      upper = { major: 0, minor: target.minor + 1, patch: 0, prerelease: [] };
    } else {
      upper = { major: 0, minor: 0, patch: target.patch + 1, prerelease: [] };
    }
  }
  return compareSemver(v, upper) < 0;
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

  if (expectedName === '@coreflow/cli') {
    const sdkSpec = pkg.dependencies?.['@coreflow/sdk'];
    if (typeof sdkSpec !== 'string') {
      errors.push(`${expectedName}: missing required dependency "@coreflow/sdk"`);
    } else if (!/^(file:|link:|workspace:)/.test(sdkSpec) && !semverSatisfies(expectedVersion, sdkSpec)) {
      errors.push(
        `${expectedName}: dependency "@coreflow/sdk": "${sdkSpec}" does not satisfy target release version "${expectedVersion}"`,
      );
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
