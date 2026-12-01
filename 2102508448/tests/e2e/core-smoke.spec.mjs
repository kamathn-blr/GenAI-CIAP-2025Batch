import { test, expect } from '@playwright/test';

const RICH_MARKDOWN_FIXTURE = [
  '# Conversion Walkthrough',
  '',
  'The function preserves **deterministic math** and *exact semantics* across types.',
  '',
  '---',
  '',
  '| Construct | Python 3 | Java 21 |',
  '| --- | --- | --- |',
  '| Function | `def add(a, b)` | `public static int add(int a, int b)` |',
  '',
  '```java',
  'public class Solution {',
  '    public static int add(int a, int b) {',
  '        return a + b;',
  '    }',
  '}',
  '```',
  '',
  '- Keeps arithmetic explicit',
  '- [safe link](https://example.org/docs) and [blocked xss](javascript:alert(1))',
  '',
  '<script>window.__xssExecuted = true;</script>',
].join('\n');

test('landing, theme, navigation, and static public routes work without browser errors', async ({ page }) => {
  const pageErrors = [];
  const serverErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('response', (res) => {
    if (res.status() >= 500 && !res.url().includes('/api/v1/intelligence')) {
      serverErrors.push(`${res.status()} ${res.url()}`);
    }
  });

  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Convert with confidence/i })).toBeVisible();

  await page.getByRole('button', { name: /Launch Studio/i }).click();
  await expect(page.locator('textarea[aria-label="Python Source Editor"]')).toBeVisible();

  await page.locator('button[aria-label="Toggle Theme"]').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.locator('button[aria-label="Toggle Theme"]').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  for (const [routePath, headingRe, bodyRe] of [
    ['/pricing', /Plans & Access Tiers/i, /Developer Account/i],
    ['/privacy', /Privacy Policy/i, /PBKDF2-SHA512/i],
    ['/terms', /Terms of Service/i, /Wandbox/i],
    ['/status', /System Status/i, /\/api\/v1\/health/i],
    ['/ast-diff', null, /Demonstration sample/i],
    ['/login', /Welcome back/i, /Email/i],
  ]) {
    await page.goto(routePath);
    if (headingRe) {
      await expect(page.getByRole('heading', { name: headingRe }).first()).toBeVisible();
    }
    await expect(page.locator('body')).toContainText(bodyRe);
  }

  expect(pageErrors).toEqual([]);
  expect(serverErrors).toEqual([]);
});

test('studio converts valid Python without fabricating sandbox passes', async ({ page }, testInfo) => {
  const isMobile = testInfo.project.name.includes('mobile');
  await page.goto('/');
  await page.getByRole('button', { name: /Launch Studio/i }).click();

  const pyEditor = page.locator('textarea[aria-label="Python Source Editor"]');
  await pyEditor.fill('def add(a: int, b: int) -> int:\n    return a + b\n\nprint(add(2, 3))');

  await page.getByRole('button', { name: 'Run Options' }).click();
  await page.getByRole('button', { name: 'Convert Only (No Sandbox)' }).click();

  if (isMobile) {
    await page.getByRole('button', { name: /Solution\.java/i }).click();
  }
  const javaEditor = page.locator('textarea[aria-label="Java Output Editor"]');
  await expect(javaEditor).toHaveValue(/public class Solution/, { timeout: 15000 });
  await expect(javaEditor).toHaveValue(/public static int add/, { timeout: 15000 });
  await expect(page.locator('body')).not.toContainText('Output Parity');
  await page.getByRole('main').getByRole('button', { name: 'Compiler', exact: true }).click();
  await expect(page.getByRole('main')).toContainText(/AST Self-Healing:/);
});

test('rejects standalone Java & C++ input across Studio, Analysis, Execution, and Project Migration', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Launch Studio/i }).click();

  const pyEditor = page.locator('textarea[aria-label="Python Source Editor"]');
  await pyEditor.fill('System.out.println("hi");');

  await expect(page.getByRole('alert').first()).toContainText(/Java syntax detected/i);

  // Dependencies drawer suppresses Python package mappings for Java input
  await page.getByRole('main').getByRole('button', { name: 'Dependencies', exact: true }).click();
  await expect(page.getByRole('main')).toContainText(/Java syntax detected — replace with Python 3 code/i);

  // Run Python explicitly surfaces error state (never "Not executed yet")
  await page.getByRole('button', { name: 'Run Options' }).click();
  await page.getByRole('button', { name: /Run Python/i }).click();
  await page.getByRole('main').getByRole('button', { name: 'Console', exact: true }).click();
  await expect(page.getByRole('main')).toContainText(/accepts Python source only|Java syntax/i, { timeout: 15000 });
  await expect(page.getByRole('main')).not.toContainText('[Not executed yet]');

  // Explain on Java input triggers real 400 error + Retry state
  await page.getByRole('button', { name: 'Explain', exact: true }).click();
  await expect(page.getByRole('main')).toContainText(/accepts Python source only|Java syntax/i, { timeout: 15000 });
  await expect(page.getByRole('main').getByRole('button', { name: 'Retry', exact: true })).toBeVisible();

  // Code Analysis subtabs never show blank cards for non-Python input
  await page.locator('aside').getByRole('button', { name: 'Code Analysis' }).click();
  for (const tabLabel of ['Overview', 'Dependencies', 'Quality', 'Compatibility']) {
    await page.getByRole('main').getByRole('button', { name: tabLabel, exact: true }).click();
    await expect(page.getByRole('main')).toContainText(/Java syntax|Language mismatch|incompatible|Quality Audit/i);
  }

  // Project Migrator rejects Java buffer on /api/v1/projects/migrate with visible alert + Retry
  await page.locator('aside').getByRole('button', { name: 'Projects' }).click();
  await page.getByRole('button', { name: /Migrate Project/i }).click();
  await expect(page.getByRole('alert').first()).toContainText(/detected Java syntax/i, { timeout: 15000 });
  await expect(page.getByRole('button', { name: 'Retry', exact: true })).toBeVisible();
});

test('shared MarkdownContent renders structured sanitized output and error+retry in Explain, Selection, and AI Assistant', async ({ page }) => {
  let intelAttempt = 0;
  let assistantAttempt = 0;
  await page.route('**/api/v1/intelligence', async (route) => {
    const body = route.request().postDataJSON() || {};
    intelAttempt += 1;

    if (body.action === 'explain' && intelAttempt === 1) {
      await route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ ok: false, error: 'Upstream explanation gateway busy.' }),
      });
      return;
    }

    if (body.action === 'convert-selection') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: true,
          mode: 'deterministic',
          javaFragment: 'return a + b;',
          standaloneNote: 'Converted selection snippet',
          explanation: RICH_MARKDOWN_FIXTURE,
        }),
      });
      return;
    }

    if (body.action === 'generate-tests') {
      await route.fulfill({
        status: 502,
        contentType: 'application/json',
        body: JSON.stringify({ ok: false, error: 'Unit test generator failed transiently.' }),
      });
      return;
    }

    if (body.action === 'assistant') {
      assistantAttempt += 1;
      if (assistantAttempt === 1) {
        await route.fulfill({
          status: 429,
          contentType: 'application/json',
          body: JSON.stringify({ ok: false, error: 'Assistant rate limit reached transiently.' }),
        });
        return;
      }
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        mode: 'ai',
        explanation: RICH_MARKDOWN_FIXTURE,
      }),
    });
  });

  await page.goto('/');
  await page.getByRole('button', { name: /Launch Studio/i }).click();

  const pyEditor = page.locator('textarea[aria-label="Python Source Editor"]');
  await pyEditor.fill('def add(a: int, b: int) -> int:\n    return a + b');

  // 1. Studio Explain: error state on 503 -> Retry -> sanitized Markdown render
  await page.getByRole('button', { name: 'Explain', exact: true }).click();
  await expect(page.getByRole('main')).toContainText('Upstream explanation gateway busy.');
  await page.getByRole('main').getByRole('button', { name: 'Retry', exact: true }).click();

  await expect(page.getByRole('main').getByRole('heading', { name: 'Conversion Walkthrough' })).toBeVisible();
  await expect(page.locator('strong', { hasText: 'deterministic math' })).toBeVisible();
  await expect(page.locator('em', { hasText: 'exact semantics' })).toBeVisible();
  await expect(page.locator('table th', { hasText: 'Construct' })).toBeVisible();
  await expect(page.locator('pre code', { hasText: 'public static int add' })).toBeVisible();
  await expect(page.locator('script', { hasText: '__xssExecuted' })).toHaveCount(0);
  const xssFlag = await page.evaluate(() => Boolean(window.__xssExecuted));
  expect(xssFlag).toBe(false);
  await expect(page.locator('a[href^="javascript:"]')).toHaveCount(0);

  // 2. Unit Tests error + Retry state
  await page.getByRole('main').getByRole('button', { name: 'Unit Tests', exact: true }).click();
  await page.getByRole('main').getByRole('button', { name: 'Generate Tests' }).click();
  await expect(page.getByRole('main')).toContainText('Unit test generator failed transiently.');
  await expect(page.getByRole('main').getByRole('button', { name: 'Retry', exact: true })).toBeVisible();

  // 3. Selection Conversion popup uses shared Markdown renderer
  await pyEditor.click();
  await page.keyboard.down('Shift');
  for (let i = 0; i < 12; i += 1) {
    await page.keyboard.press('ArrowLeft');
  }
  await page.keyboard.up('Shift');
  await page.getByRole('main').getByRole('button', { name: 'Convert Selection' }).click();
  await expect(page.getByRole('main')).toContainText('Selection Conversion Output');
  await expect(page.locator('pre', { hasText: 'return a + b;' }).first()).toBeVisible();

  // 4. AI Assistant uses shared MarkdownContent and handles failure + Retry cleanly
  await page.locator('aside').getByRole('button', { name: 'AI Assistant' }).click();
  await page.locator('input[placeholder*="Ask anything about your code"]').fill('Summarize edge cases');
  await page.getByRole('button', { name: 'Send prompt' }).click();
  await expect(page.getByRole('main')).toContainText('Assistant rate limit reached transiently.');
  await page.getByRole('main').getByRole('button', { name: 'Retry', exact: true }).click();
  await expect(page.getByRole('main').getByRole('heading', { name: 'Conversion Walkthrough' })).toBeVisible();
});

test('Analysis Quality tab, Playground scenarios, Webhook error, Settings Account & Privacy, and mobile layout hold cleanly', async ({ page }, testInfo) => {
  const isMobile = testInfo.project.name.includes('mobile');
  await page.goto('/');
  await page.getByRole('button', { name: /Launch Studio/i }).click();

  const pyEditor = page.locator('textarea[aria-label="Python Source Editor"]');
  await pyEditor.fill('for i in range(3):\n    print(i)');

  // Analysis Quality tab never renders blank
  await page.locator('aside').getByRole('button', { name: 'Code Analysis' }).click();
  await page.getByRole('main').getByRole('button', { name: 'Quality', exact: true }).click();
  await expect(page.getByRole('main')).toContainText('Quality Audit');
  await expect(page.getByRole('main')).toContainText(/Estimated Complexity|No static quality warnings found/i);

  // Settings -> Account & Privacy tab
  await page.locator('button[aria-label="Settings"]').click();
  await page.getByRole('button', { name: 'Account & Privacy' }).click();
  await expect(page.getByRole('button', { name: 'Export My Data' })).toBeVisible();

  // Command Palette opens & closes on Escape
  await page.locator('button[aria-label="Command Palette"]').click();
  await expect(page.locator('input[placeholder*="Type a command"]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('input[placeholder*="Type a command"]')).toBeHidden();

  // Desktop API Playground (all 5 scenario buttons + 401 test + unauthenticated webhook alert)
  if (!isMobile) {
    await page.locator('aside').getByRole('button', { name: 'API Gateway' }).click();
    await page.getByRole('button', { name: 'Scenario: ⚡ AST Cache Hit' }).click();
    await expect(page.getByRole('main')).toContainText(/X-Cache: MISS then HIT/i);
    await expect(page.locator('textarea.editor-area')).toHaveValue(/"bypass_cache": false/);

    await page.getByRole('button', { name: 'Scenario: 🛡️ Self-Healing' }).click();
    await expect(page.getByRole('main')).toContainText(/Self-Healing scenario loaded/i);
    await expect(page.locator('textarea.editor-area')).toHaveValue(/"bypass_cache": true/);

    await page.getByRole('button', { name: 'Scenario: 401 Invalid Key' }).click();
    await page.getByRole('button', { name: 'Send HTTP Request' }).click();
    await expect(page.getByRole('main')).toContainText(/401|Unauthorized/i, { timeout: 15000 });
    await expect(page.getByRole('main')).not.toContainText('x-cache: MISS');

    await page.getByRole('button', { name: 'Trigger Webhook Event' }).click();
    await expect(page.getByRole('main').locator('[role="alert"]')).toContainText(/Sign in|webhook|denied|secret|failed/i, { timeout: 15000 });
  } else {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(2);
    // Verify mobile users can open API Gateway cleanly via Command Palette
    await page.locator('button[aria-label="Command Palette"]').click();
    await page.locator('input[placeholder*="Type a command"]').fill('API Gateway');
    await page.getByRole('button', { name: /Open API Gateway & Webhooks/i }).click();
    await expect(page.getByRole('main')).toContainText('/api/v1/convert');
  }
});
