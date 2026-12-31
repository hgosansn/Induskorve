import { chromium, expect } from '@playwright/test';
import { build, preview } from 'vite';
import { homeZoom, iso } from '../src/rendering/canvas/geometry.ts';
import { resolve } from 'node:path';

export async function verifyLiveBrowser(uri, database, directory) {
  if (!['127.0.0.1', 'localhost'].includes(new URL(uri).hostname))
    throw Error('Live browser tests require a loopback server.');
  // Exercise the real live entry and guest settings with an isolated database.
  process.env.VITE_SPACETIMEDB_URI = uri;
  process.env.VITE_SPACETIMEDB_DATABASE = database;
  const outDir = resolve(directory, 'client');
  await build({ mode: 'live', build: { outDir }, logLevel: 'error' });
  const vite = await preview({
    mode: 'live',
    build: { outDir },
    preview: { host: '127.0.0.1', port: 0 },
  });
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH,
      channel: process.env.E2E_CHANNEL,
    });
    const a = await browser.newContext({
        viewport: { width: 1440, height: 1000 },
        reducedMotion: 'reduce',
      }),
      b = await browser.newContext({
        viewport: { width: 1440, height: 1000 },
        reducedMotion: 'reduce',
      });
    const pages = await Promise.all([a.newPage(), b.newPage()]);
    const errors = [];
    for (const page of pages) {
      page.on('pageerror', (error) => errors.push(error.message));
      await page.addInitScript(() => {
        localStorage.setItem('onecity-v2', 'preserve-invalid-local-save');
      });
    }
    const url = vite.resolvedUrls.local[0];
    await pages[0].goto(url);
    await expect(
      pages[0].getByText(/Shared city · 1 active session$/),
    ).toBeVisible();
    await pages[1].goto(url);
    await expect(
      pages[0].getByText('Shared city · 2 active sessions'),
    ).toBeVisible();
    await pages[0].screenshot({ path: resolve(directory, 'live-desktop.png') });
    await pages[1].setViewportSize({ width: 390, height: 844 });
    await expect(
      pages[1].getByText('Shared city · 2 active sessions'),
    ).toBeVisible();
    await pages[1].screenshot({ path: resolve(directory, 'live-mobile.png') });
    for (const [i, page] of pages.entries()) {
      await expect(
        page.getByText('Shared city · 2 active sessions'),
      ).toBeVisible();
      await page.getByRole('button', { name: 'Join city' }).click();
      await page.getByLabel('Citizen name').fill(`Browser citizen ${i + 1}`);
      await page.getByRole('button', { name: /Enter the city/ }).click();
      await expect(
        page.getByRole('button', { name: 'Contribute', exact: true }),
      ).toBeVisible();
      await page.getByRole('button', { name: 'Close city guide' }).click();
    }
    // Build at (3, 2). The second browser should see it without reloading.
    await pages[1].getByRole('button', { name: 'City', exact: true }).click();
    await expect(pages[1].getByText(/5 structures · 5 citizens/)).toBeVisible();
    await pages[0].getByRole('button', { name: 'Add building' }).click();
    await pages[0].getByRole('button', { name: 'Choose location' }).click();
    const canvas = pages[0].locator('main > canvas');
    const { width, height } = await canvas.boundingBox();
    const [x, y] = iso(3.5, 2.5);
    const zoom = homeZoom(width, height);
    await canvas.click({
      position: { x: width * 0.53 + x * zoom, y: height * 0.53 + y * zoom },
    });
    await expect(pages[1].getByText(/6 structures · 5 citizens/)).toBeVisible();
    await pages[1].keyboard.press('Escape');
    for (const page of pages) {
      await page.getByRole('button', { name: 'City', exact: true }).click();
      await expect(page.getByText(/5 citizens · 24/)).toBeVisible();
      await expect(page.getByText(/Saved to the shared city/)).toBeVisible();
      expect(
        await page.evaluate(() => localStorage.getItem('onecity-v2')),
      ).toBe('preserve-invalid-local-save');
    }
    await pages[0].keyboard.press('Escape');
    await pages[1].close();
    await expect(
      pages[0].getByText(/Shared city · 1 active session$/),
    ).toBeVisible();
    await pages[0].reload();
    await expect(
      pages[0].getByText(/Shared city · 1 active session$/),
    ).toBeVisible();
    await pages[0].getByRole('button', { name: 'Join city' }).click();
    await expect(pages[0].getByLabel('Citizen name')).toHaveValue(
      'Browser citizen 1',
    );
    await pages[0].getByLabel('Citizen name').fill('New name');
    await pages[0].getByRole('button', { name: /Enter the city/ }).click();
    await pages[0].getByRole('button', { name: 'Close city guide' }).click();
    await pages[0].getByRole('button', { name: 'City', exact: true }).click();
    await expect(pages[0].getByText('New name', { exact: true })).toBeVisible();
    await expect(pages[0].getByText(/5 citizens · 24/)).toBeVisible();
    await pages[0].keyboard.press('Escape');
    await pages[0].setViewportSize({ width: 390, height: 844 });
    await pages[0].screenshot({ path: resolve(directory, 'live-city.png') });
    expect(errors).toEqual([]);
    console.log(
      'Live browser verification passed: two joined sessions, shared citizens, preserved local saves, no browser errors.',
    );
  } finally {
    await browser?.close();
    await vite.close();
  }
}
