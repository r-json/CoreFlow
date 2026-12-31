import {
  claimToJSON,
  claimType,
  issuerPublicKey,
  sha256,
  signClaim,
  toHex,
  verifyClaim,
  type Claim,
  type ClaimContext,
  type ClaimJSON,
} from '@coreflow/sdk';
import { REFERENCE_CONTRACT_ID, passphraseFor } from './claims';

/**
 * Practice programs. No money moves and nothing leaves the browser, but each
 * confirmation is a real signed claim, checked by the same SDK a live one would use.
 */
export type PersonStatus = 'waiting' | 'paid' | 'returned';

export interface Confirmation {
  /** Unix milliseconds. */
  at: number;
  claim: ClaimJSON;
  signatureHex: string;
}

export interface Person {
  /** The ID the institution knows them by, such as a student number. */
  ref: string;
  name: string;
  status: PersonStatus;
  confirmation?: Confirmation;
  returnedAt?: number;
}

export interface Program {
  id: string;
  name: string;
  /** The school, clinic or trainer that confirms. */
  confirmer: string;
  /** Completes "Who …?", such as "is enrolled this semester". */
  condition: string;
  /** Paid to each confirmed person. */
  cents: number;
  createdAt: number;
  /** After this moment the funder can take back whatever is still waiting. */
  returnAfter: number;
  /** Random, so nobody can guess ID numbers from the signed proofs. */
  salt: string;
  people: Person[];
}

export interface NewProgram {
  name: string;
  confirmer: string;
  condition: string;
  cents: number;
  returnAfter: number;
  people: { ref: string; name: string }[];
}

export const CONFIRMATION_CLAIM_TYPE = 'program.confirmation.v1';
export const CONFIRMATION_CONTEXT: ClaimContext = {
  networkPassphrase: passphraseFor('testnet', ''),
  contractId: REFERENCE_CONTRACT_ID,
};
const CONFIRMATION_LIFETIME_SECONDS = 900n;
export const MAX_PEOPLE = 500;
const MAX_CENTS = 100_000_000_00;

/** Exact cents, or undefined for anything that is not a plain positive amount. */
export function parseUsdc(text: string): number | undefined {
  const t = text.trim();
  if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d{1,2})?$/.test(t)) return undefined;
  const [whole = '', fraction = ''] = t.replace(/,/g, '').split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return cents > 0 && cents <= MAX_CENTS ? cents : undefined;
}

export function formatUsdc(cents: number): string {
  const digits = cents % 100 === 0 ? 0 : 2;
  const n = (cents / 100).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return `${n} USDC`;
}

/** One spelling per ID: case, spaces and dashes do not make a new person. */
export const refKey = (ref: string): string => ref.toUpperCase().replace(/[^\p{L}\p{N}]/gu, '');
const nameKey = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

export interface PeopleList {
  people: { ref: string; name: string }[];
  /** Lines that cannot be used as they are. They must be fixed first. */
  unreadable: string[];
  /** Entries left out because their ID is already on the list. */
  repeated: { ref: string; name: string }[];
  /** Same name under different IDs: often two people, sometimes one listed twice. */
  sameName: string[];
}

/** Read "Name, ID" lines, as pasted from a spreadsheet or a CSV file. The ID is the last column. */
export function parsePeople(text: string): PeopleList {
  const list: PeopleList = { people: [], unreadable: [], repeated: [], sameName: [] };
  const seen = new Set<string>();
  const names = new Map<string, number>();
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const cut = Math.max(line.lastIndexOf(','), line.lastIndexOf('\t'), line.lastIndexOf(';'));
    const clean = (s: string) => s.replace(/["\t]/g, ' ').replace(/\s+/g, ' ').trim();
    const name = clean(line.slice(0, Math.max(cut, 0)));
    const ref = clean(line.slice(cut + 1));
    if (i === 0 && /^(full |student |last )?name\b/i.test(name)) return;
    if (cut < 0 || !name || !refKey(ref)) {
      list.unreadable.push(line);
      return;
    }
    if (seen.has(refKey(ref))) {
      list.repeated.push({ ref, name });
      return;
    }
    seen.add(refKey(ref));
    names.set(nameKey(name), (names.get(nameKey(name)) ?? 0) + 1);
    list.people.push({ ref, name });
  });
  list.sameName = [...new Set(list.people.filter((p) => names.get(nameKey(p.name))! > 1).map((p) => p.name))];
  return list;
}

const randomHex = (bytes: number): string => toHex(crypto.getRandomValues(new Uint8Array(bytes)));

export function createProgram(input: NewProgram, now = Date.now()): Program {
  return {
    id: randomHex(6),
    name: input.name.trim(),
    confirmer: input.confirmer.trim(),
    condition: input.condition.trim(),
    cents: input.cents,
    createdAt: now,
    returnAfter: input.returnAfter,
    salt: randomHex(16),
    people: input.people.map((p) => ({ ...p, status: 'waiting' })),
  };
}

/** Salted, so a signed proof names nobody. */
const digest = (use: string, program: Program, person: Person): Uint8Array =>
  sha256(`coreflow/${use}/${program.id}/${program.salt}/${refKey(person.ref)}`);

/**
 * The claim id is worked out from the program and the person, not drawn at
 * random. A contract accepts each id once, so signing a second confirmation for
 * the same person cannot pay them twice.
 */
export const claimIdFor = (program: Program, person: Person): Uint8Array => digest('once', program, person);

/** The institution signs for the people it confirms. Each is paid, once. */
export function confirmPeople(program: Program, refs: string[], now = Date.now()): Program {
  const wanted = new Set(refs.map(refKey));
  const chosen = program.people.filter((p) => wanted.has(refKey(p.ref)));
  if (chosen.length !== wanted.size) throw new Error('Someone here is not on this program’s list.');
  const blocked = chosen.find((p) => p.status !== 'waiting');
  if (blocked) {
    throw new Error(
      blocked.status === 'paid'
        ? `${blocked.name} was already paid in this program.`
        : `The money for ${blocked.name} was already returned.`,
    );
  }

  // A throwaway key per confirmation. It is never stored, shown or reused.
  const key = crypto.getRandomValues(new Uint8Array(32));
  const issuer = issuerPublicKey(key);
  const issuedAt = BigInt(Math.floor(now / 1000));
  const signed = new Map(
    chosen.map((person) => {
      const claim: Claim = {
        issuer,
        claimType: claimType(CONFIRMATION_CLAIM_TYPE),
        subject: digest('person', program, person),
        payloadHash: sha256(
          JSON.stringify({ program: program.id, condition: program.condition, cents: program.cents }),
        ),
        payloadEncoding: 'raw',
        replay: { mode: 'unique-id', claimId: claimIdFor(program, person) },
        issuedAt,
        expiresAt: issuedAt + CONFIRMATION_LIFETIME_SECONDS,
      };
      const { signature } = signClaim(claim, CONFIRMATION_CONTEXT, key);
      verifyClaim(claim, CONFIRMATION_CONTEXT, signature, { now: issuedAt });
      const confirmation = { at: now, claim: claimToJSON(claim), signatureHex: toHex(signature) };
      return [person.ref, confirmation] as const;
    }),
  );
  key.fill(0);
  return {
    ...program,
    people: program.people.map((p) => {
      const confirmation = signed.get(p.ref);
      return confirmation ? { ...p, status: 'paid', confirmation } : p;
    }),
  };
}

export const canReturn = (p: Program, now = Date.now()): boolean =>
  now > p.returnAfter && p.people.some((x) => x.status === 'waiting');

export function returnRemaining(program: Program, now = Date.now()): Program {
  if (now <= program.returnAfter) throw new Error('This money is held until the return date.');
  return {
    ...program,
    people: program.people.map((p) => (p.status === 'waiting' ? { ...p, status: 'returned', returnedAt: now } : p)),
  };
}

export const countOf = (p: Program, status: PersonStatus): number => p.people.filter((x) => x.status === status).length;

/** Cents in each state, across programs. */
export function totals(programs: Program[]): Record<PersonStatus, number> {
  const sum = { waiting: 0, paid: 0, returned: 0 };
  for (const p of programs) for (const x of p.people) sum[x.status] += p.cents;
  return sum;
}

const STATUS_WORD: Record<PersonStatus, string> = {
  waiting: 'Waiting for proof',
  paid: 'Paid',
  returned: 'Returned',
};

/** Quoted CSV. A leading = + - @ is escaped so a spreadsheet shows it as text. */
export function toCsv(programs: Program[]): string {
  const cell = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
  const rows = programs.flatMap((p) =>
    p.people.map((x) => [
      p.name,
      x.name,
      x.ref,
      STATUS_WORD[x.status],
      x.status === 'paid' ? (p.cents / 100).toFixed(2) : '0.00',
      p.confirmer,
      x.confirmation ? new Date(x.confirmation.at).toISOString() : '',
      x.confirmation?.signatureHex ?? '',
    ]),
  );
  return [['Program', 'Name', 'ID', 'Status', 'USDC paid', 'Confirmed by', 'Confirmed at', 'Signature'], ...rows]
    .map((r) => r.map(cell).join(','))
    .join('\r\n');
}

const isPerson = (x: unknown): x is Person => {
  const v = x as Person | null;
  return (
    !!v &&
    typeof v.ref === 'string' &&
    typeof v.name === 'string' &&
    (v.status === 'paid'
      ? typeof v.confirmation?.signatureHex === 'string'
      : ['waiting', 'returned'].includes(v.status))
  );
};

const isProgram = (p: unknown): p is Program => {
  const v = p as Program | null;
  return (
    !!v &&
    [v.id, v.name, v.confirmer, v.condition, v.salt].every((x) => typeof x === 'string') &&
    Number.isSafeInteger(v.cents) &&
    Number.isFinite(v.createdAt) &&
    Number.isFinite(v.returnAfter) &&
    Array.isArray(v.people) &&
    v.people.length > 0 &&
    v.people.every(isPerson)
  );
};

export function loadPrograms(text: string | null): Program[] {
  try {
    const data: unknown = JSON.parse(text ?? '[]');
    return Array.isArray(data) ? data.filter(isProgram) : [];
  } catch {
    return [];
  }
}

const DAY = 86_400_000;

/** A finished-looking example with made-up people, so a first visit shows how the pieces fit. */
export function exampleProgram(now = Date.now()): Program {
  return createProgram(
    {
      name: 'Tuition support, second semester',
      confirmer: 'San Isidro College',
      condition: 'is enrolled this semester',
      cents: 15_000,
      returnAfter: now + 60 * DAY,
      people: [
        { name: 'Maria Santos', ref: '2024-0117' },
        { name: 'Paolo Reyes', ref: '2024-0231' },
        { name: 'Aileen Cruz', ref: '2023-0894' },
        { name: 'Jun Bautista', ref: '2022-0455' },
      ],
    },
    now,
  );
}
