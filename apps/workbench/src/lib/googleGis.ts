interface GoogleAccountsId {
  initialize: (options: {
    client_id: string;
    nonce?: string;
    ux_mode?: 'popup' | 'redirect';
    callback: (response: { credential?: string; select_by?: string }) => void;
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: {
      type?: 'standard' | 'icon';
      theme?: 'outline' | 'filled_blue' | 'filled_black';
      size?: 'large' | 'medium' | 'small';
      text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
      shape?: 'rectangular' | 'pill' | 'circle' | 'square';
      width?: number;
    },
  ) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleAccountsId;
      };
    };
  }
}

let scriptLoadPromise: Promise<GoogleAccountsId> | null = null;

/**
 * Lazy-loads Google Identity Services (GIS) strictly on demand when the user opens
 * the Sign-In modal on a GIS-enabled deployment. Never loaded at initial page boot
 * so Offline Evidence (/#/evidence) stays 100% zero-external-network-calls.
 */
export function loadGoogleIdentityServices(): Promise<GoogleAccountsId> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Google Identity Services requires a browser environment.'));
  }
  if (window.google?.accounts?.id) {
    return Promise.resolve(window.google.accounts.id);
  }
  if (scriptLoadPromise) {
    return scriptLoadPromise;
  }

  scriptLoadPromise = new Promise<GoogleAccountsId>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-coreflow-gis="1"]');
    if (existing) {
      existing.addEventListener('load', () => {
        if (window.google?.accounts?.id) resolve(window.google.accounts.id);
        else reject(new Error('Google Identity Services loaded without accounts.id API.'));
      });
      existing.addEventListener('error', () => {
        scriptLoadPromise = null;
        reject(new Error('Could not load Google Sign-In script. Check your network connection or content blocker.'));
      });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.dataset.coreflowGis = '1';
    script.onload = () => {
      if (window.google?.accounts?.id) {
        resolve(window.google.accounts.id);
      } else {
        scriptLoadPromise = null;
        reject(new Error('Google Identity Services loaded without accounts.id API.'));
      }
    };
    script.onerror = () => {
      scriptLoadPromise = null;
      reject(new Error('Could not load Google Sign-In script. Check your network connection or content blocker.'));
    };
    document.head.appendChild(script);
  });

  return scriptLoadPromise;
}
