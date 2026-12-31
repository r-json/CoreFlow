import {
  claimToJSON,
  claimType,
  issuerPublicKey,
  randomClaimId,
  sha256,
  signClaim,
  toHex,
  verifyClaim,
  type Claim,
  type ClaimContext,
  type ClaimJSON,
} from '@coreflow/sdk';
import { Networks } from '@stellar/stellar-base';
import { REFERENCE_CONTRACT_ID } from './claims';

/**
 * Practice payments. No money moves and nothing leaves the browser, but each
 * approval is a real signed claim, checked by the same SDK a live one would use.
 */
export type StageStatus = 'held' | 'paid' | 'returned';

export interface Approval {
  /** Unix milliseconds. */
  at: number;
  by: string;
  claim: ClaimJSON;
  signatureHex: string;
}

export interface Stage {
  id: string;
  title: string;
  cents: number;
  status: StageStatus;
  approval?: Approval;
  returnedAt?: number;
}

export interface Payment {
  id: string;
  title: string;
  recipient: string;
  approver: string;
  createdAt: number;
  /** After this moment the payer can take back whatever is still held. */
  refundAfter: number;
  stages: Stage[];
}

export interface NewPayment {
  title: string;
  recipient: string;
  approver: string;
  refundAfter: number;
  stages: { title: string; cents: number }[];
}

export const APPROVAL_CLAIM_TYPE = 'payout.approval.v1';
export const APPROVAL_CONTEXT: ClaimContext = {
  networkPassphrase: Networks.TESTNET,
  contractId: REFERENCE_CONTRACT_ID,
};
const APPROVAL_LIFETIME_SECONDS = 900n;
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

export function createPayment(input: NewPayment, now = Date.now()): Payment {
  return {
    id: toHex(randomClaimId()).slice(0, 12),
    title: input.title.trim(),
    recipient: input.recipient.trim(),
    approver: input.approver.trim(),
    createdAt: now,
    refundAfter: input.refundAfter,
    stages: input.stages.map((s, i) => ({ id: `s${i + 1}`, title: s.title.trim(), cents: s.cents, status: 'held' })),
  };
}

/** Sign and check an approval for one stage, then mark that stage paid. */
export function approveStage(payment: Payment, stageId: string, now = Date.now()): Payment {
  const stage = payment.stages.find((s) => s.id === stageId);
  if (!stage) throw new Error('This stage does not exist.');
  if (stage.status !== 'held') throw new Error(`This stage was already ${stage.status}.`);

  // A throwaway key per approval. It is never stored, shown or reused.
  const key = crypto.getRandomValues(new Uint8Array(32));
  const issuedAt = BigInt(Math.floor(now / 1000));
  const claim: Claim = {
    issuer: issuerPublicKey(key),
    claimType: claimType(APPROVAL_CLAIM_TYPE),
    subject: sha256(`${payment.id}/${stage.id}`),
    payloadHash: sha256(
      JSON.stringify({ payment: payment.id, stage: stage.id, cents: stage.cents, recipient: payment.recipient }),
    ),
    payloadEncoding: 'raw',
    replay: { mode: 'unique-id', claimId: randomClaimId() },
    issuedAt,
    expiresAt: issuedAt + APPROVAL_LIFETIME_SECONDS,
  };
  const { signature } = signClaim(claim, APPROVAL_CONTEXT, key);
  key.fill(0);
  verifyClaim(claim, APPROVAL_CONTEXT, signature, { now: issuedAt });

  const approval: Approval = {
    at: now,
    by: payment.approver,
    claim: claimToJSON(claim),
    signatureHex: toHex(signature),
  };
  return {
    ...payment,
    stages: payment.stages.map((s) => (s.id === stageId ? { ...s, status: 'paid', approval } : s)),
  };
}

export const canRefund = (p: Payment, now = Date.now()): boolean =>
  now > p.refundAfter && p.stages.some((s) => s.status === 'held');

export function refundRemaining(payment: Payment, now = Date.now()): Payment {
  if (now <= payment.refundAfter) throw new Error('This money is held until the return date.');
  return {
    ...payment,
    stages: payment.stages.map((s) => (s.status === 'held' ? { ...s, status: 'returned', returnedAt: now } : s)),
  };
}

export function totals(payments: Payment[]): Record<StageStatus, number> {
  const sum = { held: 0, paid: 0, returned: 0 };
  for (const p of payments) for (const s of p.stages) sum[s.status] += s.cents;
  return sum;
}

export const paymentTotal = (p: Payment): number => p.stages.reduce((n, s) => n + s.cents, 0);

export interface PendingApproval {
  payment: Payment;
  stage: Stage;
}

export const pendingApprovals = (payments: Payment[]): PendingApproval[] =>
  payments.flatMap((payment) => payment.stages.filter((s) => s.status === 'held').map((stage) => ({ payment, stage })));

export interface ActivityEvent {
  kind: StageStatus;
  at: number;
  payment: Payment;
  detail: string;
  cents: number;
}

export function activityOf(payments: Payment[]): ActivityEvent[] {
  const events = payments.flatMap((payment) => {
    const list: ActivityEvent[] = [
      {
        kind: 'held',
        at: payment.createdAt,
        payment,
        detail: `Set aside for ${payment.recipient}`,
        cents: paymentTotal(payment),
      },
    ];
    for (const s of payment.stages) {
      if (s.approval) {
        list.push({
          kind: 'paid',
          at: s.approval.at,
          payment,
          detail: `${s.title}: approved by ${s.approval.by}, ${payment.recipient} paid`,
          cents: s.cents,
        });
      }
      if (s.returnedAt) {
        list.push({
          kind: 'returned',
          at: s.returnedAt,
          payment,
          detail: `${s.title}: returned to you`,
          cents: s.cents,
        });
      }
    }
    return list;
  });
  return events.sort((a, b) => b.at - a.at);
}

/** Quoted CSV. A leading = + - @ is escaped so a spreadsheet shows it as text. */
export function toCsv(events: ActivityEvent[]): string {
  const cell = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
  const rows = events.map((e) => [
    new Date(e.at).toISOString(),
    e.kind,
    e.payment.title,
    e.payment.recipient,
    e.detail,
    (e.cents / 100).toFixed(2),
  ]);
  return [['Date', 'Event', 'Payment', 'Recipient', 'Detail', 'USDC'], ...rows]
    .map((r) => r.map(cell).join(','))
    .join('\r\n');
}

const isStage = (s: unknown): s is Stage => {
  const v = s as Stage | null;
  return (
    !!v &&
    typeof v.id === 'string' &&
    typeof v.title === 'string' &&
    Number.isSafeInteger(v.cents) &&
    ['held', 'paid', 'returned'].includes(v.status)
  );
};

const isPayment = (p: unknown): p is Payment => {
  const v = p as Payment | null;
  return (
    !!v &&
    [v.id, v.title, v.recipient, v.approver].every((x) => typeof x === 'string') &&
    Number.isFinite(v.createdAt) &&
    Number.isFinite(v.refundAfter) &&
    Array.isArray(v.stages) &&
    v.stages.length > 0 &&
    v.stages.every(isStage)
  );
};

export function loadPayments(text: string | null): Payment[] {
  try {
    const data: unknown = JSON.parse(text ?? '[]');
    return Array.isArray(data) ? data.filter(isPayment) : [];
  } catch {
    return [];
  }
}

const DAY = 86_400_000;

/** A finished-looking example, so a first visit shows how the pieces fit. */
export function examplePayment(now = Date.now()): Payment {
  return createPayment(
    {
      title: 'Website redesign',
      recipient: 'Jomar Cruz',
      approver: 'Ana Reyes',
      refundAfter: now + 30 * DAY,
      stages: [
        { title: 'Page designs', cents: 40_000 },
        { title: 'Working site', cents: 60_000 },
        { title: 'Launch', cents: 20_000 },
      ],
    },
    now,
  );
}
