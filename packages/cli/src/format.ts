import { KNOWN_NETWORKS, fromHex } from '@coreflow/sdk';
import { CliFailure, EXIT_USAGE_OR_INPUT } from './exitCodes.js';

/** Strip whitespace, an optional 0x prefix, and line breaks; lower-case the rest. */
export function cleanHex(input: string): string {
  const compact = input.replace(/\s+/g, '');
  return (compact.startsWith('0x') || compact.startsWith('0X') ? compact.slice(2) : compact).toLowerCase();
}

export function parseHexStrict(input: string, label: string, expectedBytes?: number): Uint8Array {
  const hex = cleanHex(input);
  if (hex.length === 0) {
    throw new CliFailure(EXIT_USAGE_OR_INPUT, 'InvalidInput', `${label} is empty.`);
  }
  if (!/^[0-9a-f]*$/.test(hex)) {
    throw new CliFailure(EXIT_USAGE_OR_INPUT, 'InvalidInput', `${label} contains characters that are not hex (0-9, a-f).`);
  }
  if (hex.length % 2 !== 0) {
    throw new CliFailure(EXIT_USAGE_OR_INPUT, 'InvalidInput', `${label} has an odd number of hex digits (${hex.length}).`);
  }
  const bytes = fromHex(hex);
  if (expectedBytes !== undefined && bytes.length !== expectedBytes) {
    throw new CliFailure(
      EXIT_USAGE_OR_INPUT,
      'InvalidInput',
      `${label} must be ${expectedBytes} bytes (${expectedBytes * 2} hex digits); this is ${bytes.length} bytes.`,
    );
  }
  return bytes;
}

export function parseU64Strict(input: string, label: string): bigint {
  const text = input.trim();
  if (!/^(0|[1-9][0-9]*)$/.test(text)) {
    throw new CliFailure(EXIT_USAGE_OR_INPUT, 'InvalidInput', `${label} must be a whole number of 0 or more.`);
  }
  const value = BigInt(text);
  if (value > 0xffffffffffffffffn) {
    throw new CliFailure(EXIT_USAGE_OR_INPUT, 'InvalidInput', `${label} does not fit in a u64.`);
  }
  return value;
}

export function resolveNetworkPassphrase(network?: string, passphrase?: string): string | undefined {
  if (passphrase !== undefined) {
    if (passphrase.length === 0) {
      throw new CliFailure(EXIT_USAGE_OR_INPUT, 'InvalidInput', '--network-passphrase must not be empty.');
    }
    return passphrase;
  }
  if (network === undefined) return undefined;
  const normalized = network.trim().toLowerCase();
  const known = KNOWN_NETWORKS.find((n) => n.name === normalized);
  if (!known) {
    throw new CliFailure(
      EXIT_USAGE_OR_INPUT,
      'InvalidInput',
      `Unknown --network "${network}". Use testnet, futurenet, mainnet, or pass --network-passphrase.`,
    );
  }
  return known.passphrase;
}

export function nowSeconds(): bigint {
  return BigInt(Math.floor(Date.now() / 1000));
}

const MAX_DATE_SECONDS = 8_640_000_000_000n;

/** ISO-8601 (UTC) for Unix seconds, or undefined when Date cannot represent it. */
export function unixToIso(seconds: bigint): string | undefined {
  if (seconds > MAX_DATE_SECONDS) return undefined;
  return new Date(Number(seconds) * 1000).toISOString().replace('.000Z', 'Z');
}

/** "in 15 min", "3 h ago", "now" — mirrors apps/workbench/src/lib/format.ts verbatim. */
export function relativeTime(seconds: bigint, now: bigint): string {
  const delta = seconds - now;
  const abs = delta < 0n ? -delta : delta;
  if (abs < 5n) return 'now';
  const units: [bigint, string][] = [
    [31_536_000n, 'y'],
    [86_400n, 'd'],
    [3_600n, 'h'],
    [60n, 'min'],
    [1n, 's'],
  ];
  const [size, unit] = units.find(([s]) => abs >= s) ?? [1n, 's'];
  const amount = `${abs / size} ${unit}`;
  return delta < 0n ? `${amount} ago` : `in ${amount}`;
}
