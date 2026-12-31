import { ClaimError, claimFromJSON, type Claim } from '@coreflow/sdk';
import { CliFailure, EXIT_USAGE_OR_INPUT } from './exitCodes.js';
import { parseHexStrict } from './format.js';
import { readTextInput, type CliIO } from './io.js';

/** A claim file: the claim alone, or the bundle `coreflow sign` and the Workbench write. */
export interface ClaimInput {
  claim: Claim;
  signatureHex?: string;
  networkPassphrase?: string;
  contractId?: string;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The first of `keys` that holds a string. Bundles use camelCase or snake_case. */
const stringAt = (record: Record<string, unknown>, ...keys: string[]) =>
  keys.map((key) => record[key]).find((value): value is string => typeof value === 'string');

export async function readClaimInput(source: string, io: CliIO): Promise<ClaimInput> {
  const text = await readTextInput(source, io, 'claim file');
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new CliFailure(EXIT_USAGE_OR_INPUT, 'InvalidInput', 'Claim input is not valid JSON.');
  }
  const bundle = isObject(json) && typeof json.claim === 'object' ? json : undefined;
  const context = isObject(bundle?.context) ? bundle.context : {};
  try {
    return {
      claim: claimFromJSON(bundle ? bundle.claim : json),
      signatureHex: bundle && stringAt(bundle, 'signatureHex', 'signature', 'signature_hex'),
      networkPassphrase: stringAt(context, 'networkPassphrase', 'network_passphrase'),
      contractId: stringAt(context, 'contractId', 'contract_id'),
    };
  } catch (e) {
    if (e instanceof ClaimError) throw new CliFailure(EXIT_USAGE_OR_INPUT, e.code, e.message, e.nextStep);
    throw e;
  }
}

export function requireSignature(flag: string | undefined, input: ClaimInput): Uint8Array {
  const hex = flag ?? input.signatureHex;
  if (!hex) {
    throw new CliFailure(
      EXIT_USAGE_OR_INPUT,
      'InvalidInput',
      'Missing --signature <64-byte-hex> (or bundle signatureHex).',
    );
  }
  return parseHexStrict(hex, 'signature', 64);
}
