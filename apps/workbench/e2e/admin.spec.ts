import { expect, test, type Page } from '@playwright/test';

/** The server is faked here. api/__tests__/admin-api.test.ts covers the real rules. */
const account = (n: number, over: Record<string, unknown> = {}) => ({
  id: `usr_${String(n).padStart(24, '0')}`,
  email: `p•••@example${n}.com`,
  authProvider: n % 2 ? 'google' : 'varial',
  role: 'USER',
  status: 'ACTIVE',
  statusChangedAt: null,
  createdAt: '2027-01-01T10:00:00.000Z',
  isYou: false,
  wallet: {
    publicKey: 'GDW6Q7HENV4FLSSMAYMTTUKCH4W2QP3KBHGFVEOZ4AVTHOJGMGBDD3OJ',
    network: 'testnet',
    provisioningStatus: 'CONFIRMED',
    provisioningError: null,
    explorerUrl: 'https://stellar.expert/explorer/testnet/tx/abc',
    canRetry: false,
  },
  ...over,
});

const PEOPLE = [
  account(1, { role: 'ADMIN', isYou: true }),
  account(2, {
    wallet: {
      ...account(2).wallet,
      provisioningStatus: 'FAILED_RETRYABLE',
      provisioningError: 'New Stellar accounts are paused for now.',
      canRetry: true,
    },
  }),
  account(3, { status: 'SUSPENDED', statusChangedAt: '2027-01-01T11:00:00.000Z', statusReason: 'Automated sign-ups' }),
  account(4, { role: 'AUDITOR' }),
];

async function signInAsAdmin(page: Page) {
  await page.addInitScript(() => localStorage.setItem('coreflow-auth-hint', '1'));
  await page.route('**/api/**', async (route) => {
    const url = route.request().url();
    if (url.includes('/auth/session')) {
      return route.fulfill({
        json: {
          ok: true,
          authenticated: true,
          capabilities: { network: 'testnet' },
          user: {
            id: 'usr_1',
            authProvider: 'google',
            displayName: 'Dev Builder',
            experienceMode: 'guided',
            tutorialCompletedAt: '2027-01-01T00:00:00.000Z',
            checklist: {},
          },
          permissions: [
            'overview:read',
            'users:read',
            'audit:read',
            'proof:export',
            'users:reveal_pii',
            'users:retry_provisioning',
            'users:set_status',
            'users:set_role',
            'sponsorship:pause',
          ],
          wallets: [],
          sessions: [],
        },
      });
    }
    if (url.includes('/admin/overview')) {
      return route.fulfill({
        json: {
          ok: true,
          network: 'testnet',
          accounts: { total: 128, confirmed: 126, needsAttention: 1, suspended: 1, admins: 1 },
          sponsorship: { paused: false, last24h: { used: 46, max: 200, walletUsed: 11, walletMax: 100 } },
          treasury: {
            state: 'ok',
            spendableXlm: '9871',
            checkedAt: '2027-01-01T10:00:00.000Z',
            publicKey: 'GD4WYBFGOMLYSNU5DNSJOACXCXHQG42QAMEEHSMDZF4IIMFLETRXI4HS',
            floorXlm: 25,
          },
          setup: { walletKey: 'derived', sessionSecret: 'dedicated', sponsorKey: 'stored', earlierWalletKeys: 0 },
        },
      });
    }
    if (url.includes('/admin/users')) return route.fulfill({ json: { ok: true, accounts: PEOPLE, nextCursor: null } });
    if (url.includes('/admin/audit')) {
      const person = (label: string) => ({ label });
      const event = (seq: number, action: string, metadata: Record<string, unknown>, target = true) => ({
        seq,
        occurredAt: '2027-01-01T10:00:00.000Z',
        action,
        outcome: 'ALLOWED',
        actor: person('p•••@example1.com'),
        target: target ? person('p•••@example3.com') : null,
        metadata,
      });
      return route.fulfill({
        json: {
          ok: true,
          events: [
            event(4, 'account.status_changed', { from: 'ACTIVE', to: 'SUSPENDED' }),
            event(3, 'account.email_revealed', {}),
            event(2, 'sponsorship.resumed', { network: 'testnet' }, false),
            event(1, 'admin.bootstrapped', {}),
          ],
          nextCursor: null,
          log: { intact: true, count: 4, lastHash: '5e1c'.repeat(16) },
        },
      });
    }
    return route.fulfill({ json: { ok: true, drafts: [] } });
  });
}

const PAGES = [
  ['#/admin', 'Overview'],
  ['#/admin/accounts', 'Accounts'],
  ['#/admin/audit', 'Security log'],
] as const;

for (const theme of ['light', 'dark'] as const) {
  for (const width of [1280, 360]) {
    test(`admin pages fit at ${width}px in ${theme}`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await page.addInitScript((t) => localStorage.setItem('coreflow-workbench-theme', t), theme);
      await signInAsAdmin(page);
      for (const [hash, title] of PAGES) {
        await page.goto(`/${hash}`);
        await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
        await expect(page.getByText('Testnet, unaudited')).toBeVisible();
        if (title === 'Accounts') {
          await page.getByRole('button', { name: /example2/ }).click();
          await expect(page.getByRole('button', { name: 'Try set-up again' })).toBeVisible();
        }
        await expect(page.getByRole('status')).toHaveCount(0);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow, `${title} scrolls sideways`).toBeLessThanOrEqual(0);
        await info.attach(title, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
      }
    });
  }
}

test('suspending works from the keyboard, and Cancel comes first', async ({ page }) => {
  await signInAsAdmin(page);
  await page.goto('/#/admin/accounts');
  const row = page.getByRole('button', { name: /example4/ });
  await row.focus();
  await page.keyboard.press('Enter');
  await expect(row).toHaveAttribute('aria-expanded', 'true');
  const suspend = page.getByRole('button', { name: 'Suspend account' });
  await suspend.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: /^Suspend / });
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(suspend).toBeFocused();
});

test('a page file that is gone asks for a reload instead of blanking the site', async ({ page }) => {
  await signInAsAdmin(page);
  await page.route('**/assets/Admin-*.js', (route) => route.fulfill({ status: 404 }));
  await page.goto('/#/admin');
  await expect(page.getByRole('heading', { name: 'This page did not load' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reload' })).toBeVisible();
});
