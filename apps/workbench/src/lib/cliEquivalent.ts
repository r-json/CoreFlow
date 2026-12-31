import type { ClaimJSON } from '@coreflow/sdk';
import { CLI_NPX } from './cli';
import type { NetworkChoice } from './claims';
import type { VerificationReport } from './verification';

export type AttackSimulation = 'none' | 'replay' | 'tamper' | 'wrong-contract' | 'expired';

export interface CliEquivalentInput {
  claimJSON?: ClaimJSON;
  signatureHex?: string;
  preimageHex?: string;
  network: NetworkChoice;
  passphrase: string;
  contractId: string;
  verifyContractId: string;
  now: bigint;
  attack: AttackSimulation;
  report?: VerificationReport;
}

const CLI_NET_FLAG: Partial<Record<NetworkChoice, string>> = {
  testnet: '--network testnet',
  futurenet: '--network futurenet',
  mainnet: '--network mainnet',
};

export function buildCliCommands(input: CliEquivalentInput): {
  verifyCmd: string;
  inspectCmd: string;
  explainCmd?: string;
} {
  const netFlag = CLI_NET_FLAG[input.network] ?? `--network-passphrase ${JSON.stringify(input.passphrase)}`;
  const sig = input.signatureHex ?? '<SIGNATURE_HEX>';
  const preimage = input.preimageHex ?? '<PREIMAGE_256_BYTES_HEX>';

  const verifyCmd = [
    `${CLI_NPX} verify \\`,
    '  --claim claim.json \\',
    `  --signature ${sig} \\`,
    `  ${netFlag} \\`,
    `  --contract ${input.verifyContractId} \\`,
    `  --now ${input.now.toString()} \\`,
    '  --json',
  ].join('\n');

  // `inspect` takes the preimage as a positional argument and has no signature flag.
  const inspectCmd = [
    `${CLI_NPX} inspect \\`,
    `  ${preimage} \\`,
    `  ${netFlag} \\`,
    `  --contract ${input.verifyContractId}`,
  ].join('\n');

  let explainCmd: string | undefined;
  if (input.attack === 'replay') {
    explainCmd = `${CLI_NPX} explain 1106 --json`;
  } else if (input.attack === 'expired') {
    explainCmd = `${CLI_NPX} explain 1103 --json`;
  } else if (input.attack === 'tamper' || input.attack === 'wrong-contract') {
    explainCmd = `${CLI_NPX} explain InvalidSignature --json`;
  } else if (input.report?.failure) {
    const target = input.report.failure.onChainCode
      ? String(input.report.failure.onChainCode)
      : input.report.failure.code;
    explainCmd = `${CLI_NPX} explain ${target} --json`;
  }

  return { verifyCmd, inspectCmd, explainCmd };
}

/**
 * What `coreflow verify --json` prints for a report. The CLI runs the same checks as
 * runVerification, so this only arranges the fields; test/cli-parity.test.ts compares the two.
 */
export function buildCliJsonOutput(report: VerificationReport): Record<string, unknown> {
  return {
    ok: report.ok,
    exitCode: report.ok ? 0 : report.inputError ? 2 : 1,
    now: report.now.toString(),
    ...(report.preimageHex ? { preimageHex: report.preimageHex } : {}),
    steps: report.steps,
    ...(report.failure ? { failure: report.failure } : {}),
    ...(report.inputError ? { inputError: report.inputError } : {}),
  };
}
