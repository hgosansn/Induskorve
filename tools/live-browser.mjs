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
    // Exercise the longest accepted name without a natural line break.
    const original = 'MiraBluebellMiraBluebell',
      other = 'Leo';
    for (const [i, page] of pages.entries()) {
      await expect(
        page.getByText('Shared city · 2 active sessions'),
      ).toBeVisible();
      await page.getByRole('button', { name: 'Join city' }).click();
      await page.getByLabel('Citizen name').fill(i === 0 ? original : 'Sam');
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
    const clickPlot = async (page, inspect = false) => {
      const canvas = page.locator('main > canvas');
      const { width, height } = await canvas.boundingBox();
      const [x, y] = iso(3.5, 2.5);
      if (inspect) {
        await canvas.hover();
        await page.mouse.wheel(0, -1800);
      }
      const zoom = inspect ? 3.5 : homeZoom(width, height);
      // The inspector gives pedestrians priority. Aim at an uncovered part of the plot.
      for (const [dx, dy] of [
        [0, 0],
        [0, -9],
        [-18, 0],
        [18, 0],
        [0, 9],
      ]) {
        const position = {
          x: width * 0.53 + (x + dx) * zoom,
          y: height * 0.53 + (y + dy) * zoom,
        };
        if (inspect) {
          await canvas.hover({ position });
          if ((await canvas.getAttribute('data-hover-kind')) !== 'building')
            continue;
        }
        return canvas.click({ position });
      }
      throw Error('Could not point at the placed building.');
    };
    await clickPlot(pages[0]);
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
    // Two tabs share local storage, while their chosen credentials stay separate.
    const first = pages[0],
      second = await a.newPage();
    second.on('pageerror', (error) => errors.push(error.message));
    const button = (parent, name) =>
      parent.getByRole('button', { name, exact: true });
    const choose = async (page, name) => {
      await button(page, `Continue as ${name}`).click();
      const dialog = page.getByRole('dialog');
      await expect(button(dialog, `Continue as ${name}`)).toBeVisible();
      return dialog;
    };
    const inspect = async (page, name, count) => {
      await button(page, 'City').click();
      const dialog = page.getByRole('dialog');
      await expect(dialog.getByText(name, { exact: true })).toBeVisible();
      await expect(
        dialog.getByText(new RegExp(`${count} citizens · 24`)),
      ).toBeVisible();
    };
    await second.goto(url);
    await expect(
      first.getByText('Shared city · 2 active sessions'),
    ).toBeVisible();
    const choices = await choose(second, original);
    await expect(second.getByLabel('Citizen name')).toHaveCount(0);
    await second.screenshot({ path: resolve(directory, 'guest-choices.png') });
    await button(choices, 'Keep watching').click();
    await expect(button(second, 'Contribute')).toHaveCount(0);
    await choose(second, original);
    await button(choices, `Continue as ${original}`).click();
    await button(second, 'Close city guide').click();
    await inspect(second, original, 5);
    await button(second, 'Leave edit mode').click();
    await second.keyboard.press('Escape');
    await second.setViewportSize({ width: 390, height: 844 });
    await choose(second, original);
    await second.screenshot({
      path: resolve(directory, 'guest-choices-mobile.png'),
    });
    await button(choices, 'Create a new citizen').click();
    await expect(second.getByLabel('Citizen name')).toHaveValue('');
    await second.getByLabel('Citizen name').fill(other);
    await second.getByRole('button', { name: /Enter the city/ }).click();
    await button(second, 'Close city guide').click();
    await inspect(second, other, 6);
    await inspect(first, original, 6);
    for (const [page, name] of [
      [first, original],
      [second, other],
    ]) {
      await page.reload();
      const dialog = await choose(page, name);
      await expect(button(dialog, `Continue as ${original}`)).toBeVisible();
      await expect(button(dialog, `Continue as ${other}`)).toBeVisible();
      await button(dialog, `Continue as ${name}`).click();
      await button(page, 'Close city guide').click();
      await inspect(page, name, 6);
      await page.keyboard.press('Escape');
      // Only the original citizen can stop the factory placed at (3, 2).
      await clickPlot(page, true);
      await expect(
        page.getByText(`Built by ${original}`, { exact: false }),
      ).toBeVisible();
      await expect(button(page, 'Pause machinery')).toBeEnabled({
        enabled: page === first,
      });
      await button(page, 'Close inspector').click();
    }
    // Renaming stays possible, but requires an explicit action.
    await second.reload();
    await choose(second, other);
    await button(choices, `Rename ${other}`).click();
    await expect(second.getByLabel('Citizen name')).toHaveValue(other);
    await second.getByLabel('Citizen name').fill('Nora');
    await button(choices, 'Rename and join').click();
    await button(second, 'Close city guide').click();
    await inspect(second, 'Nora', 6);
    await second.close();
    await expect(
      first.getByText(/Shared city · 1 active session$/),
    ).toBeVisible();
    const reopened = await a.newPage();
    reopened.on('pageerror', (error) => errors.push(error.message));
    await reopened.setViewportSize({ width: 390, height: 844 });
    await reopened.goto(url);
    const saved = await choose(reopened, original);
    await expect(button(saved, 'Continue as Nora')).toBeVisible();
    await reopened.screenshot({
      path: resolve(directory, 'saved-citizens.png'),
    });
    await button(saved, 'Continue as Nora').click();
    await button(reopened, 'Close city guide').click();
    await inspect(reopened, 'Nora', 6);
    // Duplicate names must remain distinguishable in either tab, even though
    // each tab puts its own citizen first. The public name stays unchanged.
    await reopened.reload();
    await choose(reopened, 'Nora');
    await button(saved, 'Rename Nora').click();
    await reopened.getByLabel('Citizen name').fill(original);
    await button(saved, 'Rename and join').click();
    await button(reopened, 'Close city guide').click();
    await reopened.setViewportSize({ width: 320, height: 720 });
    for (const [page, number] of [
      [reopened, 2],
      [first, 1],
    ]) {
      await page.reload();
      const label = `${original} · #${number}`;
      const resume = button(page, `Continue as ${label}`);
      await expect(resume).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      for (const text of ['Continue as', `· #${number}`]) {
        const part = resume.getByText(text, { exact: true });
        await expect(part).toBeVisible();
        expect(
          await part.evaluate((el) => el.scrollWidth <= el.clientWidth),
        ).toBe(true);
      }
      const picker = await choose(page, label);
      for (const index of [1, 2]) {
        await expect(
          button(picker, `Continue as ${original} · #${index}`),
        ).toBeVisible();
        await expect(
          button(picker, `Rename ${original} · #${index}`),
        ).toBeVisible();
      }
      if (page === reopened) {
        await button(picker, `Rename ${label}`).click();
        await expect(page.getByLabel('Citizen name')).toHaveValue(original);
        expect(
          await picker.evaluate((el) => el.scrollWidth <= el.clientWidth),
        ).toBe(true);
        await button(picker, 'Back').click();
      }
      await button(picker, `Continue as ${label}`).click();
      await button(page, 'Close city guide').click();
      await inspect(page, original, 6);
      await page.keyboard.press('Escape');
    }
    await reopened.close();
    await inspect(first, original, 6);
    await first.keyboard.press('Escape');
    await pages[0].setViewportSize({ width: 390, height: 844 });
    await pages[0].screenshot({ path: resolve(directory, 'live-city.png') });
    expect(errors).toEqual([]);
    console.log(
      'Live browser verification passed for separate browsers and same-browser tabs, profile selection, creation, refresh and explicit rename.',
    );
  } finally {
    await browser?.close();
    await vite.close();
  }
}
