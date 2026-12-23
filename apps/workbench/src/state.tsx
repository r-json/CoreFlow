import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import type { ClaimDraftClient } from './auth';
import type { PresetId } from './lib/presets';
import { navigate } from './lib/router';

/** What one page hands to Verify. */
export interface VerifyDraft {
  claimJSON: string;
  signatureHex: string;
  passphrase: string;
  contractId: string;
  /** Unix seconds to verify at; empty for the current time. */
  at?: string;
  source: string;
}

/** What one page hands to Inspect. */
export interface InspectDraft {
  preimageHex: string;
  signatureHex?: string;
  passphrase?: string;
  contractId?: string;
  compareHex?: string;
  focusTab?: 'xray' | 'diff';
  source: string;
}

export interface ComposePresetRequest {
  presetId: PresetId;
  nonce: number;
}

export interface ComposeDraftRequest {
  draft: ClaimDraftClient;
  nonce: number;
}

interface Handoff {
  verifyDraft?: VerifyDraft;
  inspectDraft?: InspectDraft;
  composePreset?: ComposePresetRequest;
  composeDraft?: ComposeDraftRequest;
  inspectFocus: 'xray' | 'diff';
  setInspectFocus: (tab: 'xray' | 'diff') => void;
  openInCompose: (presetId?: PresetId) => void;
  openDraftInCompose: (draft: ClaimDraftClient) => void;
  openInVerify: (draft: VerifyDraft) => void;
  openInInspect: (draft: InspectDraft) => void;
}

const HandoffContext = createContext<Handoff | null>(null);

/**
 * Lets a page open another page with values filled in. Drafts live in
 * memory only: nothing is written to storage or sent anywhere.
 */
export function HandoffProvider({ children }: { children: ReactNode }) {
  const [verifyDraft, setVerifyDraft] = useState<VerifyDraft>();
  const [inspectDraft, setInspectDraft] = useState<InspectDraft>();
  const [composePreset, setComposePreset] = useState<ComposePresetRequest>();
  const [composeDraft, setComposeDraft] = useState<ComposeDraftRequest>();
  const [inspectFocus, setInspectFocus] = useState<'xray' | 'diff'>('xray');

  const value = useMemo<Handoff>(
    () => ({
      verifyDraft,
      inspectDraft,
      composePreset,
      composeDraft,
      inspectFocus,
      setInspectFocus,
      openInCompose: (presetId) => {
        if (presetId) {
          setComposePreset((prev) => ({ presetId, nonce: (prev?.nonce ?? 0) + 1 }));
        }
        navigate('compose');
      },
      openDraftInCompose: (draft) => {
        setComposeDraft((prev) => ({ draft, nonce: (prev?.nonce ?? 0) + 1 }));
        navigate('compose');
      },
      openInVerify: (draft) => {
        setVerifyDraft(draft);
        navigate('verify');
      },
      openInInspect: (draft) => {
        setInspectDraft(draft);
        setInspectFocus(draft.focusTab ?? (draft.compareHex ? 'diff' : 'xray'));
        navigate('inspect');
      },
    }),
    [verifyDraft, inspectDraft, composePreset, composeDraft, inspectFocus],
  );
  return <HandoffContext.Provider value={value}>{children}</HandoffContext.Provider>;
}

export function useHandoff(): Handoff {
  const value = useContext(HandoffContext);
  if (!value) throw new Error('useHandoff must be used inside HandoffProvider');
  return value;
}
