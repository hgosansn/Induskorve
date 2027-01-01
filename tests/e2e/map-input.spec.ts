import { expect, test, type Page } from '@playwright/test';
import { homeZoom, iso } from '../../src/rendering/canvas/geometry';

test.use({ reducedMotion: 'reduce' });

async function loadSmallCity(page: Page) {
  await page.goto('/');
  await page.evaluate(() =>
    localStorage.setItem(
      'induskorve:city:v3',
      JSON.stringify({
        version: 3,
        citizens: [],
        buildings: [{ id: 0, x: 0, y: 0, type: 'power', on: true }],
        appearances: [{ buildingId: 0, height: 85, seed: 0.5 }],
      }),
    ),
  );
  await page.reload();
  await expect(page.getByRole('application')).toBeVisible();
}

function buildings(page: Page) {
  return page.evaluate(
    () => JSON.parse(localStorage.getItem('induskorve:city:v3')!).buildings,
  );
}

test('keyboard users can inspect as a spectator, join, preview and build', async ({
  page,
}) => {
  await loadSmallCity(page);
  const city = page.getByRole('application');
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  await page.keyboard.press('Tab');
  await expect(city).toBeFocused();
  await expect(page.getByText(/Plot 0, 0/)).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Join city to interact')).toBeVisible();
  await expect(button('Add building')).toHaveCount(0);
  await page.keyboard.press('Escape');
  for (const name of [
    'Docs',
    'City projects',
    'City',
    'Join city',
    'Zoom in',
    'Zoom out',
    'Recenter city',
    'Show networks',
  ]) {
    await page.keyboard.press('Tab');
    const control =
      name === 'Docs' ? page.getByRole('link', { name }) : button(name);
    await expect(control).toBeFocused();
    await expect(control).toHaveCSS('outline-style', 'solid');
  }
  await button('Join city').press('Enter');
  await page.getByLabel('Citizen name').fill('Mira');
  await page.getByLabel('Citizen name').press('Enter');
  await button('Add building').press('Enter');
  await button('Choose location').press('Enter');
  await expect(city).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(button('Build here')).toBeDisabled();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByText(/Plot 1, 1 · Open plot/)).toBeVisible();
  await expect(button('Build here')).toBeEnabled();
  expect(await buildings(page)).toHaveLength(1);
  await page.keyboard.press('Enter');
  await expect(button('Build here')).toHaveCount(0);
  expect(await buildings(page)).toHaveLength(2);
  expect((await buildings(page))[1]).toMatchObject({ x: 1, y: 1 });
});

test.describe('touch placement', () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });
  test('taps preview, drags pan and only Build here commits the latest plot', async ({
    page,
  }) => {
    await loadSmallCity(page);
    const button = (name: string) =>
      page.getByRole('button', { name, exact: true });
    await button('Join city').tap();
    await page.getByLabel('Citizen name').fill('Nora');
    await page.getByRole('button', { name: /Enter the city/ }).tap();
    const start = async () => {
      await button('Add building').tap();
      await button('Choose location').tap();
      await expect(page.getByText(/Tap a green plot/)).toBeVisible();
    };
    await start();
    const { width, height } = page.viewportSize()!;
    const tap = async (x: number, y: number) => {
      const [u, v] = iso(x + 0.5, y + 0.5);
      const zoom = homeZoom(width, height);
      await page.touchscreen.tap(
        width * 0.53 + zoom * u,
        height * 0.53 + zoom * v,
      );
    };
    await tap(1, 1);
    await expect(button('Build here')).toBeEnabled();
    await button('Cancel placement').tap();
    expect(await buildings(page)).toHaveLength(1);
    await start();
    await tap(1, 0);
    await expect(button('Build here')).toBeDisabled();
    await tap(1, 1);
    await expect(button('Build here')).toBeEnabled();
    await tap(-1, 1);
    const preview = page.getByRole('complementary', {
      name: 'Placement forecast',
    });
    await expect(preview).toContainText('Plot -1, 1');
    await expect(preview).toContainText('Metal next cycle');
    for (const name of [
      'Zoom in',
      'Zoom out',
      'Recenter city',
      'Show networks',
    ])
      await button(name).tap({ trial: true });
    const session = await page.context().newCDPSession(page);
    // Slow down before lifting the finger. A single instantaneous move is a
    // fling in Chromium and consumes the next tap to stop scrolling.
    for (const [type, x] of [
      ['touchStart', 90],
      ['touchMove', 110],
      ['touchMove', 130],
      ['touchMove', 150],
      ['touchMove', 155],
      ['touchMove', 156],
      ['touchMove', 157],
      ['touchEnd', 0],
    ] as const) {
      await page.waitForTimeout(35);
      await session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: x ? [{ x, y: 540 }] : [],
      });
    }
    await session.detach();
    await expect(preview).toContainText('Plot -1, 1');
    expect(await buildings(page)).toHaveLength(1);
    await button('Build here').tap();
    await expect(preview).toHaveCount(0);
    expect(await buildings(page)).toHaveLength(2);
    expect((await buildings(page))[1]).toMatchObject({ x: -1, y: 1 });
  });
});
