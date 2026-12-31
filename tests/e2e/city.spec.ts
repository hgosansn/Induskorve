import { homeZoom } from '../../src/rendering/canvas/geometry';
import { test, expect, type Locator } from '@playwright/test';
import { createHash } from 'node:crypto';
async function canvasHash(canvas: Locator) {
  // Read after React's configuration change has reached the Canvas frame.
  const data = await canvas.evaluate(async (el: HTMLCanvasElement) => {
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
    return el.toDataURL();
  });
  return createHash('sha256').update(data).digest('hex');
}
async function join(page: import('@playwright/test').Page) {
  await page.getByRole('button', { name: 'Join city' }).click();
  await page.getByLabel('Citizen name', { exact: true }).fill('Builder');
  await page.getByRole('button', { name: 'Enter the city' }).click();
}
test('repairs the founding intersection and rejects construction on roads', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const saved = JSON.stringify({
    version: 3,
    buildings: [
      { id: 0, x: 0, y: 0, type: 'power', on: true },
      { id: 1, x: 1, y: 1, type: 'factory', on: true },
    ],
    appearances: [
      { buildingId: 0, height: 85, seed: 0.6 },
      { buildingId: 1, height: 40, seed: 0.3 },
    ],
    citizens: [],
  });
  await page.evaluate(
    (value) => localStorage.setItem('induskorve:city:v3', value),
    saved,
  );
  await page.reload();
  await expect(page.getByRole('button', { name: 'Join city' })).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem('induskorve:city:v3')),
  ).toBe(saved);
  await join(page);
  const repaired = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('induskorve:city:v3')!),
  );
  const station = repaired.buildings.find((b: { id: number }) => b.id === 0);
  expect(station.x % 4).not.toBe(0);
  expect(station.y % 4).not.toBe(0);
  expect(repaired.buildings[1]).toEqual({
    id: 1,
    x: 1,
    y: 1,
    type: 'factory',
    on: true,
  });
  await page.getByRole('button', { name: 'Add building' }).click();
  await page.getByRole('button', { name: 'Choose location' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const canvas = page.locator('main > canvas'),
    box = (await canvas.boundingBox())!;
  const zoom = homeZoom(box.width, box.height);
  await canvas.click({
    position: {
      x: box.width * 0.53 - 13.5 * zoom,
      y: box.height * 0.53 + 27 * zoom,
    },
  });
  await expect(
    page
      .getByRole('complementary', { name: 'Placement forecast' })
      .getByText('Keep roads clear. Choose a plot beside the sidewalk.', {
        exact: true,
      }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Cancel placement' }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem('induskorve:city:v3')!).buildings,
    ),
  ).toEqual(repaired.buildings);
});
test('workshop design persists through ghost placement and reload', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.evaluate(() =>
    localStorage.setItem(
      'induskorve:city:v3',
      JSON.stringify({
        version: 3,
        buildings: [{ id: 0, x: 0, y: 0, type: 'power', on: true }],
        appearances: [{ buildingId: 0, height: 85, seed: 0.5 }],
        citizens: [],
      }),
    ),
  );
  await page.reload();
  await expect(page.getByRole('button', { name: 'Add building' })).toHaveCount(
    0,
  );
  await join(page);
  await page.getByRole('button', { name: 'Add building' }).click();
  await page.getByRole('radio', { name: 'Storage', exact: true }).click();
  await expect(page.getByRole('radio', { name: 'Animated LED' })).toHaveCount(
    0,
  );
  await page.getByLabel('Entrance canopy').uncheck();
  await page.getByRole('checkbox', { name: 'Loading bay' }).check();
  const preview = page.getByLabel('Configured building preview');
  await page.waitForLoadState('networkidle');
  const layout = await canvasHash(preview);
  await page.getByRole('button', { name: 'Next model' }).click();
  await expect.poll(() => canvasHash(preview)).not.toBe(layout);
  await page.getByRole('button', { name: 'Previous model' }).click();
  await expect.poll(() => canvasHash(preview)).toBe(layout);
  await expect(page.getByRole('dialog')).not.toHaveCSS('border-radius', '0px');
  await page.screenshot({ path: 'test-results/workshop.png' });
  await page.getByRole('button', { name: 'Choose location' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const canvas = page.locator('main > canvas');
  const box = (await canvas.boundingBox())!;
  const zoom = homeZoom(box.width, box.height);
  await page.mouse.move(box.width * 0.53, box.height * 0.53 + 40.5 * zoom);
  await page.screenshot({ path: 'test-results/ghost.png' });
  await canvas.click({
    position: { x: box.width * 0.53, y: box.height * 0.53 + 40.5 * zoom },
  });
  await expect(
    page.getByRole('button', { name: 'Cancel placement' }),
  ).toHaveCount(0);
  await page.reload();
  const save = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('induskorve:city:v3')!),
  );
  expect(save.buildings).toHaveLength(2);
  expect(save.buildings[1].type).toBe('warehouse');
  expect(save.buildings[1].modules).toEqual(['loading-bay']);
  expect(save.appearances[1].design).toEqual({
    shape: 'stepped',
    stacks: true,
    balcony: false,
    display: 'none',
  });
  expect(save.appearances[1].height).toBe(48);
  expect(save.appearances[1].seed).toBe(0.000002);
  expect(errors).toEqual([]);
});
test('cancel is non-mutating and bottom stays clear on mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await join(page);
  const saved = await page.evaluate(
    () => JSON.parse(localStorage.getItem('induskorve:city:v3')!).buildings,
  );
  await page.getByRole('button', { name: 'Add building' }).click();
  await page.getByRole('button', { name: 'Choose location' }).click();
  await page.keyboard.press('Escape');
  await expect(
    page.getByRole('button', { name: 'Cancel placement' }),
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Add building' }).click();
  await page.getByRole('button', { name: 'Choose location' }).click();
  await page
    .locator('main > canvas')
    .click({ position: { x: 200, y: 400 }, button: 'right' });
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem('induskorve:city:v3')!).buildings,
    ),
  ).toEqual(saved);
  expect(
    await page.evaluate(() =>
      [...document.querySelectorAll('main button')].every(
        (b) => b.getBoundingClientRect().bottom < innerHeight / 2,
      ),
    ),
  ).toBe(true);
  await page.screenshot({ path: 'test-results/clean-mobile.png' });
});
test('Pages subpath loads workshop', async ({ page }) => {
  await page.route('**/Induskorve/**', async (route) => {
    const url = new URL(route.request().url());
    url.pathname = url.pathname.replace(/^\/Induskorve/, '');
    await route.fulfill({ response: await route.fetch({ url: url.href }) });
  });
  await page.goto('/Induskorve/');
  await expect(page.getByRole('button', { name: 'Join city' })).toBeVisible();
  await page.screenshot({ path: 'test-results/district.png' });
  await join(page);
  await page.getByRole('button', { name: 'Add building' }).click();
  await expect(
    page.getByRole('heading', { name: 'Design your building' }),
  ).toBeVisible();
});

test('real production, full storage, dispatch and outage are visible in the inspector', async ({
  page,
}) => {
  await page.clock.install();
  await page.goto('/');
  await page.evaluate(() =>
    localStorage.setItem(
      'induskorve:city:v3',
      JSON.stringify({
        version: 3,
        citizens: [],
        buildings: [
          {
            id: 0,
            x: 0,
            y: 0,
            type: 'power',
            on: true,
            modules: ['heat-exchanger'],
          },
          { id: 1, x: 1, y: 0, type: 'warehouse', on: true },
          {
            id: 2,
            x: 1,
            y: 1,
            type: 'factory',
            on: true,
            modules: ['furnace'],
          },
        ],
        appearances: [0, 1, 2].map((buildingId) => ({
          buildingId,
          height: 48,
          seed: 0.5,
        })),
        economy: { cycle: 0, stockpiles: [{ buildingId: 1, metal: 190 }] },
      }),
    ),
  );
  await page.reload();
  await join(page);
  await page.clock.fastForward(10_001);
  let economy = await page.evaluate(
    () => JSON.parse(localStorage.getItem('induskorve:city:v3')!).economy,
  );
  expect(economy.stockpiles[0].metal).toBe(200);
  await page
    .getByRole('complementary', { name: 'City guide' })
    .getByRole('button', { name: 'Inspect structure' })
    .click();
  await page
    .getByRole('button', { name: 'Inspect warehouse #1', exact: true })
    .click();
  await expect(page.getByText('200 / 200 metal stored')).toBeVisible();
  await page.getByRole('button', { name: 'Dispatch 200 metal' }).click();
  await page.getByRole('button', { name: 'Confirm change' }).click();
  await page.clock.fastForward(10_001);
  await expect(page.getByText('22 / 200 metal stored')).toBeVisible();
  await page.getByRole('button', { name: 'Pause machinery' }).click();
  await page.getByRole('button', { name: 'Confirm change' }).click();
  await page.clock.fastForward(10_001);
  await expect(page.getByText('22 / 200 metal stored')).toBeVisible();
  economy = await page.evaluate(
    () => JSON.parse(localStorage.getItem('induskorve:city:v3')!).economy,
  );
  expect(economy.shippedMetal).toBe(200);
  await page.screenshot({ path: 'test-results/industry.png' });
});

test('collection renders each family and module without editing the city', async ({
  page,
}) => {
  // This integration check captures every family and module; allow headroom on shared CI runners.
  test.setTimeout(45_000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  const saved = await page.evaluate(() =>
    localStorage.getItem('induskorve:city:v3'),
  );
  await canvasHash(page.locator('main > canvas'));
  await page.screenshot({ path: 'test-results/island-district.png' });
  await page.getByRole('button', { name: 'City', exact: true }).click();
  await page
    .getByRole('button', { name: 'Building collection', exact: true })
    .click();
  const collection = page.getByRole('dialog', {
    name: 'Building collection',
    exact: true,
  });
  const canvas = collection.locator('canvas');
  const pixels = () => canvasHash(canvas);
  for (const [family, equipment] of [
    ['Power', ['Extra turbine', 'Heat recovery']],
    ['Foundry', ['Second furnace', 'Exhaust scrubber']],
    ['Storage', ['Loading bay']],
  ] as const) {
    await collection.getByRole('radio', { name: family, exact: true }).click();
    for (const name of equipment) {
      const item = collection.getByRole('checkbox', { name: new RegExp(name) });
      const before = await pixels();
      await item.check();
      await expect.poll(pixels).not.toBe(before);
      await item.uncheck();
      await expect.poll(pixels).toBe(before);
    }
  }
  const add = collection.getByRole('button', { name: 'Add solar panel' });
  const remove = collection.getByRole('button', { name: 'Remove solar panel' });
  await expect(remove).toBeDisabled();
  const levels = [await pixels()];
  for (let n = 1; n <= 4; n++) {
    await add.click();
    await expect(
      collection.getByText(6 - n + ' power required', { exact: false }),
    ).toBeVisible();
    await expect.poll(pixels).not.toBe(levels[n - 1]);
    levels.push(await pixels());
  }
  expect(new Set(levels).size).toBe(5);
  await expect(add).toBeDisabled();
  for (let n = 3; n >= 0; n--) {
    await remove.click();
    await expect.poll(pixels).toBe(levels[n]);
  }
  await expect(remove).toBeDisabled();
  expect(
    await page.evaluate(() => localStorage.getItem('induskorve:city:v3')),
  ).toBe(saved);
  expect(errors).toEqual([]);
});

test('collection fits a narrow screen and returns focus when dismissed', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('button', { name: 'City', exact: true }).click();
  await page
    .getByRole('button', { name: 'Building collection', exact: true })
    .click();
  const collection = page.getByRole('dialog', {
    name: 'Building collection',
    exact: true,
  });
  await expect(collection).toBeVisible();
  expect(
    await collection.evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  await page.screenshot({ path: 'test-results/collection-mobile.png' });
  await page.keyboard.press('Escape');
  await expect(collection).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Building collection', exact: true }),
  ).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(
    page.getByRole('button', { name: 'City', exact: true }),
  ).toBeFocused();
});

test('Kenney city renders at district and close zoom with no storage rewrite', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  const canvas = page.locator('main > canvas');
  await canvasHash(canvas);
  const saved = await page.evaluate(() =>
    localStorage.getItem('induskorve:city:v3'),
  );
  const colors = await canvas.evaluate((el: HTMLCanvasElement) => {
    const data = el
      .getContext('2d')!
      .getImageData(0, 0, el.width, el.height).data;
    const unique = new Set<number>();
    for (let i = 0; i < data.length; i += 128)
      unique.add((data[i]! << 16) | (data[i + 1]! << 8) | data[i + 2]!);
    return unique.size;
  });
  expect(colors).toBeGreaterThan(100);
  await page.screenshot({ path: 'test-results/kenney-city.png' });
  await page.mouse.move(760, 530);
  await page.mouse.wheel(0, -650);
  await canvasHash(canvas);
  await page.screenshot({ path: 'test-results/kenney-city-close.png' });
  expect(
    await page.evaluate(() => localStorage.getItem('induskorve:city:v3')),
  ).toBe(saved);
  expect(errors).toEqual([]);
});

test('canvases stop repainting when reduced-motion idle or covered by a dialog', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const counters = { city: 0, preview: 0 };
    Object.assign(window, { renderCounters: counters });
    const original = CanvasRenderingContext2D.prototype.fillRect;
    CanvasRenderingContext2D.prototype.fillRect = function (...args) {
      if (this.canvas.matches('main > canvas')) counters.city++;
      if (
        this.canvas.getAttribute('aria-label') === 'Configured building preview'
      )
        counters.preview++;
      return original.apply(this, args);
    };
  });
  const counts = () =>
    page.evaluate(
      () =>
        (
          window as unknown as Window & {
            renderCounters: { city: number; preview: number };
          }
        ).renderCounters,
    );
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect.poll(async () => (await counts()).city).toBeGreaterThan(0);
  // A decoded building sprite is a valid one-off invalidation, even with reduced
  // motion. Observe idle only after initial async assets have settled.
  await page.waitForLoadState('networkidle');
  // Decode notifications and lazy DOM changes may arrive after network idle.
  // Require a quiet interval first; a continuously repainting scene cannot pass.
  await expect
    .poll(async () => {
      const before = await counts();
      await page.waitForTimeout(350);
      return (await counts()).city === before.city;
    })
    .toBe(true);
  const idle = await counts();
  await page.waitForTimeout(250);
  expect(await counts()).toEqual(idle);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect
    .poll(async () => (await counts()).city)
    .toBeGreaterThan(idle.city);
  await page.getByRole('button', { name: 'City', exact: true }).click();
  await page.waitForTimeout(200);
  const covered = await counts();
  await page.waitForTimeout(250);
  expect((await counts()).city).toBe(covered.city);
  await page
    .getByRole('button', { name: 'Building collection', exact: true })
    .click();
  await expect.poll(async () => (await counts()).preview).toBeGreaterThan(0);
  const preview = await counts();
  await expect
    .poll(async () => (await counts()).preview)
    .toBeGreaterThan(preview.preview);
  expect((await counts()).city).toBe(covered.city);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForTimeout(200);
  const still = await counts();
  await page.waitForTimeout(250);
  expect(await counts()).toEqual(still);
  await page.keyboard.press('Escape');
  // The collection exits before its parent dialog regains the dismissal layer.
  // Two immediate Escape events can both reach the exiting collection.
  const controls = page.getByRole('dialog', { name: 'City controls' });
  await expect(controls).toBeVisible();
  await controls.getByRole('button', { name: 'Close', exact: true }).click();
  await expect
    .poll(async () => (await counts()).city)
    .toBeGreaterThan(still.city);
});
