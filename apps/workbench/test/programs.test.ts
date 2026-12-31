// @vitest-environment node
import { claimFromJSON, ClaimError, fromHex, toHex, verifyClaim } from '@coreflow/sdk';
import { describe, expect, it } from 'vitest';
import {
  CONFIRMATION_CONTEXT,
  claimIdFor,
  confirmPeople,
  createProgram,
  formatUsdc,
  loadPrograms,
  parsePeople,
  parseUsdc,
  returnRemaining,
  toCsv,
  totals,
  type NewProgram,
} from '../src/lib/programs';

const NOW = 1_800_000_000_000;
const DAY = 86_400_000;
const input: NewProgram = {
  name: 'Tuition support',
  confirmer: 'San Isidro College',
  condition: 'is enrolled this semester',
  cents: 15_050,
  returnAfter: NOW + 14 * DAY,
  people: [
    { name: 'Maria Santos', ref: '2024-0117' },
    { name: 'Paolo Reyes', ref: '2024-0231' },
    { name: 'Aileen Cruz', ref: '2023-0894' },
  ],
};
const statuses = (p: { people: { status: string }[] }) => p.people.map((x) => x.status);

describe('amounts', () => {
  it('reads USDC amounts exactly and refuses anything ambiguous', () => {
    expect(parseUsdc('1,200.5')).toBe(120_050);
    expect(parseUsdc('0.01')).toBe(1);
    for (const bad of ['', '0', '-5', '1.234', 'abc', '1e3', '12,00', '99999999999']) {
      expect(parseUsdc(bad), bad).toBeUndefined();
    }
    expect(formatUsdc(120_050)).toBe('1,200.50 USDC');
    expect(formatUsdc(40_000)).toBe('400 USDC');
  });
});

describe('a pasted list', () => {
  it('reads commas, tabs and semicolons, skips a header, and keeps commas inside names', () => {
    const { people, unreadable } = parsePeople(
      'Name,Student ID\nMaria Santos, 2024-0117\r\nPaolo Reyes\t2024-0231\n\n"Cruz, Aileen";2023-0894',
    );
    expect(unreadable).toEqual([]);
    expect(people).toEqual([
      { name: 'Maria Santos', ref: '2024-0117' },
      { name: 'Paolo Reyes', ref: '2024-0231' },
      { name: 'Cruz, Aileen', ref: '2023-0894' },
    ]);
  });

  it('leaves out a repeated ID however it is written', () => {
    const list = parsePeople('Maria Santos, 2024-0117a\nMaria L. Santos, 2024 0117A');
    expect(list.people).toHaveLength(1);
    expect(list.repeated).toEqual([{ name: 'Maria L. Santos', ref: '2024 0117A' }]);
  });

  it('points out one name under two IDs, but keeps both', () => {
    const list = parsePeople('Jun Bautista, 1\nJUN  BAUTISTA, 2\nAna Lim, 3');
    expect(list.people).toHaveLength(3);
    expect(list.sameName).toEqual(['Jun Bautista', 'JUN BAUTISTA']);
  });

  it('reports lines it cannot read', () => {
    expect(parsePeople('Maria Santos\n, 55\nPaolo Reyes, --').unreadable).toEqual([
      'Maria Santos',
      ', 55',
      'Paolo Reyes, --',
    ]);
  });
});

describe('a program', () => {
  it('pays only the people who were confirmed', () => {
    const p = confirmPeople(createProgram(input, NOW), ['2024-0117', '2023-0894'], NOW);
    expect(statuses(p)).toEqual(['paid', 'waiting', 'paid']);
    expect(totals([p])).toEqual({ waiting: 15_050, paid: 30_100, returned: 0 });
  });

  it('records a proof the SDK accepts, for that contract and time only', () => {
    const p = confirmPeople(createProgram(input, NOW), ['2024-0117'], NOW);
    const { claim: json, signatureHex } = p.people[0]!.confirmation!;
    const claim = claimFromJSON(json);
    const signature = fromHex(signatureHex);
    const now = BigInt(NOW / 1000);
    expect(() => verifyClaim(claim, CONFIRMATION_CONTEXT, signature, { now })).not.toThrow();
    expect(() => verifyClaim(claim, CONFIRMATION_CONTEXT, signature, { now: now + 901n })).toThrow(ClaimError);
    expect(() =>
      verifyClaim({ ...claim, subject: new Uint8Array(32).fill(1) }, CONFIRMATION_CONTEXT, signature, { now }),
    ).toThrow(ClaimError);
  });

  it('gives a person the same claim id every time, and a different one in another program', () => {
    const a = createProgram(input, NOW);
    const b = createProgram(input, NOW);
    const [maria, paolo] = a.people;
    expect(toHex(claimIdFor(a, maria!))).toBe(toHex(claimIdFor(a, { ...maria!, ref: '2024 0117' })));
    expect(toHex(claimIdFor(a, maria!))).not.toBe(toHex(claimIdFor(a, paolo!)));
    expect(toHex(claimIdFor(a, maria!))).not.toBe(toHex(claimIdFor(b, maria!)));
  });

  it('cannot pay someone twice, or pay a stranger, and changes nothing when it refuses', () => {
    const p = confirmPeople(createProgram(input, NOW), ['2024-0117'], NOW);
    expect(() => confirmPeople(p, ['2024-0231', '2024 0117'], NOW)).toThrow('Maria Santos was already paid');
    expect(() => confirmPeople(p, ['9999'], NOW)).toThrow('not on this program’s list');
    expect(statuses(p)).toEqual(['paid', 'waiting', 'waiting']);
  });

  it('keeps names, IDs and signing keys out of the proofs', () => {
    const p = confirmPeople(createProgram(input, NOW), ['2024-0117'], NOW);
    const proof = JSON.stringify(p.people[0]!.confirmation);
    expect(proof).not.toMatch(/Maria|2024-?0117/);
    expect(JSON.stringify(p)).not.toMatch(/secret|private/i);
  });

  it('returns only what is still waiting, and only after the date', () => {
    const p = confirmPeople(createProgram(input, NOW), ['2024-0117'], NOW);
    expect(() => returnRemaining(p, NOW + DAY)).toThrow('held until the return date');
    const done = returnRemaining(p, NOW + 15 * DAY);
    expect(statuses(done)).toEqual(['paid', 'returned', 'returned']);
    expect(() => confirmPeople(done, ['2024-0231'], NOW + 15 * DAY)).toThrow('already returned');
  });
});

describe('saved data and export', () => {
  it('reads back what it saved and ignores anything it does not recognise', () => {
    const p = confirmPeople(createProgram(input, NOW), ['2024-0117'], NOW);
    expect(loadPrograms(JSON.stringify([p]))).toEqual([p]);
    const broken = { ...p, people: [{ ref: '1', name: 'A', status: 'paid' }] };
    expect(loadPrograms(JSON.stringify([broken, { id: 'x' }, null, 3]))).toEqual([]);
    for (const bad of [null, 'not json', '{}']) expect(loadPrograms(bad)).toEqual([]);
  });

  it('exports text that a spreadsheet will not run as a formula', () => {
    const p = createProgram({ ...input, people: [{ name: '=HYPERLINK("x")', ref: '1' }] }, NOW);
    const csv = toCsv([p]);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv.split('\r\n')).toHaveLength(2);
  });
});
