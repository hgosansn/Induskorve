// Run against the local Vite development server. Time just Canvas submission,
// excluding the simulation, initial world projection, asset decode and compositor.
import { chromium } from 'playwright';
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
  });
  await page.route('**/benchmark.html', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<canvas width="1280" height="800"></canvas>',
    }),
  );
  await page.goto(
    new URL('/benchmark.html', process.env.BENCH_URL ?? 'http://127.0.0.1:5173')
      .href,
  );
  const results = await page.evaluate(async () => {
    await import('/src/app/palette.css');
    const { createArtwork } = await import('/src/rendering/canvas/artwork.js');
    const { projectWorld } =
      await import('/src/rendering/canvas/view-model.ts');
    const { sheet } = await import('/src/rendering/assets/kenney.ts');
    const { syncWalkers } =
      await import('/src/rendering/canvas/pedestrians.ts');
    const packs = ['commercial', 'industrial', 'roads', 'mini-characters'];
    for (let i = 0; !packs.map(sheet).every(Boolean); i++) {
      if (i > 300) throw Error('Missing sheets');
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    const ctx = document.querySelector('canvas').getContext('2d');
    const art = createArtwork(ctx);
    const buildings = [],
      appearances = [];
    for (let y = -33; y <= 33; y++)
      for (let x = -33; x <= 33; x++) {
        if (x % 4 === 0 || y % 4 === 0) continue;
        const id = buildings.length + 1;
        const type = [
          'factory',
          'power',
          'warehouse',
          'residential',
          'shop',
          'skyscraper',
        ][id % 6];
        buildings.push({ id, x, y, type, on: true });
        appearances.push({
          buildingId: id,
          height: 68,
          seed: (id % 101) / 101,
        });
      }
    const world = projectWorld({
      version: 3,
      citizens: [],
      buildings,
      appearances,
    });
    const frame = {
      ...world,
      W: 1280,
      H: 800,
      dpr: 1,
      zoom: 3,
      panX: 0,
      panY: 0,
      mode: 'inspect',
      clock: 0,
      grid: false,
      hover: null,
      selected: null,
      citizen: null,
      layer: 'off',
      walkers: syncWalkers([], [], world),
    };
    const counts = async () => {
      const { createRenderWindow } =
        await import('/src/rendering/canvas/render-window.ts');
      const select = createRenderWindow();
      return [1, 1.5, 3].map((zoom) => {
        const area = select({ ...frame, zoom });
        return {
          zoom,
          buildings: area.buildings.length,
          tiles: area.tiles.length,
          links: area.links.length,
        };
      });
    };
    const report = {
      buildings: buildings.length,
      tiles: world.terrain.size,
      links: world.links.length,
    };
    for (const scenario of ['stationary', 'pan', 'networks']) {
      const times = [];
      frame.layer = scenario === 'networks' ? 'all' : 'off';
      for (let i = 0; i < 70; i++) {
        await new Promise(requestAnimationFrame);
        frame.clock += 1 / 30;
        if (scenario === 'pan') {
          frame.panX = i * 8;
          frame.panY = -i * 3;
        }
        const start = performance.now();
        art.draw(frame);
        if (i >= 10) times.push(performance.now() - start);
      }
      times.sort((a, b) => a - b);
      report[scenario] = {
        medianMs: +times[29].toFixed(2),
        p95Ms: +times[56].toFixed(2),
        maxMs: +times[59].toFixed(2),
      };
    }
    report.buffer = await counts();
    art.dispose();
    return report;
  });
  console.log(JSON.stringify(results, null, 2));
} finally {
  await browser.close();
}
