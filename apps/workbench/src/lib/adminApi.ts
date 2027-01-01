import { useEffect, useRef, useState } from 'react';
import { safeJsonFetch, type ApiReply } from '../auth';

export type AdminRole = 'USER' | 'AUDITOR' | 'ADMIN';

export interface AdminAccount {
  id: string;
  /** Masked by the server. */
  email: string | null;
  authProvider: 'google' | 'varial';
  role: AdminRole;
  status: 'ACTIVE' | 'SUSPENDED';
  statusChangedAt: string | null;
  /** Sent to admins only. */
  statusReason?: string | null;
  createdAt: string;
  isYou: boolean;
  wallet: {
    publicKey: string;
    network: string;
    provisioningStatus: 'PENDING' | 'SUBMITTED' | 'CONFIRMED' | 'FAILED_RETRYABLE' | 'EXTERNAL';
    provisioningError: string | null;
    explorerUrl: string | null;
    canRetry: boolean;
  } | null;
}

export interface AdminOverview {
  network: string;
  accounts: { total: number; confirmed: number; needsAttention: number; suspended: number; admins: number };
  sponsorship: { paused: boolean; last24h: { used: number; max: number; walletUsed: number; walletMax: number } };
  treasury: {
    state: 'ok' | 'low' | 'paused';
    spendableXlm: string;
    checkedAt: string;
    publicKey: string | null;
    floorXlm: number;
  } | null;
  setup: {
    walletKey: 'dedicated' | 'derived' | 'none';
    sessionSecret: 'dedicated' | 'derived' | 'none';
    sponsorKey: 'dedicated' | 'stored' | 'none';
    earlierWalletKeys: number;
  };
}

interface LogPerson {
  /** Null when the account has been deleted. */
  label: string | null;
}

export interface SecurityEvent {
  seq: number;
  occurredAt: string;
  action: string;
  outcome: string;
  actor: LogPerson | null;
  target: LogPerson | null;
  metadata: Record<string, unknown>;
}

export type LogCheck = { intact: true; count: number; lastHash: string | null } | { intact: false; brokenAt: number };

export type Problem = { kind: 'signed_out' | 'failed'; message: string };
type Result<T> = { ok: true; data: T } | { ok: false; problem: Problem };

export async function adminFetch<T>(path: string, body?: Record<string, unknown>): Promise<Result<T>> {
  const res = await safeJsonFetch<ApiReply & T>(
    `/api/admin/${path}`,
    body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
  );
  if (res.ok && res.data) return { ok: true, data: res.data };
  return {
    ok: false,
    problem:
      res.status === 401
        ? { kind: 'signed_out', message: 'Your session has ended. Sign in again to continue.' }
        : { kind: 'failed', message: res.data?.error?.message ?? 'CoreFlow could not be reached.' },
  };
}

export interface Pages<T, P> {
  /** Null until the first page arrives. */
  items: T[] | null;
  /** The first page as it was sent, for anything that comes with the list. */
  first: P | null;
  hasMore: boolean;
  busy: boolean;
  problem: Problem | null;
  loadMore: () => void;
  reload: () => void;
  replace: (match: (item: T) => boolean, next: T) => void;
}

/** Loads a list page by page, and starts again when `key` changes. A late reply to an older request is ignored. */
export function usePages<T, P extends { nextCursor: string | null }>(
  key: string,
  load: (cursor: string | null) => Promise<Result<P>>,
  itemsOf: (page: P) => T[],
): Pages<T, P> {
  const [state, setState] = useState<{
    items: T[] | null;
    first: P | null;
    cursor: string | null;
    busy: boolean;
    problem: Problem | null;
  }>({ items: null, first: null, cursor: null, busy: true, problem: null });
  const latest = useRef(0);

  async function fetchPage(cursor: string | null) {
    const mine = ++latest.current;
    setState((s) => (cursor ? { ...s, busy: true, problem: null } : { ...s, items: null, busy: true, problem: null }));
    const res = await load(cursor);
    if (mine !== latest.current) return;
    setState((s) =>
      res.ok
        ? {
            items: cursor ? [...(s.items ?? []), ...itemsOf(res.data)] : itemsOf(res.data),
            first: cursor ? s.first : res.data,
            cursor: res.data.nextCursor,
            busy: false,
            problem: null,
          }
        : { ...s, busy: false, problem: res.problem },
    );
  }

  useEffect(() => {
    void fetchPage(null);
    return () => {
      latest.current++;
    };
    // `load` is a new function on every render; `key` says when it asks for something else.
  }, [key]);

  return {
    items: state.items,
    first: state.first,
    hasMore: state.cursor !== null,
    busy: state.busy,
    problem: state.problem,
    loadMore: () => void fetchPage(state.cursor),
    reload: () => void fetchPage(null),
    replace: (match, next) => setState((s) => ({ ...s, items: s.items?.map((i) => (match(i) ? next : i)) ?? null })),
  };
}
