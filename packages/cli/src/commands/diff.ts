import { parseArgs } from 'node:util';
import { PREIMAGE_LENGTH, comparePreimages, toHex, type PreimageFieldName } from '@coreflow/sdk';
import {
  CliFailure,
  EXIT_OK,
  EXIT_USAGE_OR_INPUT,
  EXIT_VERIFICATION_FAILED,
  type ExitCode,
} from '../exitCodes.js';
import { parseHexStrict } from '../format.js';
import { emitJson, readTextInput, type CliIO } from '../io.js';

export interface DiffFieldReport {
  name: PreimageFieldName;
  offset: number;
  size: number;
  firstByteOffset: number;
  aHex: string;
  bHex: string;
}

export interface FirstDiff {
  field: PreimageFieldName;
  fieldOffset: number;
  byteOffset: number;
  byteA: string;
  byteB: string;
}

export async function runDiff(argv: string[], io: CliIO, jsonMode: boolean): Promise<ExitCode> {
  const parsed = parseArgs({
    args: argv,
    options: {
      'file-a': { type: 'string' },
      'file-b': { type: 'string' },
      json: { type: 'boolean', default: false },
    },
    allowPositionals: true,
    strict: true,
  });

  const v = parsed.values;
  const useJson = jsonMode || Boolean(v.json);

  let rawA: string | undefined;
  let rawB: string | undefined;
  let posIdx = 0;

  if (v['file-a'] !== undefined) {
    rawA = await readTextInput(v['file-a'], io, 'preimage A file');
  } else if (parsed.positionals[posIdx] !== undefined) {
    rawA = parsed.positionals[posIdx++];
  }

  if (v['file-b'] !== undefined) {
    rawB = await readTextInput(v['file-b'], io, 'preimage B file');
  } else if (parsed.positionals[posIdx] !== undefined) {
    rawB = parsed.positionals[posIdx++];
  }

  if (rawA === undefined || rawB === undefined || posIdx !== parsed.positionals.length) {
    throw new CliFailure(
      EXIT_USAGE_OR_INPUT,
      'InvalidInput',
      'Provide two 256-byte preimages (<hex-a> <hex-b> or --file-a <path> --file-b <path>).',
    );
  }

  const bytesA = parseHexStrict(rawA, 'preimage A', PREIMAGE_LENGTH);
  const bytesB = parseHexStrict(rawB, 'preimage B', PREIMAGE_LENGTH);

  const rawDiffs = comparePreimages(bytesA, bytesB);
  const diffs: DiffFieldReport[] = rawDiffs.map((d) => {
    let relIdx = 0;
    for (let i = 0; i < d.a.length; i++) {
      if (d.a[i] !== d.b[i]) {
        relIdx = i;
        break;
      }
    }
    return {
      name: d.name,
      offset: d.offset,
      size: d.size,
      firstByteOffset: d.offset + relIdx,
      aHex: toHex(d.a),
      bHex: toHex(d.b),
    };
  });

  let firstDiff: FirstDiff | null = null;
  if (diffs.length > 0) {
    const d0 = diffs[0]!;
    firstDiff = {
      field: d0.name,
      fieldOffset: d0.offset,
      byteOffset: d0.firstByteOffset,
      byteA: bytesA[d0.firstByteOffset]!.toString(16).padStart(2, '0'),
      byteB: bytesB[d0.firstByteOffset]!.toString(16).padStart(2, '0'),
    };
  }

  const identical = diffs.length === 0;
  const exitCode: ExitCode = identical ? EXIT_OK : EXIT_VERIFICATION_FAILED;

  if (useJson) {
    emitJson(io, {
      ok: identical,
      exitCode,
      identical,
      firstDiff,
      diffs,
    });
    return exitCode;
  }

  if (identical) {
    io.stdout('Identical: both 256-byte preimages match byte-for-byte.\n');
    return EXIT_OK;
  }

  const lines = [
    `Differs in ${diffs.length} field(s); first difference at byte ${firstDiff!.byteOffset} (${firstDiff!.field}, field offset ${firstDiff!.fieldOffset}): 0x${firstDiff!.byteA} vs 0x${firstDiff!.byteB}`,
    ...diffs.flatMap((d) => [
      `- ${d.name} (offset ${d.offset}, size ${d.size}B, first diff byte ${d.firstByteOffset})`,
      `    A: ${d.aHex}`,
      `    B: ${d.bHex}`,
    ]),
  ];
  io.stdout(lines.join('\n') + '\n');
  return EXIT_VERIFICATION_FAILED;
}
