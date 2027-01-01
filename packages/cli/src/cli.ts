import fs from 'node:fs';
import { createRequire } from 'node:module';
import { runCreate } from './commands/create.js';
import { runDiff } from './commands/diff.js';
import { runDoctor } from './commands/doctor.js';
import { runExplain } from './commands/explain.js';
import { runInspect } from './commands/inspect.js';
import { runSign } from './commands/sign.js';
import { runSimulate } from './commands/simulate.js';
import { runState } from './commands/state.js';
import { runVerify } from './commands/verify.js';
import {
  CliFailure,
  EXIT_IO_OR_ENV,
  EXIT_OK,
  EXIT_USAGE_OR_INPUT,
  EXIT_VERIFICATION_FAILED,
  type ExitCode,
} from './exitCodes.js';
import { COMMANDS, commandHelp } from './help.js';
import { emitJson, type CliIO } from './io.js';

export type { CliIO } from './io.js';
export { EXIT_OK, EXIT_VERIFICATION_FAILED, EXIT_USAGE_OR_INPUT, EXIT_IO_OR_ENV } from './exitCodes.js';

const require = createRequire(import.meta.url);
const PKG_VERSION: string = (() => {
  try {
    const pkgPath = new URL('../package.json', import.meta.url);
    return (JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { version?: string }).version ?? '0.0.0';
  } catch {
    return (require('../package.json') as { version?: string }).version ?? '0.0.0';
  }
})();

const HELP_TEXT = `coreflow ${PKG_VERSION} — CoreFlow CLI (unaudited, Stellar Testnet only)

Usage:
  coreflow <command> [options]

Commands:
  sign      Sign a wire-v1 claim using an issuer secret from --key-env or --key-file
  verify    Pre-verify a claim in exact Soroban contract order (1101-1109)
  inspect   Decode a 256-byte claim preimage into its 14 fields
  diff      Compare two 256-byte preimages byte-for-byte
  explain   Explain a contract error code (1101-1109), host trap, or SDK error
  doctor    Validate Node.js, pinned Rust toolchain, wasm32v1-none, and Stellar CLI 30.0+
  create    Scaffold a claim-gated Soroban workspace (--replay sequence|unique-id)
  state     Read a contract's issuer, nonce and used-claim entries (read-only)
  simulate  Dry-run act(claim, signature) without signing or submitting (read-only)

Global options:
  --json       Emit deterministic machine-readable JSON on stdout for all exit codes
  -h, --help   Show this help message, or a command's options: coreflow sign --help
  -v, --version Show CLI version

Exit codes:
  0  Success
  1  Verification, diff, simulation, or domain check failed
  2  Usage, flag, or malformed input error (including secret args and Mainnet)
  3  Missing/unreadable file, unset secret variable, or RPC server unavailable
`;

export async function runCli(argv: string[], io: CliIO): Promise<ExitCode> {
  const jsonMode = argv.includes('--json');

  try {
    if (argv.length === 0 || argv[0] === '--help' || argv[0] === '-h') {
      if (jsonMode) {
        emitJson(io, {
          ok: true,
          exitCode: EXIT_OK,
          version: PKG_VERSION,
          commands: COMMANDS,
        });
      } else {
        io.stdout(HELP_TEXT);
      }
      return EXIT_OK;
    }

    if (argv[0] === '--version' || argv[0] === '-v') {
      if (jsonMode) {
        emitJson(io, { ok: true, exitCode: EXIT_OK, version: PKG_VERSION });
      } else {
        io.stdout(`${PKG_VERSION}\n`);
      }
      return EXIT_OK;
    }

    const [command, ...rest] = argv;
    const help = rest.includes('--help') || rest.includes('-h') ? commandHelp(command) : undefined;
    if (help) {
      if (jsonMode) emitJson(io, { ok: true, exitCode: EXIT_OK, command, help });
      else io.stdout(help);
      return EXIT_OK;
    }
    switch (command) {
      case 'sign':
        return await runSign(rest, io, jsonMode);
      case 'verify':
        return await runVerify(rest, io, jsonMode);
      case 'inspect':
        return await runInspect(rest, io, jsonMode);
      case 'diff':
        return await runDiff(rest, io, jsonMode);
      case 'explain':
        return await runExplain(rest, io, jsonMode);
      case 'doctor':
        return await runDoctor(rest, io, jsonMode);
      case 'create':
        return await runCreate(rest, io, jsonMode);
      case 'state':
        return await runState(rest, io, jsonMode);
      case 'simulate':
        return await runSimulate(rest, io, jsonMode);
      default:
        throw new CliFailure(
          EXIT_USAGE_OR_INPUT,
          'UnknownCommand',
          `Unknown command "${command}".`,
          'Run "coreflow --help" to list the commands.',
        );
    }
  } catch (err) {
    let exitCode: ExitCode = EXIT_USAGE_OR_INPUT;
    let code = 'InvalidInput';
    let message = 'Unexpected error.';
    let nextStep: string | undefined;

    if (err instanceof CliFailure) {
      exitCode = err.exitCode;
      code = err.code;
      message = err.message;
      nextStep = err.nextStep;
    } else if (err instanceof Error) {
      message = err.message;
      const errCode = (err as { code?: string }).code;
      if (errCode && errCode.startsWith('ERR_PARSE_ARGS')) {
        code = 'InvalidArguments';
      }
    }

    if (jsonMode) {
      emitJson(io, {
        ok: false,
        exitCode,
        error: {
          code,
          message,
          ...(nextStep ? { nextStep } : {}),
        },
      });
    } else {
      io.stderr(`Error (${code}): ${message}\n`);
      if (nextStep) io.stderr(`Next step: ${nextStep}\n`);
    }
    return exitCode;
  }
}
