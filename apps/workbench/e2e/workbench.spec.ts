import { expect, test, type Page } from '@playwright/test';

/** Fail the test on any console error or uncaught exception. */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

async function noHorizontalScroll(page: Page) {
  const { scroll, client } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));
  expect(scroll, 'page must not scroll sideways').toBeLessThanOrEqual(client);
}

const ROUTES = [
  '',
  'programs',
  'programs/new',
  'confirm',
  'report',
  'research',
  'brand',
  'developers',
  'workspace',
  'compose',
  'verify',
  'inspect',
  'vectors',
  'errors',
  'evidence',
  'account',
];

test('every page renders without console errors or sideways scrolling', async ({ page }) => {
  const errors = watchErrors(page);
  for (const r of ROUTES) {
    await page.goto(`./#/${r}`);
    await expect(page.locator('h1')).toBeVisible();
    await noHorizontalScroll(page);
  }
  expect(errors).toEqual([]);
});

test('set money aside, confirm people, see them paid once and check a proof', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./#/');
  await expect(page.getByRole('heading', { level: 1, name: 'Let your contract trust the real world.' })).toBeVisible();
  await page.getByRole('button', { name: 'Confirm 2 and pay 300 USDC' }).click();
  await expect(page.getByText('300 USDC waiting, 300 USDC paid')).toBeVisible();

  await page.getByRole('link', { name: 'Open the example app' }).click();
  await page.getByRole('button', { name: 'Try an example' }).click();
  await page.getByRole('link', { name: 'See what San Isidro College sees' }).click();
  await page.getByRole('checkbox', { name: /Aileen Cruz/ }).check();
  await page.getByRole('button', { name: 'Confirm 1 and pay 150 USDC' }).click();
  await expect(page.getByText('Aileen Cruz was paid 150 USDC.')).toBeVisible();
  await page.getByRole('button', { name: 'Try to pay Aileen Cruz again' }).click();
  await expect(page.getByText(/Refused\. Aileen Cruz was already paid/)).toBeVisible();
  await noHorizontalScroll(page);

  await page.getByRole('link', { name: 'Open the report' }).click();
  await expect(page.getByText('1 of 4 paid')).toBeVisible();
  await page.reload();
  await page.getByText('Proof', { exact: true }).click();
  await page.getByRole('button', { name: 'Check this proof yourself' }).click();
  await expect(page.getByText('Passes every check that can run off-chain')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the name folds into the mark after scrolling, and the drawn logo ends up complete', async ({ page }) => {
  await page.goto('./#/');
  const name = page.locator('.wordmark').first();
  const open = (await name.boundingBox())!.width;
  await page.mouse.wheel(0, 900);
  await expect(name).toHaveClass(/is-folded/);
  await expect.poll(async () => (await name.boundingBox())!.width).toBeLessThan(open - 50);
  await page.goto('./#/brand');
  await expect
    .poll(() =>
      page
        .locator('.mark-draw .mark-loop')
        .first()
        .evaluate((el) => getComputedStyle(el).strokeDashoffset),
    )
    .toBe('0px');
});

test('compose catches tampering and replay', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./#/compose');
  await expect(page.getByRole('heading', { level: 1, name: 'Compose & sign' })).toBeVisible();

  await page.getByRole('button', { name: 'Tamper 1 Byte' }).click();
  await expect(page.getByText(/Byte 150 Tampered/)).toBeVisible();

  await page.getByRole('button', { name: 'Simulate Replay (1106)' }).click();
  await expect(page.getByText(/Blocked at Step 4: 1106 · ClaimAlreadyUsed/)).toBeVisible();

  await page.getByRole('button', { name: 'Verify Clean Claim' }).click();
  await expect(page.getByText('Passes the off-chain checks now')).toBeVisible();
  await noHorizontalScroll(page);
  expect(errors).toEqual([]);
});

test('compose, sign and verify a claim, then see expiry fail', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./#/compose');
  await expect(page.getByText('Passes the off-chain checks now')).toBeVisible();
  await page.getByRole('button', { name: 'Open in Verify' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Verify' })).toBeVisible();
  await expect(page.getByText('Passes every check that can run off-chain')).toBeVisible();

  await page.getByLabel('Check at').selectOption('custom');
  await page.getByLabel('Unix time (seconds)').fill('18446744073709551615');
  await page.getByRole('button', { name: 'Verify', exact: true }).click();
  await expect(page.getByText('Fails at step 3: ClaimExpired')).toBeVisible();
  await expect(page.getByText(/On-chain this is error 1103/)).toBeVisible();
  expect(errors).toEqual([]);
});

test('a flipped bit breaks the signature and the diff names the field', async ({ page }) => {
  await page.goto('./#/inspect');
  await expect(page.getByText('The signature matches these bytes')).toBeVisible();
  await page.getByRole('button', { name: 'Flip one bit in the subject' }).click();
  await expect(page.getByText('The signature does not match these bytes')).toBeVisible();
  await expect(page.getByText('1 field differ')).toBeVisible();
});

test('all shared vectors pass in a real browser', async ({ page }) => {
  await page.goto('./#/vectors');
  await expect(page.getByRole('heading', { name: '16 of 16 vectors pass' })).toBeVisible();
});

test('recorded Testnet claims re-verify offline', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith('http://localhost:4173/')) requests.push(r.url());
  });
  await page.goto('./#/evidence');
  await expect(page.getByText('Rebuilt preimage is byte-identical to the recorded one')).toHaveCount(3);
  await expect(page.getByText(/Signature verifies for this contract on Testnet/)).toHaveCount(3);
  expect(requests, 'the Workbench makes no network requests').toEqual([]);
});

test('keyboard: skip link reaches the content and the error lookup works', async ({ page, isMobile }) => {
  test.skip(isMobile, 'keyboard flow checked on desktop');
  await page.goto('./#/errors');
  await expect(page.getByRole('heading', { level: 1, name: 'Error codes' })).toBeVisible();
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to content' });
  await expect(skip).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main')).toBeFocused();
  await page.getByLabel('Error text or code').fill('HostError: Error(Contract, #1106)');
  await expect(page.getByText('1106 ClaimAlreadyUsed')).toBeVisible();
});

test('sign-in, the tutorial and the post-quantum lab work, and dialogs give the keyboard back', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./#/');
  const opener = page.getByRole('button', { name: 'Sign in' });
  await opener.click();
  const signIn = page.getByRole('dialog', { name: 'Sign in to CoreFlow' });
  await expect(signIn.getByRole('button', { name: 'Continue with Varial' })).toBeVisible();
  await expect(signIn.getByText(/It cannot move funds/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(signIn).toBeHidden();
  await expect(opener).toBeFocused();

  await page.goto('./#/compose');
  await page.keyboard.press('Control+k');
  await page.getByRole('textbox', { name: 'Search commands' }).fill('tutorial');
  await page.keyboard.press('Enter');
  const tutorial = page.getByRole('dialog', { name: 'Tutorial' });
  await expect(tutorial.getByRole('heading', { name: 'What CoreFlow does' })).toBeVisible();
  await tutorial.getByRole('button', { name: 'Next' }).click();
  await expect(tutorial.getByRole('heading', { name: 'Pick an example' })).toBeVisible();
  await expect(tutorial.getByRole('button', { name: 'Next' })).toBeFocused();
  await tutorial.getByRole('button', { name: 'Close' }).click();
  await expect(tutorial).toBeHidden();

  await page.goto('./#/account');
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  await page.getByRole('link', { name: 'Post-quantum lab' }).click();
  await expect(page.getByRole('link', { name: 'Post-quantum lab' })).toBeInViewport({ ratio: 0.9 });
  await page.getByRole('button', { name: 'Create a key and test it' }).click();
  for (const result of ['Valid signature accepted', 'Changed message refused', 'Different context refused']) {
    await expect(page.getByText(result)).toBeVisible();
  }
  await noHorizontalScroll(page);
  expect(errors).toEqual([]);
});

test('desktop 1280px and 1440px viewports have zero horizontal scroll', async ({ page, isMobile }) => {
  test.skip(isMobile, 'desktop viewport audit');
  const errors = watchErrors(page);
  for (const width of [1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const r of ['', 'programs', 'research', 'developers', 'workspace', 'compose', 'inspect', 'account']) {
      await page.goto(`./#/${r}`);
      await expect(page.locator('h1')).toBeVisible();
      await noHorizontalScroll(page);
    }
  }
  expect(errors).toEqual([]);
});

test('command palette keyboard shortcut and prefers-reduced-motion work cleanly without console errors', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'desktop keyboard shortcut & reduced-motion audit');
  const errors = watchErrors(page);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./#/');
  await expect(page.locator('h1')).toBeVisible();

  await page.keyboard.press('Control+k');
  const search = page.getByRole('textbox', { name: 'Search commands' });
  await expect(search).toBeVisible();
  await search.fill('Webhook Settlement');
  await page.keyboard.press('Enter');

  await expect(page.getByRole('heading', { level: 1, name: 'Compose & sign' })).toBeVisible();
  await expect(page.getByLabel('Claim type name')).toHaveValue('payments.settlement.v1');

  // Verify reduced-motion routes stay completely visible and scroll-clean
  for (const r of ['workspace', 'account', 'inspect']) {
    await page.goto(`./#/${r}`);
    await expect(page.locator('h1')).toBeVisible();
    await noHorizontalScroll(page);
  }
  expect(errors).toEqual([]);
});

test('the dark theme is there at once for people who ask for less motion', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await page.goto('./#/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const colour = await page.locator('h1').evaluate((el) => getComputedStyle(el).color);
  expect(colour).toBe('rgb(245, 245, 247)');
});

test('visitors can try to fool the contract with the keyboard', async ({ page }) => {
  await page.goto('./#/');
  const contract = page.getByRole('region', { name: 'What your contract answers' });
  await expect(contract.getByRole('status')).toContainText('Accepted');
  await contract.getByRole('button', { name: 'Use it again' }).focus();
  await page.keyboard.press('Enter');
  await expect(contract.getByRole('status')).toContainText('1106 ClaimAlreadyUsed');
  await noHorizontalScroll(page);
});
