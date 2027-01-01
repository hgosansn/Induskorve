import { expect, test } from '@playwright/test';

test('Docs opens the illustrated notes and the camera refreshes past the margin', async ({
  page,
}) => {
  await page.goto('/');
  const link = page.getByRole('link', { name: 'Docs', exact: true });
  await expect(link).toHaveCount(1);
  const [docs] = await Promise.all([page.waitForEvent('popup'), link.click()]);
  await expect(docs).toHaveURL(/\/docs\/$/);
  await expect(
    docs.getByRole('img', { name: /isometric island/i }),
  ).toBeVisible();
  await docs.getByRole('link', { name: /Explore offscreen loading/ }).click();
  const pan = docs.getByRole('slider');
  const buffer = docs.locator('[data-buffer]').last();
  await pan.fill('256');
  await expect(buffer).toHaveAttribute('x', '350');
  await expect(docs.locator('[data-window] p')).toHaveText(
    'Reusing the original buffer',
  );
  await pan.press('ArrowRight');
  await expect(buffer).toHaveAttribute('x', '607');
  await expect(docs.locator('[data-window] p')).toHaveText(
    'Buffer recentered at 257 px',
  );
  await pan.press('Home');
  await expect(buffer).toHaveAttribute('x', '350');
  await docs.getByRole('link', { name: 'Back to game' }).click();
  await expect(docs).toHaveURL(page.url());
});

test('Readers can move a walker and change a junction on mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/docs/');
  await page.getByRole('link', { name: /How a walker passes/ }).click();
  await page.getByRole('slider').fill('50');
  await expect(page.locator('[data-depth] output')).toHaveText(
    'Lamp → Walker → Tree',
  );
  await page.getByRole('slider').press('End');
  await expect(page.locator('[data-depth] output')).toHaveText(
    'Lamp → Tree → Walker',
  );
  await page.getByRole('link', { name: /^Induskorve/ }).click();
  await page.getByRole('link', { name: /Where can a walker cross/ }).click();
  const junction = page.getByRole('button', { name: 'T-junction' });
  await junction.click();
  await expect(junction).toHaveAttribute('aria-pressed', 'true');
  await expect(
    page.locator('[data-layout="junction"] polyline').first(),
  ).toBeVisible();
  await expect(page.locator('[data-graph] p')).toHaveText(
    'Cross directly at the junction',
  );
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});

test('Search links directly to the indexed article', async ({ page }) => {
  await page.goto('/docs/');
  await page.getByRole('button', { name: 'Search' }).click();
  const search = page.getByRole('dialog', { name: 'Search' });
  await search.locator('input').fill('camera');
  await search
    .getByRole('link', { name: /Loading the city/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/docs\/render-window\//);
  await expect(page.getByRole('slider')).toBeVisible();
});
