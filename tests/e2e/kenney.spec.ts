import { expect, test } from '@playwright/test';
import { homeZoom, iso } from '../../src/rendering/canvas/geometry';

test('foundry sprites update a reduced-motion preview after decoding and share image requests', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const requests: string[] = [],
    errors: string[] = [];
  page.on('request', (r) => {
    if (r.resourceType() === 'image' && r.url().endsWith('.webp'))
      requests.push(r.url());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*.webp', async (route) => {
    await held;
    await route.continue();
  });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'City', exact: true }).click();
  await page
    .getByRole('button', { name: 'Building collection', exact: true })
    .click();
  await page.getByRole('radio', { name: 'Foundry', exact: true }).click();
  const canvas = page.getByLabel('Configured building preview', {
    exact: true,
  });
  await expect
    .poll(() => canvas.evaluate((el: HTMLCanvasElement) => el.width))
    .toBeGreaterThan(0);
  await page.waitForTimeout(150);
  const fallback = await canvas.evaluate((el: HTMLCanvasElement) =>
    el.toDataURL(),
  );
  release();
  await expect
    .poll(() => canvas.evaluate((el: HTMLCanvasElement) => el.toDataURL()))
    .not.toBe(fallback);
  await page.waitForLoadState('networkidle');
  expect(requests.some((url) => url.includes('industrial-'))).toBe(true);
  for (const pack of ['roads', 'mini-characters', 'commercial'])
    expect(requests.some((url) => url.includes(pack + '-'))).toBe(true);
  expect(new Set(requests).size).toBe(requests.length);
  expect(errors).toEqual([]);
});

test('the Kenney link stays usable below the panels on mobile and desktop', async ({
  page,
}) => {
  await page.goto('/');
  const credit = page.getByRole('link', { name: 'Assets by Kenney' });
  await expect(credit).toHaveAttribute('href', 'https://kenney.nl/');
  await page.getByRole('button', { name: 'City projects' }).click();
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await credit.click({ trial: true });
    const box = (await credit.boundingBox())!;
    expect(box.x + box.width).toBeGreaterThan(width - 30);
    expect(box.y + box.height).toBeGreaterThan(770);
  }
});

test('foam follows both far shores and overlaps the foot of both sand banks', async ({
  page,
}) => {
  const width = 1740,
    height = 1140;
  await page.setViewportSize({ width, height });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/', { waitUntil: 'networkidle' });
  const zoom = homeZoom(width, height);
  // Sample exposed edge midpoints on the founding island. The front samples
  // are half a unit above the bottom of the seven-unit sand face.
  const samples = [
    iso(-7, -5.5, 1),
    iso(-5.5, -7, 1),
    iso(7, 7.5, -6.5),
    iso(7.5, 7, -6.5),
  ].map(
    ([x, y]) => [width * 0.53 + x * zoom, height * 0.53 + y * zoom] as const,
  );
  const shores = await page
    .locator('main > canvas')
    .evaluate((el: HTMLCanvasElement, points) => {
      const ctx = el.getContext('2d')!;
      const foam = getComputedStyle(el).getPropertyValue('--foam').trim();
      return points.map(([x, y]) => {
        const { data } = ctx.getImageData(x, y, 1, 1);
        return (
          '#' +
            Array.from(data.slice(0, 3), (c) =>
              c.toString(16).padStart(2, '0'),
            ).join('') ===
          foam
        );
      });
    }, samples);
  expect(shores).toEqual([true, true, true, true]);
});

test('the waterfront tree covers the lower part of the streetlight behind it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1400, height: 1400 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.mouse.move(350, 350);
  await page.mouse.wheel(0, -1800);
  const canvas = page.locator('main > canvas');
  await expect
    .poll(() =>
      canvas.evaluate((el: HTMLCanvasElement) => {
        // At full zoom the lamp at (2.805, 8.805) lines up with the tree at (3.35, 9.35).
        const zoom = 3.5;
        const x = Math.round(el.width * 0.53 + (2.805 - 8.805) * 27 * zoom);
        const y = Math.round(el.height * 0.53 + (2.805 + 8.805) * 13.5 * zoom);
        const ctx = el.getContext('2d')!;
        // Sample across the base, including the offset of the curved lamp's shaft.
        const base = ctx.getImageData(x - 8, y, 10, 1).data;
        const shaft = ctx.getImageData(x - 8, y - 25, 10, 1).data;
        let visibleShaft = false;
        for (let i = 0; i < base.length; i += 4) {
          if (base[i + 1]! <= base[i]! || base[i + 1]! <= base[i + 2]!)
            return false;
          if (shaft[i + 2]! > 160 && shaft[i + 2]! > shaft[i + 1]!)
            visibleShaft = true;
        }
        return visibleShaft;
      }),
    )
    .toBe(true);
});

test('only framed towers load private artwork as they enter the buffer, then release it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 2;
    const billboard = canvas.toDataURL();
    const towers = [
      { x: 1, y: 1, shape: 'tower' },
      { x: 17, y: -17, shape: 'stepped' },
    ];
    localStorage.setItem(
      'induskorve:city:v3',
      JSON.stringify({
        version: 3,
        citizens: [],
        buildings: towers.map(({ x, y }, id) => ({
          id,
          x,
          y,
          type: 'skyscraper',
          on: true,
        })),
        appearances: towers.map(({ shape }, buildingId) => ({
          buildingId,
          seed: 0.000001,
          height: 85,
          billboard,
          design: { shape, display: 'animated', stacks: false, balcony: false },
        })),
      }),
    );
    const images: HTMLImageElement[] = [];
    const original = Object.getOwnPropertyDescriptor(
      HTMLImageElement.prototype,
      'src',
    )!;
    Object.defineProperty(HTMLImageElement.prototype, 'src', {
      ...original,
      set(value: string) {
        if (value === billboard) images.push(this);
        original.set!.call(this, value);
      },
    });
    Object.assign(window, {
      residentArt: () =>
        images.filter((image) => image.hasAttribute('src')).length,
    });
  });
  await page.goto('/', { waitUntil: 'networkidle' });
  const count = () =>
    page.evaluate(() =>
      (window as Window & { residentArt?: () => number }).residentArt?.(),
    );
  const saved = () =>
    page.evaluate(() => localStorage.getItem('induskorve:city:v3'));
  const original = await saved();
  expect(await count()).toBe(0);
  // Stop with the tower offscreen at x ≈ 1447, inside the 320px margin.
  await page.mouse.move(900, 600);
  await page.mouse.down();
  await page.mouse.move(380, 600);
  await page.mouse.up();
  await expect.poll(count).toBe(1);
  await page.mouse.down();
  await page.mouse.move(900, 600);
  await page.mouse.up();
  await expect.poll(count).toBe(0);
  expect(await saved()).toBe(original);
});
