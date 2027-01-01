import { expect, test } from '@playwright/test';

/** The server is faked here. api/__tests__/step-up.test.ts covers the real rules. */
test('confirming it is you keeps the keyboard in the dialog and gives it back after', async ({ page }) => {
  let confirmed = false;
  let exports = 0;
  await page.addInitScript(() => localStorage.setItem('coreflow-auth-hint', '1'));
  await page.route('**/api/**', async (route) => {
    const url = route.request().url();
    if (url.includes('/api/auth/session')) {
      return route.fulfill({
        json: {
          ok: true,
          authenticated: true,
          capabilities: { network: 'testnet', googleAuthConfigured: false, devAuthMode: true, sponsorConfigured: true },
          user: {
            id: 'usr_1',
            authProvider: 'google',
            email: 'dev@example.com',
            displayName: 'Dev Builder',
            experienceMode: 'guided',
            preferredPreset: 'kyc',
            tutorialCompletedAt: '2027-01-01T00:00:00.000Z',
            checklist: {},
          },
          wallets: [
            {
              id: 'wal_1',
              isPrimary: true,
              custodyMode: 'EMBEDDED_ENCRYPTED',
              canExportSecret: true,
              publicKey: 'GAAA',
              network: 'testnet',
              provisioningStatus: 'CONFIRMED',
            },
          ],
          sessions: [],
        },
      });
    }
    if (url.includes('/api/account/wallet')) {
      exports += 1;
      return confirmed
        ? route.fulfill({ json: { ok: true, publicKey: 'GAAA', secretKey: 'S-SHOWN-ONCE' } })
        : route.fulfill({ status: 403, json: { ok: false, error: { code: 'FRESH_SIGN_IN_REQUIRED', message: 'x' } } });
    }
    return route.fulfill({ json: { ok: true, drafts: [] } });
  });

  await page.goto('/#/account');
  await page.getByRole('tab', { name: 'Stellar Identity & Keys' }).click();
  await page.getByRole('checkbox').check();
  const reveal = page.getByRole('button', { name: 'Reveal My Secret Key' });
  await reveal.dblclick();

  const dialog = page.getByRole('dialog', { name: 'Confirm it’s you' });
  await expect(dialog).toBeVisible();
  expect(exports, 'a double click asks once').toBe(1);
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('Tab');
    expect(await reveal.evaluate((el) => el === document.activeElement)).toBe(false);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(reveal).toBeFocused();
  await expect(page.getByRole('alert')).toHaveCount(0);

  confirmed = true;
  await page.keyboard.press('Enter');
  await expect(page.getByText('S-SHOWN-ONCE')).toBeVisible();
});
