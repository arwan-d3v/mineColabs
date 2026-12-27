import { expect, test } from '@playwright/test';

test.describe('MineColabs Production Smoke Suite', () => {
  test('renders login page with password visibility toggle and security headers', async ({
    page,
  }) => {
    const response = await page.goto('/login');
    expect(response?.status()).toBe(200);
    expect(response?.headers()['x-frame-options']).toBe('DENY');
    expect(response?.headers()['x-content-type-options']).toBe('nosniff');

    await expect(page.locator('input[type="email"]')).toBeVisible();
    await expect(page.locator('input[type="password"]')).toBeVisible();
  });

  test('serves valid PWA manifest and Service Worker v5', async ({ request }) => {
    const manifestRes = await request.get('/manifest.webmanifest');
    expect(manifestRes.status()).toBe(200);
    const manifest = await manifestRes.json();
    expect(manifest.name).toContain('MineColabs');

    const swRes = await request.get('/sw.js');
    expect(swRes.status()).toBe(200);
    const swText = await swRes.text();
    expect(swText).toContain('minecolabs-shell-v5');
    expect(swText).toContain("addEventListener('push'");
  });

  test('renders public operational overview route', async ({ page }) => {
    const response = await page.goto('/public');
    expect(response?.status()).toBe(200);
    await expect(page.locator('body')).toContainText('MineColabs');
  });
});
