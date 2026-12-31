// @vitest-environment node
import { claimFromJSON, ClaimError, fromHex, verifyClaim } from '@coreflow/sdk';
import { describe, expect, it } from 'vitest';
import {
  APPROVAL_CONTEXT,
  activityOf,
  approveStage,
  createPayment,
  formatUsdc,
  loadPayments,
  parseUsdc,
  pendingApprovals,
  refundRemaining,
  toCsv,
  totals,
  type NewPayment,
} from '../src/lib/payments';

const NOW = 1_800_000_000_000;
const DAY = 86_400_000;
const input: NewPayment = {
  title: 'Website design',
  recipient: 'Jomar Cruz',
  approver: 'Ana Reyes',
  refundAfter: NOW + 14 * DAY,
  stages: [
    { title: 'Wireframes', cents: 40_000 },
    { title: 'Final site', cents: 80_050 },
  ],
};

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

describe('a payment', () => {
  it('is held in full until each stage is approved', () => {
    const p = createPayment(input, NOW);
    expect(totals([p])).toEqual({ held: 120_050, paid: 0, returned: 0 });
    const after = approveStage(p, p.stages[0]!.id, NOW + 1000);
    expect(totals([after])).toEqual({ held: 80_050, paid: 40_000, returned: 0 });
    expect(p.stages[0]!.status).toBe('held');
  });

  it('records an approval the SDK accepts, for that stage only', () => {
    const p = createPayment(input, NOW);
    const after = approveStage(p, p.stages[0]!.id, NOW);
    const { claim, signatureHex } = after.stages[0]!.approval!;
    const now = BigInt(NOW / 1000);
    expect(() => verifyClaim(claimFromJSON(claim), APPROVAL_CONTEXT, fromHex(signatureHex), { now })).not.toThrow();
    const other = approveStage(p, p.stages[1]!.id, NOW).stages[1]!.approval!;
    expect(other.claim.subject).not.toBe(claim.subject);
    expect(() => verifyClaim(claimFromJSON(other.claim), APPROVAL_CONTEXT, fromHex(signatureHex), { now })).toThrow(
      ClaimError,
    );
  });

  it('never stores a signing key', () => {
    const p = createPayment(input, NOW);
    const text = JSON.stringify(approveStage(p, p.stages[0]!.id, NOW));
    expect(text).not.toMatch(/secret|private|seed/i);
  });

  it('cannot be paid twice, or after it was returned', () => {
    const p = createPayment(input, NOW);
    const id = p.stages[0]!.id;
    expect(() => approveStage(approveStage(p, id, NOW), id, NOW)).toThrow(/already/);
    const returned = refundRemaining(p, input.refundAfter + 1);
    expect(() => approveStage(returned, id, input.refundAfter + 2)).toThrow(/already/);
  });

  it('returns only what is still held, and only after the date', () => {
    const p = approveStage(createPayment(input, NOW), 's1', NOW);
    expect(() => refundRemaining(p, input.refundAfter)).toThrow(/until/);
    expect(totals([refundRemaining(p, input.refundAfter + 1)])).toEqual({ held: 0, paid: 40_000, returned: 80_050 });
  });

  it('lists what is waiting and what happened, newest first', () => {
    const p = approveStage(createPayment(input, NOW), 's1', NOW + 5000);
    expect(pendingApprovals([p]).map((x) => x.stage.title)).toEqual(['Final site']);
    expect(activityOf([p]).map((e) => e.kind)).toEqual(['paid', 'held']);
  });
});

describe('stored data', () => {
  it('ignores anything it does not recognise', () => {
    const p = createPayment(input, NOW);
    expect(loadPayments(JSON.stringify([p]))).toEqual([p]);
    for (const bad of [null, '', '{', '{}', '[{"id":"x"}]', '[null]']) expect(loadPayments(bad)).toEqual([]);
  });

  it('exports text that a spreadsheet will not run as a formula', () => {
    const p = createPayment({ ...input, title: '=HYPERLINK("x")', recipient: 'Cruz, "J"' }, NOW);
    const csv = toCsv(activityOf([p]));
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).toContain('"Cruz, ""J"""');
  });
});
