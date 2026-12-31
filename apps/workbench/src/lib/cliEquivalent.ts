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
  tamperedByteOffset?: number;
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

  const inspectCmd = [
    `${CLI_NPX} inspect \\`,
    `  --preimage ${preimage.slice(0, 32)}...${preimage.slice(-16)} \\`,
    `  --signature ${sig.slice(0, 24)}... \\`,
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

export function buildCliJsonOutput(input: CliEquivalentInput): Record<string, unknown> {
  if (input.attack === 'replay') {
    const isSeq = input.claimJSON?.replay_mode === 0;
    return {
      ok: false,
      exitCode: 1,
      mode: 'simulated-onchain-replay',
      bytes: 256,
      code: isSeq ? 1105 : 1106,
      error: isSeq ? 'NonceMismatch' : 'ClaimAlreadyUsed',
      storageKey: isSeq ? 'CfaSeq (Persistent)' : 'CfaUsed (Persistent)',
      message: isSeq
        ? 'Nonce was already consumed for this (issuer, claim_type, subject) scope.'
        : 'This (issuer, claim_id) marker already exists in Persistent storage.',
      nextStep: isSeq
        ? 'Read the next expected nonce via coreflow state and sign a fresh claim.'
        : 'Issue a fresh claim with a new 32-byte claim_id.',
    };
  }

  const report = input.report;
  if (!report) {
    return {
      ok: false,
      exitCode: 2,
      bytes: 256,
      error: 'UnsignedOrIncomplete',
      message: 'Complete all claim fields and provide an Ed25519 signature.',
    };
  }

  if (report.ok) {
    return {
      ok: true,
      exitCode: 0,
      bytes: 256,
      issuer: 'signed-offchain-check-passed',
      contractBinding: input.verifyContractId,
      now: report.now.toString(),
      replay: input.claimJSON?.replay_mode === 0 ? 'sequence-ready' : 'unique-id-ready',
      note: 'On-chain registry (1101) and replay state (1105/1106) are enforced by coreflow-attest on Soroban.',
      steps: report.steps.map((s) => ({ step: s.n, id: s.id, status: s.status })),
    };
  }

  const failure = report.failure ?? report.inputError;
  return {
    ok: false,
    exitCode: report.inputError ? 2 : 1,
    bytes: 256,
    ...(failure?.onChainCode ? { code: failure.onChainCode } : { hostAbort: 'Error(Crypto, InvalidInput)' }),
    error: failure?.code ?? 'VerificationFailed',
    ...(input.attack === 'tamper' && input.tamperedByteOffset !== undefined
      ? { tamperedByteOffset: input.tamperedByteOffset, tamperedField: 'subject' }
      : {}),
    ...(input.attack === 'wrong-contract'
      ? { signedForContract: input.contractId, verifiedAgainstContract: input.verifyContractId }
      : {}),
    message: failure?.message ?? 'Claim verification failed.',
    nextStep: failure?.nextStep ?? 'Inspect the 256-byte preimage.',
    steps: report.steps.map((s) => ({ step: s.n, id: s.id, status: s.status })),
  };
}
