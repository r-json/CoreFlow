import { expect, test } from '@playwright/test';

test('every page tells the browser what it may load and who may frame it', async ({ request }) => {
  for (const path of ['./', './privacy.html', './terms.html']) {
    const headers = (await request.get(path)).headers();
    expect(headers['x-frame-options']).toBe('DENY');
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['strict-transport-security']).toMatch(/max-age=63072000/);
    expect(headers['cross-origin-opener-policy']).toBe('same-origin-allow-popups');
    expect(headers['permissions-policy']).toMatch(/camera=\(\).*geolocation=\(\)/);
    const policy = headers['content-security-policy'] ?? '';
    expect(policy).toMatch(/default-src 'self'/);
    expect(policy).toMatch(/frame-ancestors 'none'/);
    expect(policy).toMatch(/object-src 'none'/);
    const scripts = /script-src ([^;]+)/.exec(policy)?.[1];
    expect(scripts).toBe("'self' https://accounts.google.com/gsi/client");
  }
});

test('code placed into the page does not run', async ({ page }) => {
  await page.goto('./#/');
  await expect(page.locator('h1')).toBeVisible();
  const ran = await page.evaluate(async () => {
    const inline = document.createElement('script');
    inline.textContent = 'window.injectedInline = true';
    document.body.append(inline);
    const host = document.createElement('div');
    host.innerHTML = '<img src="data:," onerror="window.injectedHandler = true">';
    document.body.append(host);
    await new Promise((r) => setTimeout(r, 200));
    return 'injectedInline' in window || 'injectedHandler' in window;
  });
  expect(ran).toBe(false);
});

test('another site cannot show CoreFlow inside its own page', async ({ page, baseURL }) => {
  await page.route('http://other.test/', (r) =>
    r.fulfill({ contentType: 'text/html', body: `<iframe src="${baseURL}" title="framed"></iframe>` }),
  );
  await page.goto('http://other.test/');
  await page.waitForTimeout(500);
  const framed = page.frames().find((f) => f !== page.mainFrame());
  // Chrome shows its own error page in the frame instead.
  expect(framed?.url()).toBe('chrome-error://chromewebdata/');
});

test('every page works under the policy', async ({ page }) => {
  const blocked: string[] = [];
  page.on('console', (m) => {
    if (/Content Security Policy/i.test(m.text())) blocked.push(m.text());
  });
  const pages = [
    '',
    'developers',
    'programs',
    'research',
    'workspace',
    'compose',
    'verify',
    'inspect',
    'confirm',
    'report',
  ];
  for (const path of [
    ...pages,
    'vectors',
    'errors',
    'evidence',
    'brand',
    'account',
    'account/stellar',
    'account/lab',
  ]) {
    await page.goto(`./#/${path}`);
    await expect(page.locator('h1').first()).toBeVisible();
  }
  for (const path of ['./privacy.html', './terms.html']) await page.goto(path);
  expect(blocked).toEqual([]);
});
