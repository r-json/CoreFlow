import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as account from '../account/index.js';
import * as wallet from '../account/wallet.js';
import * as drafts from '../drafts/index.js';
import { createGoogleOAuthStart, pageAfterSignIn } from '../_lib/auth/google.js';
import { sanitizeWalletForClient } from '../_lib/auth/onboarding.js';
import { getPlatformConfig } from '../_lib/config.js';
import type { PlatformWallet } from '../_lib/db/schema.js';
import { SIGNUP_LIMIT_MESSAGE, SIGNUPS_PAUSED_MESSAGE, SignupUnconfirmedError } from '../_lib/stellar/treasury.js';
import { send, signUp, startPlatform } from './_harness.js';

let stop: () => Promise<void>;
let sample: PlatformWallet;
beforeAll(async () => {
  ({ stop } = await startPlatform());
  sample = (await signUp()).wallet;
});
afterAll(() => stop());

describe('messages a signed-out person can see', () => {
  it.each([
    ['account read', () => account.GET(send('GET', '/api/account'))],
    ['account update', () => account.PATCH(send('PATCH', '/api/account', { displayName: 'A' }))],
    ['account delete', () => account.DELETE(send('DELETE', '/api/account', { confirm: 'DELETE' }))],
    ['wallet', () => wallet.POST(send('POST', '/api/account/wallet', { action: 'export_secret' }))],
    ['drafts read', () => drafts.GET(send('GET', '/api/drafts'))],
    ['drafts save', () => drafts.POST(send('POST', '/api/drafts', {}))],
    ['drafts edit', () => drafts.PATCH(send('PATCH', '/api/drafts?id=x', {}))],
    ['drafts delete', () => drafts.DELETE(send('DELETE', '/api/drafts?id=x'))],
  ])('%s asks for a sign-in without naming one provider', async (_name, call) => {
    const res = await call();
    expect(res.status).toBe(401);
    const { error } = (await res.json()) as { error: { message: string } };
    expect(error.message).toMatch(/^Sign in to /);
    expect(error.message).not.toMatch(/google|varial/i);
  });
});

describe('where sign-in leads', () => {
  it('opens Programs by default and for new accounts, and respects a page on this site', () => {
    expect(pageAfterSignIn(null, false)).toBe('/#/programs');
    expect(pageAfterSignIn('/#/account', false)).toBe('/#/account');
    expect(pageAfterSignIn('/#/account', true)).toBe('/#/programs?welcome=1');
  });

  it.each(['https://evil.example', '//evil.example', '/api/account', '@evil.example', ''])('ignores %j', (to) => {
    expect(pageAfterSignIn(to, false)).toBe('/#/programs');
  });

  it('starts the Google redirect with the same default', () => {
    const { signedStateCookie } = createGoogleOAuthStart({ ...getPlatformConfig(), googleClientSecret: 'x' });
    expect(Buffer.from(signedStateCookie.split('.')[0]!, 'base64url').toString()).toContain('/#/programs');
  });
});

describe('set-up problems shown to the account owner', () => {
  const shown = (provisioningError: string | null) =>
    sanitizeWalletForClient({ ...sample, provisioningStatus: 'FAILED_RETRYABLE', provisioningError }).provisioningError;

  it.each([SIGNUP_LIMIT_MESSAGE, SIGNUPS_PAUSED_MESSAGE, new SignupUnconfirmedError().message])('keeps %j', (m) => {
    expect(shown(m)).toBe(m);
  });

  it('replaces technical details with something they can act on', () => {
    const text = shown('Stellar Horizon rejected transaction: {"transaction":"tx_bad_auth"}');
    expect(text).toMatch(/try again/i);
    expect(text).not.toMatch(/horizon|tx_|[{}]/i);
  });

  it('says nothing when nothing went wrong', () => {
    expect(shown(null)).toBeNull();
  });
});
