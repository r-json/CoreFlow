import { parseArgs } from 'node:util';
import { lookupError } from '../catalog.js';
import { CliFailure, EXIT_OK, EXIT_USAGE_OR_INPUT, type ExitCode } from '../exitCodes.js';
import { emitJson, type CliIO } from '../io.js';

export async function runExplain(argv: string[], io: CliIO, jsonMode: boolean): Promise<ExitCode> {
  const parsed = parseArgs({
    args: argv,
    options: {
      json: { type: 'boolean', default: false },
    },
    allowPositionals: true,
    strict: true,
  });

  const useJson = jsonMode || Boolean(parsed.values.json);
  const query = parsed.positionals.join(' ').trim();
  if (!query) {
    throw new CliFailure(
      EXIT_USAGE_OR_INPUT,
      'InvalidInput',
      'Missing error query.',
      'Usage: coreflow explain <code-or-name> (e.g. 1106, Error(Contract, #1106), ClaimExpired, Error(Crypto, InvalidInput))',
    );
  }

  const hit = lookupError(query);
  if (!hit) {
    throw new CliFailure(
      EXIT_USAGE_OR_INPUT,
      'UnknownErrorQuery',
      `Unrecognized CoreFlow error query: "${query}".`,
      'Pass a kit error code (1101-1109), error name (e.g. ClaimExpired, InvalidSignature), or Error(Crypto, InvalidInput).',
    );
  }

  if (useJson) {
    emitJson(io, {
      ok: true,
      exitCode: EXIT_OK,
      matched: hit.matched,
      entries: hit.entries,
      ...(hit.caveat ? { caveat: hit.caveat } : {}),
    });
    return EXIT_OK;
  }

  const lines: string[] = [`Matched: ${hit.matched}`];
  if (hit.caveat) lines.push(`Note: ${hit.caveat}`);
  for (const e of hit.entries) {
    const header = e.code !== undefined ? `${e.name} (#${e.code}, ${e.scope})` : `${e.name} (${e.scope})`;
    lines.push(`- ${header}`);
    if (e.step !== undefined) lines.push(`  Verification step: ${e.step}`);
    lines.push(`  Meaning: ${e.meaning}`);
    lines.push(`  Next step: ${e.nextStep}`);
  }
  io.stdout(lines.join('\n') + '\n');
  return EXIT_OK;
}
