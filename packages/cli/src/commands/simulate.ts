import { parseArgs } from 'node:util';
import { toHex } from '@coreflow/sdk';
import { simulateAct, type SimulationResult } from '@coreflow/sdk/rpc';
import { HOST_ERRORS } from '../catalog.js';
import { readClaimInput, requireSignature } from '../claimInput.js';
import { CliFailure, EXIT_OK, EXIT_USAGE_OR_INPUT, EXIT_VERIFICATION_FAILED, type ExitCode } from '../exitCodes.js';
import { emitJson, type CliIO } from '../io.js';
import { RPC_FLAGS, requireContract, rpcOptions, withRpc } from '../rpcInput.js';

/** Contract values in a form JSON can hold: u64 as decimal text, bytes as hex. */
function plain(value: unknown): unknown {
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Uint8Array) return toHex(value);
  if (Array.isArray(value)) return value.map(plain);
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, plain(item)]));
  }
  return value;
}

/** What happened and what to do about it, for people and for `--json`. */
function explain(result: SimulationResult, functionName: string): { summary: string; nextStep?: string } {
  switch (result.status) {
    case 'success': {
      const restores = result.restoredEntries
        ? ` It also restores ${result.restoredEntries} archived ledger entries by itself.`
        : '';
      return { summary: `${functionName} would succeed. Nothing was submitted.${restores}` };
    }
    case 'restore-required':
      return {
        summary: `${functionName} touches archived ledger entries that must be restored first.`,
        nextStep: 'Submit a RestoreFootprint transaction with the restore data (see --json), then simulate again.',
      };
    case 'coreflow-error':
      return {
        summary: `The contract would refuse this claim: ${result.error.code} (#${result.contractCode}).`,
        nextStep: result.error.nextStep,
      };
    case 'contract-error':
      return {
        summary: `The contract would refuse this call with its own error #${result.contractCode}.`,
        nextStep: `Look up error ${result.contractCode} in the contract you are calling; coreflow-attest uses 1101-1109.`,
      };
    case 'host-trap': {
      const name = `Error(${result.errorType}, ${result.errorCode})`;
      const known = HOST_ERRORS.find((e) => e.name === name);
      const nextStep =
        known?.nextStep ??
        (result.errorType === 'WasmVm'
          ? `Check that the contract has a function called ${functionName} that takes (claim, signature).`
          : 'Check the contract id and that the contract is deployed on Testnet.');
      return { summary: `The host would abort the call: ${name}. ${known?.meaning ?? ''}`.trim(), nextStep };
    }
  }
}

export async function runSimulate(argv: string[], io: CliIO, jsonMode: boolean): Promise<ExitCode> {
  const { values: v } = parseArgs({
    args: argv,
    options: {
      ...RPC_FLAGS,
      claim: { type: 'string' },
      signature: { type: 'string' },
      function: { type: 'string', default: 'act' },
    },
    allowPositionals: false,
    strict: true,
  });
  if (!v.claim) throw new CliFailure(EXIT_USAGE_OR_INPUT, 'InvalidInput', 'Missing --claim <file|->.');

  const file = await readClaimInput(v.claim, io);
  const signature = requireSignature(v.signature, file);
  const contractId = requireContract(v.contract ?? file.contractId);
  const functionName = v.function;
  const result = await withRpc(() =>
    simulateAct(contractId, file.claim, signature, { ...rpcOptions(v, io, file.networkPassphrase), functionName }),
  );
  const { summary, nextStep } = explain(result, functionName);
  const ok = result.status === 'success';
  const exitCode = ok ? EXIT_OK : EXIT_VERIFICATION_FAILED;

  if (jsonMode || v.json) {
    const { status, latestLedger, ...rest } = result;
    const detail =
      result.status === 'coreflow-error'
        ? { contractCode: result.contractCode, error: result.error.code }
        : (plain(rest) as object);
    emitJson(io, {
      ok,
      exitCode,
      network: 'testnet',
      contractId,
      function: functionName,
      status,
      latestLedger,
      ...detail,
      summary,
      ...(nextStep ? { nextStep } : {}),
    });
    return exitCode;
  }

  const lines = [`${ok ? 'PASS' : 'FAIL'}: ${summary}`];
  if (result.status === 'success') {
    lines.push(`  Returns: ${JSON.stringify(plain(result.returnValue))}`);
    lines.push(`  Minimum resource fee: ${result.minResourceFee} stroops`);
  }
  lines.push(`  Simulated on Stellar Testnet at ledger ${result.latestLedger}`);
  if (nextStep) lines.push(`Next step: ${nextStep}`);
  io.stdout(lines.join('\n') + '\n');
  return exitCode;
}
