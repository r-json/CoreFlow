import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { hashQueryParams, navigate, routeFromHash } from './lib/router';
import { connectVarialWallet, signVarialSep53Challenge } from './lib/varial';

export type AuthProviderKind = 'google' | 'varial';
export type ExperienceMode = 'guided' | 'pro';
export type ScenarioPreset = 'kyc' | 'settlement' | 'quote';

export interface ChecklistState {
  accountConnected: boolean;
  viewedReceipt: boolean;
  triedGuidedCompose: boolean;
  ranAttackSim: boolean;
  savedDraft: boolean;
  exploredPq: boolean;
}

export interface PlatformUserClient {
  id: string;
  authProvider: AuthProviderKind;
  email: string | null;
  emailDomain: string | null;
  emailVerified: boolean;
  primaryStellarAddress: string | null;
  displayName: string;
  handle: string | null;
  avatarUrl: string | null;
  bio: string | null;
  experienceMode: ExperienceMode;
  preferredPreset: ScenarioPreset;
  tutorialStep: number;
  tutorialCompletedAt: string | null;
  checklist: ChecklistState;
  createdAt: string;
  updatedAt: string;
}

export interface PlatformWalletClient {
  id: string;
  accountType: 'CLASSIC_G' | 'SOROBAN_SMART_C';
  keyScheme: 'ED25519' | 'ML_DSA_65' | 'ML_DSA_87' | 'HYBRID_ED25519_ML_DSA';
  custodyMode: 'EMBEDDED_ENCRYPTED' | 'VARIAL_SELF_CUSTODY' | 'EXTERNAL_LINKED' | 'CLIENT_SANDBOX_PQ';
  publicKey: string;
  publicKeyHash: string;
  mlDsaContext: string | null;
  pqLifecycleState: 'CLASSIC_ONLY' | 'PQ_SIGNER_ADDED' | 'PQ_TESTED' | 'PQ_ENFORCED';
  network: string;
  provisioningStatus: 'PENDING' | 'SUBMITTED' | 'CONFIRMED' | 'FAILED_RETRYABLE' | 'EXTERNAL';
  signupTxHash: string | null;
  signupLedger: number | null;
  commitmentHash: string | null;
  explorerUrl: string | null;
  accountExplorerUrl: string;
  sponsorPublicKey: string | null;
  provisioningError: string | null;
  canExportSecret: boolean;
  isPrimary: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ActiveSessionClient {
  id: string;
  userAgent: string;
  ipPrefix: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export interface ClaimDraftClient {
  id: string;
  title: string;
  scenarioPreset: string | null;
  claimTypeName: string;
  subject: string;
  payload: string;
  payloadEncoding: 'raw' | 'xdr';
  replayMode: 'unique-id' | 'sequence';
  contractId: string;
  network: string;
  lifetimeSeconds: number;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthCapabilities {
  network: 'testnet' | 'mainnet';
  googleAuthConfigured: boolean;
  googleAuthMode?: 'pkce' | 'gis' | 'disabled';
  googleClientId?: string | null;
  devAuthMode: boolean;
  sponsorConfigured: boolean;
}

export interface AccountPatchInput {
  displayName?: string;
  handle?: string | null;
  bio?: string | null;
  experienceMode?: ExperienceMode;
  preferredPreset?: ScenarioPreset;
  tutorialStep?: number;
  tutorialCompleted?: boolean;
  checklistPatch?: Partial<Omit<ChecklistState, 'accountConnected'>>;
  unlinkExternalWalletId?: string;
}

export interface CreateDraftInput {
  title: string;
  scenarioPreset?: ScenarioPreset | null;
  claimTypeName: string;
  subject: string;
  payload: string;
  payloadEncoding: 'raw' | 'xdr';
  replayMode: 'unique-id' | 'sequence';
  contractId: string;
  network: 'testnet' | 'mainnet' | 'futurenet' | 'custom';
  lifetimeSeconds: number;
  notes?: string | null;
}

const DEFAULT_GUEST_CHECKLIST: ChecklistState = {
  accountConnected: false,
  viewedReceipt: false,
  triedGuidedCompose: false,
  ranAttackSim: false,
  savedDraft: false,
  exploredPq: false,
};

const STORAGE_MODE_KEY = 'coreflow-experience-mode';
const STORAGE_CHECKLIST_KEY = 'coreflow-guest-checklist';
const STORAGE_TUTORIAL_DONE_KEY = 'coreflow-tutorial-done';
const STORAGE_AUTH_HINT_KEY = 'coreflow-auth-hint';

function shouldProbeSessionApi(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof navigator !== 'undefined' && /HappyDOM|jsdom/i.test(navigator.userAgent)) return false;

  const currentRoute = routeFromHash(window.location.hash);
  const params = hashQueryParams();
  let hasAuthHint = false;
  try {
    hasAuthHint = localStorage.getItem(STORAGE_AUTH_HINT_KEY) === '1';
  } catch {
    hasAuthHint = false;
  }

  // Strictly preserve zero-network-calls on Offline Evidence & Vectors unless already signed in
  if ((currentRoute === 'evidence' || currentRoute === 'vectors') && !hasAuthHint) {
    return false;
  }

  // Always probe on OAuth redirect (?welcome=1) or when user previously initiated sign-in
  if (params.get('welcome') === '1' || hasAuthHint) {
    return true;
  }

  // Always probe on production / Vercel preview deployments (non-localhost)
  const host = window.location.hostname;
  if (host !== 'localhost' && host !== '127.0.0.1') {
    return true;
  }

  // On localhost, probe only when API proxy is explicitly enabled (e.g. local full-stack dev)
  return import.meta.env.VITE_API_ENABLED === '1';
}

function readStoredMode(): ExperienceMode {
  try {
    const v = localStorage.getItem(STORAGE_MODE_KEY);
    return v === 'pro' ? 'pro' : 'guided';
  } catch {
    return 'guided';
  }
}

function readStoredChecklist(): ChecklistState {
  try {
    const raw = localStorage.getItem(STORAGE_CHECKLIST_KEY);
    if (!raw) return DEFAULT_GUEST_CHECKLIST;
    return { ...DEFAULT_GUEST_CHECKLIST, ...(JSON.parse(raw) as Partial<ChecklistState>) };
  } catch {
    return DEFAULT_GUEST_CHECKLIST;
  }
}

interface AuthContextValue {
  authenticated: boolean;
  loading: boolean;
  apiAvailable: boolean;
  user: PlatformUserClient | null;
  /** What the server lets this person do beyond their own account. Only decides what is shown. */
  permissions: string[];
  wallets: PlatformWalletClient[];
  primaryWallet: PlatformWalletClient | null;
  pqWallet: PlatformWalletClient | null;
  sessions: ActiveSessionClient[];
  drafts: ClaimDraftClient[];
  capabilities: AuthCapabilities;
  authError: string | null;
  experienceMode: ExperienceMode;
  setExperienceMode: (mode: ExperienceMode) => void;
  checklist: ChecklistState;
  markChecklist: (key: keyof Omit<ChecklistState, 'accountConnected'>) => void;
  signInModalOpen: boolean;
  openSignInModal: () => void;
  closeSignInModal: () => void;
  tutorialOpen: boolean;
  tutorialStep: number;
  openTutorial: (step?: number) => void;
  closeTutorial: () => void;
  setTutorialStep: (step: number) => void;
  completeTutorial: () => void;
  signInWithGoogle: (returnTo?: string) => void;
  completeGoogleGisLogin: (credential: string, returnTo?: string) => Promise<{ ok: boolean; error?: string }>;
  signInWithVarial: () => Promise<{ ok: boolean; notInstalled?: boolean; error?: string }>;
  /** Sends an admin action, and asks for a fresh sign-in first if the server wants one. */
  sendAdminAction: <T>(
    resource: 'users' | 'sponsorship',
    body: Record<string, unknown>,
    reason: string,
  ) => Promise<{ ok: boolean; cancelled?: boolean; data?: T; error?: string }>;
  /** Why the person is being asked to sign in again, or null when they are not. */
  stepUpReason: string | null;
  finishStepUp: (confirmed: boolean) => void;
  confirmWithGoogle: (credential: string) => Promise<{ ok: boolean; error?: string }>;
  confirmWithVarial: () => Promise<{ ok: boolean; error?: string }>;
  linkVarialWallet: () => Promise<{ ok: boolean; alreadyLinked?: boolean; error?: string }>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  refreshDrafts: () => Promise<void>;
  updateAccount: (patch: AccountPatchInput) => Promise<{ ok: boolean; error?: string }>;
  deleteAccount: () => Promise<{ ok: boolean; cancelled?: boolean; notice?: string; error?: string }>;
  exportSecretKey: () => Promise<{
    ok: boolean;
    /** They closed the "Confirm it's you" dialog, which is not an error. */
    cancelled?: boolean;
    publicKey?: string;
    secretKey?: string;
    warning?: string;
    error?: string;
  }>;
  /** `ready` is false when it was tried again and the account is still not set up. */
  retrySponsor: () => Promise<{ ok: boolean; ready?: boolean; error?: string }>;
  registerPqPreview: (input: {
    keyScheme: 'ML_DSA_65' | 'ML_DSA_87';
    publicKeyHash: string;
    mlDsaContext: string;
    testedSignatureInBrowser: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  revokeOtherSessions: () => Promise<{ ok: boolean; revokedCount?: number; error?: string }>;
  createDraft: (input: CreateDraftInput) => Promise<{ ok: boolean; draft?: ClaimDraftClient; error?: string }>;
  updateDraft: (
    id: string,
    patch: { title?: string; notes?: string | null },
  ) => Promise<{ ok: boolean; error?: string }>;
  deleteDraft: (id: string) => Promise<{ ok: boolean; error?: string }>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const DEFAULT_CAPABILITIES: AuthCapabilities = {
  network: 'testnet',
  googleAuthConfigured: false,
  googleAuthMode: 'disabled',
  googleClientId: null,
  devAuthMode: false,
  sponsorConfigured: false,
};

export async function safeJsonFetch<T>(
  url: string,
  init?: RequestInit,
): Promise<{ ok: boolean; status: number; data?: T }> {
  try {
    const res = await fetch(url, { credentials: 'same-origin', ...init });
    const ct = res.headers.get('content-type') ?? '';
    if (!ct.includes('application/json')) {
      return { ok: false, status: res.status };
    }
    const data = (await res.json()) as T;
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0 };
  }
}

export interface ApiReply {
  ok: boolean;
  error?: { code?: string; message?: string };
}

/** Asks Varial to sign a one-time message from our server and sends the signature back. */
async function proveVarialAddress<T extends ApiReply>(
  purpose: 'login' | 'step_up' | 'link_address',
): Promise<{ ok: true; data?: T } | { ok: false; notInstalled?: boolean; error?: string }> {
  const post = <R extends ApiReply>(body: unknown) =>
    safeJsonFetch<R>('/api/auth/varial', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

  const conn = await connectVarialWallet();
  if (!conn.ok || !conn.address) return { ok: false, notInstalled: conn.notInstalled, error: conn.error };

  const challenge = await post<ApiReply & { challengeId?: string; message?: string }>({
    action: 'challenge',
    address: conn.address,
    purpose,
  });
  if (!challenge.ok || !challenge.data?.challengeId || !challenge.data.message) {
    return {
      ok: false,
      error: challenge.data?.error?.message ?? 'Could not request a SEP-53 authentication challenge from the server.',
    };
  }

  const signed = await signVarialSep53Challenge(challenge.data.message, conn.address);
  if (!signed.ok || !signed.signedMessageBase64) {
    return { ok: false, error: signed.error ?? 'Varial message signing was cancelled.' };
  }

  const verified = await post<T>({
    action: 'verify',
    address: conn.address,
    challengeId: challenge.data.challengeId,
    signedMessage: signed.signedMessageBase64,
  });
  return verified.ok
    ? { ok: true, data: verified.data }
    : { ok: false, error: verified.data?.error?.message ?? 'SEP-53 signature verification failed.' };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authenticated, setAuthenticated] = useState(false);
  const [loading, setLoading] = useState(shouldProbeSessionApi);
  const [apiAvailable, setApiAvailable] = useState(false);
  const [user, setUser] = useState<PlatformUserClient | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [wallets, setWallets] = useState<PlatformWalletClient[]>([]);
  const [sessions, setSessions] = useState<ActiveSessionClient[]>([]);
  const [drafts, setDrafts] = useState<ClaimDraftClient[]>([]);
  const [capabilities, setCapabilities] = useState<AuthCapabilities>(DEFAULT_CAPABILITIES);
  const [authError, setAuthError] = useState<string | null>(null);

  const [guestMode, setGuestMode] = useState<ExperienceMode>(readStoredMode);
  const [guestChecklist, setGuestChecklist] = useState<ChecklistState>(readStoredChecklist);
  const [signInModalOpen, setSignInModalOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [tutorialStep, setTutorialStepState] = useState(0);

  const refreshDrafts = useCallback(async () => {
    const res = await safeJsonFetch<{ ok: boolean; drafts?: ClaimDraftClient[] }>('/api/drafts');
    if (res.ok && res.data?.drafts) {
      setDrafts(res.data.drafts);
    }
  }, []);

  const loadSession = useCallback(async () => {
    setLoading(true);
    const res = await safeJsonFetch<{
      ok: boolean;
      authenticated: boolean;
      capabilities?: AuthCapabilities;
      user?: PlatformUserClient;
      permissions?: string[];
      wallets?: PlatformWalletClient[];
      sessions?: ActiveSessionClient[];
    }>('/api/auth/session');

    if (res.data?.capabilities) {
      setCapabilities(res.data.capabilities);
      setApiAvailable(true);
    }

    if (res.ok && res.data?.authenticated && res.data.user) {
      setAuthenticated(true);
      setUser(res.data.user);
      setPermissions(res.data.permissions ?? []);
      setWallets(res.data.wallets ?? []);
      setSessions(res.data.sessions ?? []);
      setApiAvailable(true);
      await refreshDrafts();
    } else {
      setAuthenticated(false);
      setUser(null);
      setPermissions([]);
      setWallets([]);
      setSessions([]);
      setDrafts([]);
    }
    setLoading(false);
  }, [refreshDrafts]);
  const refreshSession = useCallback(() => loadSession(), [loadSession]);

  useEffect(() => {
    // Check query param for OAuth errors on landing
    const params = hashQueryParams();
    const err = params.get('authError');
    if (err) {
      setAuthError(
        err === 'invalid_oauth_state'
          ? 'Sign-in session expired. Please click Continue with Google again.'
          : err === 'email_already_registered'
            ? 'This email already belongs to another CoreFlow account. Use the Google account you signed up with.'
            : err === 'account_suspended'
              ? 'This account is suspended.'
              : err === 'rate_limited'
                ? 'Too many attempts. Please wait a minute and try again.'
                : 'Google Sign-In could not complete. Please try again.',
      );
    }
    if (params.get('signin') === 'google') {
      setSignInModalOpen(true);
    }

    // Probe same-origin session API only when API backend is active (deployed host,
    // explicit VITE_API_ENABLED=1, or after OAuth redirect), preserving zero-network-call
    // offline mode on static previews and /#/evidence.
    if (!shouldProbeSessionApi()) {
      setLoading(false);
      return;
    }

    void refreshSession();
  }, [refreshSession]);

  const experienceMode: ExperienceMode = user?.experienceMode ?? guestMode;
  const checklist: ChecklistState = user?.checklist ?? guestChecklist;

  const updateAccount = useCallback(
    async (patch: AccountPatchInput): Promise<{ ok: boolean; error?: string }> => {
      if (!authenticated) return { ok: false, error: 'Sign in first.' };
      const res = await safeJsonFetch<{
        ok: boolean;
        user?: PlatformUserClient;
        wallets?: PlatformWalletClient[];
        error?: { message?: string };
      }>('/api/account', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (res.ok && res.data?.user) {
        setUser(res.data.user);
        if (res.data.wallets) setWallets(res.data.wallets);
        return { ok: true };
      }
      return { ok: false, error: res.data?.error?.message ?? 'Could not update account.' };
    },
    [authenticated],
  );

  const setExperienceMode = useCallback(
    (mode: ExperienceMode) => {
      setGuestMode(mode);
      try {
        localStorage.setItem(STORAGE_MODE_KEY, mode);
      } catch {
        // Ignore storage errors in private browsing
      }
      if (authenticated) {
        setUser((prev) => (prev ? { ...prev, experienceMode: mode } : prev));
        void updateAccount({ experienceMode: mode });
      }
    },
    [authenticated, updateAccount],
  );

  const markChecklist = useCallback(
    (key: keyof Omit<ChecklistState, 'accountConnected'>) => {
      if (authenticated && user) {
        if (user.checklist[key]) return;
        setUser((prev) => (prev ? { ...prev, checklist: { ...prev.checklist, [key]: true } } : prev));
        void updateAccount({ checklistPatch: { [key]: true } });
        return;
      }
      setGuestChecklist((prev) => {
        if (prev[key]) return prev;
        const next = { ...prev, [key]: true };
        try {
          localStorage.setItem(STORAGE_CHECKLIST_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage errors
        }
        return next;
      });
    },
    [authenticated, user, updateAccount],
  );

  const openTutorial = useCallback((step = 0) => {
    setTutorialStepState(step);
    setTutorialOpen(true);
  }, []);

  const closeTutorial = useCallback(() => {
    setTutorialOpen(false);
  }, []);

  const setTutorialStep = useCallback(
    (step: number) => {
      setTutorialStepState(step);
      if (authenticated) {
        void updateAccount({ tutorialStep: step });
      }
    },
    [authenticated, updateAccount],
  );

  const completeTutorial = useCallback(() => {
    setTutorialOpen(false);
    try {
      localStorage.setItem(STORAGE_TUTORIAL_DONE_KEY, '1');
    } catch {
      // Ignore storage errors
    }
    if (authenticated) {
      void updateAccount({ tutorialStep: 5, tutorialCompleted: true });
    }
  }, [authenticated, updateAccount]);

  const openSignInModal = useCallback(() => {
    setAuthError(null);
    setSignInModalOpen(true);
  }, []);

  const closeSignInModal = useCallback(() => {
    setSignInModalOpen(false);
  }, []);

  const signInWithGoogle = useCallback(
    (returnTo = '/#/programs') => {
      setAuthError(null);
      if (capabilities.googleAuthMode === 'gis') {
        setSignInModalOpen(true);
        return;
      }
      setSignInModalOpen(false);
      try {
        localStorage.setItem(STORAGE_AUTH_HINT_KEY, '1');
      } catch {
        // Ignore storage errors
      }
      const q = new URLSearchParams({ returnTo });
      if (!capabilities.googleAuthConfigured && capabilities.devAuthMode) {
        q.set('mode', 'dev');
      }
      window.location.href = `/api/auth/google/start?${q.toString()}`;
    },
    [capabilities.devAuthMode, capabilities.googleAuthConfigured, capabilities.googleAuthMode],
  );

  const completeGoogleGisLogin = useCallback(
    async (credential: string, returnTo = '/#/programs'): Promise<{ ok: boolean; error?: string }> => {
      setAuthError(null);
      const res = await safeJsonFetch<{
        ok: boolean;
        isNewUser?: boolean;
        redirectTo?: string;
        error?: { message?: string };
      }>('/api/auth/google/callback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential, returnTo }),
      });

      if (!res.ok) {
        const message = res.data?.error?.message ?? 'Google Sign-In verification failed.';
        setAuthError(message);
        return { ok: false, error: message };
      }

      try {
        localStorage.setItem(STORAGE_AUTH_HINT_KEY, '1');
      } catch {
        // Ignore storage errors
      }

      setSignInModalOpen(false);
      await loadSession();
      navigate('programs', res.data?.isNewUser ? 'welcome=1' : undefined);
      return { ok: true };
    },
    [loadSession],
  );

  const signInWithVarial = useCallback(async (): Promise<{ ok: boolean; notInstalled?: boolean; error?: string }> => {
    setAuthError(null);
    const res = await proveVarialAddress<ApiReply & { isNewUser?: boolean }>('login');
    if (!res.ok) return res;

    try {
      localStorage.setItem(STORAGE_AUTH_HINT_KEY, '1');
    } catch {
      // Ignore storage errors
    }

    setSignInModalOpen(false);
    await loadSession();
    navigate('programs', res.data?.isNewUser ? 'welcome=1' : undefined);
    return { ok: true };
  }, [loadSession]);

  const [stepUpReason, setStepUpReason] = useState<string | null>(null);
  const stepUpDone = useRef<((confirmed: boolean) => void) | null>(null);

  const finishStepUp = useCallback((confirmed: boolean) => {
    setStepUpReason(null);
    stepUpDone.current?.(confirmed);
    stepUpDone.current = null;
  }, []);

  /** Sends a request. If the server wants a fresh sign-in first, asks for one and sends it once more. */
  const withFreshSignIn = useCallback(async <T extends ApiReply>(reason: string, url: string, init: RequestInit) => {
    const res = await safeJsonFetch<T>(url, init);
    if (res.data?.error?.code !== 'FRESH_SIGN_IN_REQUIRED') return res;
    const confirmed = await new Promise<boolean>((resolve) => {
      stepUpDone.current?.(false);
      stepUpDone.current = resolve;
      setStepUpReason(reason);
    });
    return confirmed ? safeJsonFetch<T>(url, init) : { ...res, closed: true };
  }, []);

  const sendAdminAction = useCallback(
    async <T,>(resource: 'users' | 'sponsorship', body: Record<string, unknown>, reason: string) => {
      const res = await withFreshSignIn<ApiReply & T>(reason, `/api/admin/${resource}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (res.ok && res.data) return { ok: true, data: res.data };
      if ('closed' in res) return { ok: false, cancelled: true };
      return { ok: false, error: res.data?.error?.message ?? 'CoreFlow could not be reached. Try again.' };
    },
    [withFreshSignIn],
  );

  const confirmWithGoogle = useCallback(
    async (credential: string) => {
      const res = await safeJsonFetch<ApiReply>('/api/auth/google/callback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential, purpose: 'step_up' }),
      });
      if (!res.ok) return { ok: false, error: res.data?.error?.message ?? 'Google could not confirm it is you.' };
      finishStepUp(true);
      return { ok: true };
    },
    [finishStepUp],
  );

  const confirmWithVarial = useCallback(async () => {
    const res = await proveVarialAddress('step_up');
    if (res.ok) finishStepUp(true);
    return res;
  }, [finishStepUp]);

  const linkVarialWallet = useCallback(async () => {
    const res = await proveVarialAddress<ApiReply & { alreadyLinked?: boolean }>('link_address');
    if (!res.ok) return res;
    await loadSession();
    return { ok: true, alreadyLinked: res.data?.alreadyLinked };
  }, [loadSession]);

  const logout = useCallback(async () => {
    await safeJsonFetch('/api/auth/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'logout' }),
    });
    try {
      localStorage.removeItem(STORAGE_AUTH_HINT_KEY);
    } catch {
      // Ignore storage errors
    }
    setAuthenticated(false);
    setUser(null);
    setPermissions([]);
    setWallets([]);
    setSessions([]);
    setDrafts([]);
    navigate('overview');
  }, []);

  const deleteAccount = useCallback(async () => {
    const res = await withFreshSignIn<ApiReply & { notice?: string }>(
      'Sign in again to delete your account. This cannot be undone.',
      '/api/account',
      {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmation: 'DELETE' }),
      },
    );
    if (res.ok) {
      try {
        localStorage.removeItem(STORAGE_AUTH_HINT_KEY);
      } catch {
        // Ignore storage errors
      }
      setAuthenticated(false);
      setUser(null);
      setPermissions([]);
      setWallets([]);
      setSessions([]);
      setDrafts([]);
      return { ok: true, notice: res.data?.notice };
    }
    if ('closed' in res) return { ok: false, cancelled: true };
    return { ok: false, error: res.data?.error?.message ?? 'Account deletion failed.' };
  }, [withFreshSignIn]);

  const exportSecretKey = useCallback(async () => {
    const res = await withFreshSignIn<ApiReply & { publicKey?: string; secretKey?: string; warning?: string }>(
      'Sign in again to show your secret key.',
      '/api/account/wallet',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'export_secret', acknowledgeCustodyRisk: true }),
      },
    );
    if (res.ok && res.data?.secretKey) {
      return {
        ok: true,
        publicKey: res.data.publicKey,
        secretKey: res.data.secretKey,
        warning: res.data.warning,
      };
    }
    if ('closed' in res) return { ok: false, cancelled: true };
    return { ok: false, error: res.data?.error?.message ?? 'Unable to export secret key.' };
  }, [withFreshSignIn]);

  const retrySponsor = useCallback(async () => {
    const res = await safeJsonFetch<{
      ok: boolean;
      wallet?: PlatformWalletClient;
      error?: { message?: string };
    }>('/api/account/wallet', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'retry_sponsor' }),
    });
    if (res.ok && res.data?.wallet) {
      const updated = res.data.wallet;
      setWallets((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
      return { ok: true, ready: Boolean(updated.signupTxHash) };
    }
    return { ok: false, error: res.data?.error?.message ?? 'Could not reach CoreFlow. Try again.' };
  }, []);

  const registerPqPreview = useCallback(
    async (input: {
      keyScheme: 'ML_DSA_65' | 'ML_DSA_87';
      publicKeyHash: string;
      mlDsaContext: string;
      testedSignatureInBrowser: boolean;
    }) => {
      const res = await safeJsonFetch<{
        ok: boolean;
        wallets?: PlatformWalletClient[];
        error?: { message?: string };
      }>('/api/account/wallet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'register_pq_preview', ...input }),
      });
      if (res.ok && res.data?.wallets) {
        setWallets(res.data.wallets);
        markChecklist('exploredPq');
        return { ok: true };
      }
      return { ok: false, error: res.data?.error?.message ?? 'Unable to register post-quantum preview key.' };
    },
    [markChecklist],
  );

  const revokeOtherSessions = useCallback(async () => {
    const res = await safeJsonFetch<{ ok: boolean; revokedCount?: number; error?: { message?: string } }>(
      '/api/account/wallet',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'revoke_other_sessions' }),
      },
    );
    if (res.ok) {
      await refreshSession();
      return { ok: true, revokedCount: res.data?.revokedCount ?? 0 };
    }
    return { ok: false, error: res.data?.error?.message ?? 'Unable to revoke sessions.' };
  }, [refreshSession]);

  const createDraft = useCallback(
    async (input: CreateDraftInput) => {
      const res = await safeJsonFetch<{ ok: boolean; draft?: ClaimDraftClient; error?: { message?: string } }>(
        '/api/drafts',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        },
      );
      if (res.ok && res.data?.draft) {
        setDrafts((prev) => [res.data!.draft!, ...prev]);
        markChecklist('savedDraft');
        return { ok: true, draft: res.data.draft };
      }
      return { ok: false, error: res.data?.error?.message ?? 'Unable to save draft.' };
    },
    [markChecklist],
  );

  const updateDraft = useCallback(async (id: string, patch: { title?: string; notes?: string | null }) => {
    const res = await safeJsonFetch<{ ok: boolean; draft?: ClaimDraftClient; error?: { message?: string } }>(
      '/api/drafts',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...patch }),
      },
    );
    if (res.ok && res.data?.draft) {
      setDrafts((prev) => prev.map((d) => (d.id === id ? res.data!.draft! : d)));
      return { ok: true };
    }
    return { ok: false, error: res.data?.error?.message ?? 'Unable to update draft.' };
  }, []);

  const deleteDraft = useCallback(async (id: string) => {
    const res = await safeJsonFetch<{ ok: boolean; error?: { message?: string } }>(
      `/api/drafts?id=${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    );
    if (res.ok) {
      setDrafts((prev) => prev.filter((d) => d.id !== id));
      return { ok: true };
    }
    return { ok: false, error: res.data?.error?.message ?? 'Unable to delete draft.' };
  }, []);

  const primaryWallet = useMemo(() => wallets.find((w) => w.isPrimary) ?? wallets[0] ?? null, [wallets]);
  const pqWallet = useMemo(() => wallets.find((w) => w.custodyMode === 'CLIENT_SANDBOX_PQ') ?? null, [wallets]);

  const value = useMemo<AuthContextValue>(
    () => ({
      authenticated,
      loading,
      apiAvailable,
      user,
      permissions,
      wallets,
      primaryWallet,
      pqWallet,
      sessions,
      drafts,
      capabilities,
      authError,
      experienceMode,
      setExperienceMode,
      checklist,
      markChecklist,
      signInModalOpen,
      openSignInModal,
      closeSignInModal,
      tutorialOpen,
      tutorialStep,
      openTutorial,
      closeTutorial,
      setTutorialStep,
      completeTutorial,
      signInWithGoogle,
      completeGoogleGisLogin,
      signInWithVarial,
      sendAdminAction,
      stepUpReason,
      finishStepUp,
      confirmWithGoogle,
      confirmWithVarial,
      linkVarialWallet,
      logout,
      refreshSession,
      refreshDrafts,
      updateAccount,
      deleteAccount,
      exportSecretKey,
      retrySponsor,
      registerPqPreview,
      revokeOtherSessions,
      createDraft,
      updateDraft,
      deleteDraft,
    }),
    [
      authenticated,
      loading,
      apiAvailable,
      user,
      permissions,
      wallets,
      primaryWallet,
      pqWallet,
      sessions,
      drafts,
      capabilities,
      authError,
      experienceMode,
      setExperienceMode,
      checklist,
      markChecklist,
      signInModalOpen,
      openSignInModal,
      closeSignInModal,
      tutorialOpen,
      tutorialStep,
      openTutorial,
      closeTutorial,
      setTutorialStep,
      completeTutorial,
      signInWithGoogle,
      completeGoogleGisLogin,
      signInWithVarial,
      sendAdminAction,
      stepUpReason,
      finishStepUp,
      confirmWithGoogle,
      confirmWithVarial,
      linkVarialWallet,
      logout,
      refreshSession,
      refreshDrafts,
      updateAccount,
      deleteAccount,
      exportSecretKey,
      retrySponsor,
      registerPqPreview,
      revokeOtherSessions,
      createDraft,
      updateDraft,
      deleteDraft,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
