import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { CliFailure, EXIT_IO_OR_ENV, EXIT_OK, EXIT_USAGE_OR_INPUT, type ExitCode } from '../exitCodes.js';
import { emitJson, type CliIO } from '../io.js';

export type ScaffoldReplayMode = 'sequence' | 'unique-id';

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TEMPLATES_ROOT = path.join(PACKAGE_ROOT, 'templates');

function readCliVersion(): string {
  const pkgPath = path.join(PACKAGE_ROOT, 'package.json');
  const parsed = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { version?: string };
  if (!parsed.version) {
    throw new CliFailure(EXIT_IO_OR_ENV, 'PackageMetadataError', 'Could not read @coreflow/cli version.');
  }
  return parsed.version;
}

function normalizeProjectNames(rawName: string): {
  projectName: string;
  crateName: string;
  contractStruct: string;
} {
  const cleaned = rawName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  if (!cleaned || !/^[a-z]/.test(cleaned)) {
    throw new CliFailure(
      EXIT_USAGE_OR_INPUT,
      'InvalidProjectName',
      `Project name "${rawName}" must start with a letter and contain ASCII letters, digits, hyphens, or underscores.`,
      'Pass a valid name with --name (for example: --name my-claim-app).',
    );
  }

  const projectName = cleaned;
  const crateName = cleaned.replace(/-/g, '_');
  const contractStruct = cleaned
    .split('-')
    .filter(Boolean)
    .map((part) => part[0]!.toUpperCase() + part.slice(1))
    .join('');

  return { projectName, crateName, contractStruct };
}

function escapeTomlString(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function renderTemplate(template: string, vars: Record<string, string>): string {
  const rendered = template.replace(/\{\{([A-Z0-9_]+)\}\}/g, (full, key: string) => {
    if (Object.prototype.hasOwnProperty.call(vars, key)) {
      return vars[key]!;
    }
    return full;
  });

  const leftover = /\{\{[A-Z0-9_]+\}\}/.exec(rendered);
  if (leftover) {
    throw new CliFailure(
      EXIT_IO_OR_ENV,
      'TemplateRenderError',
      `Unresolved template placeholder ${leftover[0]}.`,
    );
  }
  return rendered;
}

function buildModeSnippets(replayMode: ScaffoldReplayMode): {
  replayModeRust: string;
  replayModeCode: string;
  replayErrorCode: string;
  replayErrorName: string;
  replayErrorVariant: string;
  validClaimBuilder: string;
  wrongModeClaimBuilder: string;
} {
  if (replayMode === 'sequence') {
    return {
      replayModeRust: 'ReplayMode::Sequence',
      replayModeCode: '0',
      replayErrorCode: '1105',
      replayErrorName: 'NonceMismatch',
      replayErrorVariant: 'NonceMismatch',
      validClaimBuilder: [
        '        who.sequence_claim(',
        '            &self.env,',
        '            &self.claim_type(),',
        '            subject,',
        '            index,',
        '            T0,',
        '            T0 + CLAIM_LIFETIME,',
        '        )',
      ].join('\n'),
      wrongModeClaimBuilder: [
        '        self.issuer.unique_id_claim(',
        '            &self.env,',
        '            &self.claim_type(),',
        '            &self.subject,',
        '            &hash(&self.env, b"wrong-mode-id"),',
        '            T0,',
        '            T0 + CLAIM_LIFETIME,',
        '        )',
      ].join('\n'),
    };
  }

  return {
    replayModeRust: 'ReplayMode::UniqueId',
    replayModeCode: '1',
    replayErrorCode: '1106',
    replayErrorName: 'ClaimAlreadyUsed',
    replayErrorVariant: 'ClaimAlreadyUsed',
    validClaimBuilder: [
      '        let id_bytes = index.to_be_bytes();',
      '        who.unique_id_claim(',
      '            &self.env,',
      '            &self.claim_type(),',
      '            subject,',
      '            &hash(&self.env, &id_bytes),',
      '            T0,',
      '            T0 + CLAIM_LIFETIME,',
      '        )',
    ].join('\n'),
    wrongModeClaimBuilder: [
      '        self.issuer.sequence_claim(',
      '            &self.env,',
      '            &self.claim_type(),',
      '            &self.subject,',
      '            0,',
      '            T0,',
      '            T0 + CLAIM_LIFETIME,',
      '        )',
    ].join('\n'),
  };
}

export async function runCreate(argv: string[], io: CliIO, jsonMode: boolean): Promise<ExitCode> {
  const parsed = parseArgs({
    args: argv,
    options: {
      replay: { type: 'string' },
      name: { type: 'string' },
      'claim-type': { type: 'string' },
      force: { type: 'boolean', default: false },
      'attest-path': { type: 'string' },
      'sdk-path': { type: 'string' },
      json: { type: 'boolean', default: false },
    },
    allowPositionals: true,
    strict: true,
  });

  const useJson = jsonMode || Boolean(parsed.values.json);

  if (parsed.positionals.length !== 1) {
    throw new CliFailure(
      EXIT_USAGE_OR_INPUT,
      'MissingArgument',
      'Expected exactly one target directory argument: coreflow create <dir> --replay <sequence|unique-id>.',
      'Example: coreflow create my-app --replay unique-id',
    );
  }

  const rawReplay = parsed.values.replay;
  if (rawReplay !== 'sequence' && rawReplay !== 'unique-id') {
    throw new CliFailure(
      EXIT_USAGE_OR_INPUT,
      'InvalidReplayMode',
      `Invalid or missing --replay value "${rawReplay ?? ''}". Expected "sequence" or "unique-id".`,
      'Pass --replay sequence or --replay unique-id.',
    );
  }
  const replayMode: ScaffoldReplayMode = rawReplay;

  const targetDir = path.resolve(parsed.positionals[0]!);
  if (fs.existsSync(targetDir)) {
    const stat = fs.statSync(targetDir);
    if (!stat.isDirectory()) {
      throw new CliFailure(
        EXIT_USAGE_OR_INPUT,
        'TargetNotDirectory',
        `Target path "${targetDir}" exists and is not a directory.`,
      );
    }
    const existingEntries = fs.readdirSync(targetDir);
    if (existingEntries.length > 0 && !parsed.values.force) {
      throw new CliFailure(
        EXIT_USAGE_OR_INPUT,
        'DirectoryNotEmpty',
        `Target directory "${targetDir}" is not empty.`,
        'Choose an empty directory or pass --force to overwrite scaffold files.',
      );
    }
  }

  const { projectName, crateName, contractStruct } = normalizeProjectNames(
    parsed.values.name ?? path.basename(targetDir),
  );
  const claimTypeLabel = parsed.values['claim-type']?.trim() || `coreflow.${projectName}.v1`;
  const cliVersion = readCliVersion();

  let sdkDependency = `^${cliVersion}`;
  if (parsed.values['sdk-path']) {
    const absSdk = path.resolve(parsed.values['sdk-path']);
    if (!fs.existsSync(absSdk)) {
      throw new CliFailure(EXIT_IO_OR_ENV, 'FileReadError', `Could not find --sdk-path "${absSdk}".`);
    }
    sdkDependency = `file:${absSdk}`;
  }

  let attestDependency = `"=${cliVersion}"`;
  let attestDevDependency = `{ version = "=${cliVersion}", features = ["testutils"] }`;
  if (parsed.values['attest-path']) {
    const absAttest = path.resolve(parsed.values['attest-path']);
    if (!fs.existsSync(absAttest)) {
      throw new CliFailure(EXIT_IO_OR_ENV, 'FileReadError', `Could not find --attest-path "${absAttest}".`);
    }
    const escaped = escapeTomlString(absAttest);
    attestDependency = `{ path = "${escaped}" }`;
    attestDevDependency = `{ path = "${escaped}", features = ["testutils"] }`;
  }

  const snippets = buildModeSnippets(replayMode);
  const vars: Record<string, string> = {
    PROJECT_NAME: projectName,
    CRATE_NAME: crateName,
    CONTRACT_STRUCT: contractStruct,
    CLAIM_TYPE: claimTypeLabel,
    REPLAY_MODE: replayMode,
    REPLAY_MODE_RUST: snippets.replayModeRust,
    REPLAY_MODE_CODE: snippets.replayModeCode,
    REPLAY_ERROR_CODE: snippets.replayErrorCode,
    REPLAY_ERROR_NAME: snippets.replayErrorName,
    REPLAY_ERROR_VARIANT: snippets.replayErrorVariant,
    VALID_CLAIM_BUILDER: snippets.validClaimBuilder,
    WRONG_MODE_CLAIM_BUILDER: snippets.wrongModeClaimBuilder,
    SDK_DEPENDENCY: sdkDependency,
    ATTEST_DEPENDENCY: attestDependency,
    ATTEST_DEV_DEPENDENCY: attestDevDependency,
    CLI_VERSION: cliVersion,
  };

  const fileMappings: Array<{ src: string; dest: string; executable?: boolean }> = [
    { src: '_gitignore', dest: '.gitignore' },
    { src: '_github/workflows/release-wasm.yml', dest: '.github/workflows/release-wasm.yml' },
    { src: 'Cargo.toml.tmpl', dest: 'Cargo.toml' },
    { src: 'rust-toolchain.toml', dest: 'rust-toolchain.toml' },
    { src: 'contracts/Cargo.toml.tmpl', dest: `contracts/${crateName}/Cargo.toml` },
    { src: 'contracts/src/lib.rs.tmpl', dest: `contracts/${crateName}/src/lib.rs` },
    { src: 'contracts/tests/contract.rs.tmpl', dest: `contracts/${crateName}/tests/contract.rs` },
    { src: 'package.json.tmpl', dest: 'package.json' },
    { src: 'tsconfig.json.tmpl', dest: 'tsconfig.json' },
    { src: 'src/sign-claim.ts.tmpl', dest: 'src/sign-claim.ts' },
    { src: 'src/testnet-run.ts.tmpl', dest: 'src/testnet-run.ts' },
    { src: 'test/claim.test.ts.tmpl', dest: 'test/claim.test.ts' },
    { src: 'scripts/mutation-check.sh.tmpl', dest: 'scripts/mutation-check.sh', executable: true },
    { src: 'README.md.tmpl', dest: 'README.md' },
  ];

  fs.mkdirSync(targetDir, { recursive: true });
  const writtenFiles: string[] = [];

  for (const mapping of fileMappings) {
    const srcPath = path.join(TEMPLATES_ROOT, mapping.src);
    if (!fs.existsSync(srcPath)) {
      throw new CliFailure(
        EXIT_IO_OR_ENV,
        'TemplateMissing',
        `Missing CLI template file "${mapping.src}".`,
      );
    }
    const raw = fs.readFileSync(srcPath, 'utf8');
    const rendered = renderTemplate(raw, vars);
    const destPath = path.join(targetDir, mapping.dest);
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    fs.writeFileSync(destPath, rendered, 'utf8');
    if (mapping.executable) {
      fs.chmodSync(destPath, 0o755);
    }
    writtenFiles.push(mapping.dest);
  }

  if (useJson) {
    emitJson(io, {
      ok: true,
      exitCode: EXIT_OK,
      targetDir,
      projectName,
      crateName,
      contractStruct,
      claimType: claimTypeLabel,
      replayMode,
      cliVersion,
      files: writtenFiles,
    });
    return EXIT_OK;
  }

  io.stdout(
    [
      `Created CoreFlow claim-gated project "${projectName}" in ${targetDir}`,
      `  Crate:       ${crateName} (${contractStruct})`,
      `  Claim type:  ${claimTypeLabel}`,
      `  Replay mode: ${replayMode} (replay error ${snippets.replayErrorCode} ${snippets.replayErrorName})`,
      `  Files:       ${writtenFiles.length} written`,
      '',
      'Next steps:',
      `  cd ${parsed.positionals[0]}`,
      '  cargo test',
      '  bash scripts/mutation-check.sh',
      '  stellar contract build',
      '  npm install && npm run bindings && npm test',
      '',
    ].join('\n'),
  );
  return EXIT_OK;
}
