import { expect, test } from '@playwright/test';

test('The docs follow the device until a reader chooses a theme on either page', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/docs/');
  const root = page.locator('html');
  const light = page.getByRole('button', { name: 'Switch to light theme' });
  const dark = page.getByRole('button', { name: 'Switch to dark theme' });
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(root).toHaveAttribute('data-theme', 'light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await light.press('Enter');
  await expect(root).toHaveAttribute('data-theme', 'light');

  await page.getByRole('link', { name: /Explore offscreen loading/ }).click();
  await expect(dark).toBeVisible();
  await page.reload();
  await expect(root).toHaveAttribute('data-theme', 'light');

  await page.setViewportSize({ width: 320, height: 680 });
  await expect(page.getByRole('link', { name: 'Back to game' })).toBeInViewport(
    { ratio: 1 },
  );
  await dark.click();
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.getByRole('link', { name: /^Induskorve/ }).click();
  await expect(light).toBeInViewport({ ratio: 1 });
  await expect(root).toHaveAttribute('data-theme', 'dark');
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`Docs titles and controls keep readable contrast in ${colorScheme} mode`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    for (const slug of [
      '',
      'render-window/',
      'depth-order/',
      'street-graph/',
    ]) {
      await page.goto('/docs/' + slug);
      await expect(page.locator('html')).toHaveAttribute(
        'data-theme',
        colorScheme,
      );
      const ratios = await page
        .locator(
          [
            '.wordmark, .wordmark span, .mast [data-open-modal], .theme-toggle, .back',
            'h1, h2, h3, .opening em, .opening p, .start, .card-copy p, .art-credit',
            '.sidebar-content [aria-current], .sl-markdown-content p',
            '.legend, .controls label, .controls output, .choices button',
          ].join(', '),
        )
        .evaluateAll((elements) => {
          // WCAG relative luminance for the docs' opaque sRGB colors.
          function luminance(rgb: string) {
            const [r, g, b] = rgb.match(/\d+/g)!.map((channel) => {
              const c = Number(channel) / 255;
              return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
            });
            return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
          }
          return elements.flatMap((element) => {
            const fg = luminance(getComputedStyle(element).color);
            let surface = element;
            while (
              surface.parentElement &&
              getComputedStyle(surface).backgroundColor ===
                'rgba(0, 0, 0, 0)' &&
              getComputedStyle(surface).backgroundImage === 'none'
            ) {
              surface = surface.parentElement;
            }
            const style = getComputedStyle(surface);
            // Both ends of the sky gradient must work behind the headline.
            const backgrounds = style.backgroundImage.match(
              /rgb\([^)]+\)/g,
            ) ?? [style.backgroundColor];
            return backgrounds.map((background) => {
              const bg = luminance(background);
              return {
                label:
                  element.getAttribute('aria-label') ??
                  element.textContent?.trim(),
                ratio: (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05),
              };
            });
          });
        });
      expect(ratios.length).toBeGreaterThan(0);
      expect(ratios.filter(({ ratio }) => ratio < 4.5)).toEqual([]);
    }
  });
}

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

test('enlarged article controls have separate targets and route letters stay readable', async ({
  page,
}) => {
  await page.goto('/docs/street-graph/');
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 390, 540, 820, 1024]) {
    await page.setViewportSize({ width, height: 844 });
    for (const scale of [100, 125, 150, 200]) {
      await page.evaluate(
        (scale) => (document.documentElement.style.fontSize = scale + '%'),
        scale,
      );
      const issues = await page
        .locator(
          '.mast a, .mast [data-open-modal], .theme-toggle, .sl-menu-button',
        )
        .evaluateAll((elements) => {
          let right = 0;
          return elements
            .filter((el) => {
              const rect = el.getBoundingClientRect();
              if (!rect.width) return false;
              const hit = document.elementFromPoint(
                rect.x + rect.width / 2,
                rect.y + rect.height / 2,
              );
              const overlap = rect.x < right || rect.right > innerWidth;
              right = rect.right;
              return overlap || !el.contains(hit);
            })
            .map((el) => el.getAttribute('aria-label') || el.textContent);
        });
      expect(issues, `${width} px at ${scale}%`).toEqual([]);
      if (scale === 100) {
        const pixels = await page
          .locator('[data-graph] text')
          .first()
          .evaluate(
            (el: SVGTextElement) =>
              parseFloat(getComputedStyle(el).fontSize) * el.getScreenCTM()!.a,
          );
        expect(pixels).toBeGreaterThanOrEqual(13);
      }
    }
  }
});
