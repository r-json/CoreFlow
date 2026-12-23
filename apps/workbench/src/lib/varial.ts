import { isConnected, requestAccess, signMessage } from '@stellar/varial-sdk';

export interface VarialConnectResult {
  ok: boolean;
  address?: string;
  notInstalled?: boolean;
  error?: string;
}

export interface VarialSignResult {
  ok: boolean;
  signedMessageBase64?: string;
  signerAddress?: string;
  error?: string;
}

function normalizeSignedMessage(raw: string | Uint8Array | Buffer | null): string | null {
  if (!raw) return null;
  if (typeof raw === 'string') return raw.trim();
  const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

/**
 * Checks for the official Stellar Varial extension (formerly Freighter) and requests public key access.
 * Never requests private keys or balance-moving transaction signatures.
 */
export async function connectVarialWallet(): Promise<VarialConnectResult> {
  try {
    const conn = await isConnected();
    if (!conn.isConnected) {
      return {
        ok: false,
        notInstalled: true,
        error: 'Varial wallet extension was not detected in this browser.',
      };
    }

    const access = await requestAccess();
    if (access.error) {
      return {
        ok: false,
        error: access.error.message || 'Varial access request was declined.',
      };
    }
    if (!access.address) {
      return {
        ok: false,
        error: 'Varial did not return a public Stellar address.',
      };
    }

    return { ok: true, address: access.address };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to connect to Varial wallet.',
    };
  }
}

/**
 * Signs a server-issued SEP-53 authentication challenge using Varial (`@stellar/varial-sdk`).
 * Signing a SEP-53 message proves key ownership off-chain and cannot move funds or spend XLM.
 */
export async function signVarialSep53Challenge(message: string, address: string): Promise<VarialSignResult> {
  try {
    const res = await signMessage(message, { address });
    if (res.error) {
      return {
        ok: false,
        error: res.error.message || 'Message signing was declined in Varial.',
      };
    }
    const base64 = normalizeSignedMessage(res.signedMessage);
    if (!base64) {
      return { ok: false, error: 'Varial did not return a signature.' };
    }
    return {
      ok: true,
      signedMessageBase64: base64,
      signerAddress: res.signerAddress || address,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to sign SEP-53 challenge with Varial.',
    };
  }
}
