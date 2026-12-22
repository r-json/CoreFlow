/** Stable CLI exit codes documented across all `@coreflow/cli` commands. */
export const EXIT_OK = 0;
export const EXIT_VERIFICATION_FAILED = 1;
export const EXIT_USAGE_OR_INPUT = 2;
export const EXIT_IO_OR_ENV = 3;

export type ExitCode =
  | typeof EXIT_OK
  | typeof EXIT_VERIFICATION_FAILED
  | typeof EXIT_USAGE_OR_INPUT
  | typeof EXIT_IO_OR_ENV;

export class CliFailure extends Error {
  readonly exitCode: ExitCode;
  readonly code: string;
  readonly nextStep?: string;

  constructor(exitCode: ExitCode, code: string, message: string, nextStep?: string) {
    super(message);
    this.name = 'CliFailure';
    this.exitCode = exitCode;
    this.code = code;
    this.nextStep = nextStep;
  }
}
