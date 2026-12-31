import { describe, expect, it } from 'vitest';
import {
  projectWorld,
  type RenderFrame,
} from '../../src/rendering/canvas/view-model';
import {
  createRenderWindow,
  tilesInBounds,
} from '../../src/rendering/canvas/render-window';
import { iso } from '../../src/rendering/canvas/geometry';
import { framedTower } from '../../src/domain/city/model';

function makeFrame(): RenderFrame {
  const plots = [
    [0, 0],
    [4, -4],
    [14, -14],
    [-14, 14],
    [5, 5],
    [40, 40],
  ] as const;
  const world = projectWorld({
    version: 3,
    citizens: [],
    buildings: plots.map(([x, y], id) => ({
      x,
      y,
      id,
      type: 'skyscraper',
      on: true,
    })),
    appearances: plots.map((_, buildingId) => ({
      buildingId,
      height: 85,
      seed: framedTower.seed,
      design: {
        shape: framedTower.shape,
        display: 'animated',
        balcony: false,
        stacks: false,
      },
    })),
  });
  return {
    ...world,
    W: 600,
    H: 300,
    panX: 0,
    panY: 0,
    dpr: 1,
    zoom: 2,
    clock: 0,
    mode: 'inspect',
    layer: 'off',
    grid: false,
    selected: null,
    hover: null,
    walkers: [],
    citizen: null,
  };
}
describe('buffered isometric rendering', () => {
  it('queries the same tiles as projection, including negative coordinates and edges', () => {
    const { terrain } = makeFrame();
    for (const size of [13.5, 27, 64, 1000]) {
      const box = { left: -size, top: -size, right: size, bottom: size };
      const expected = [...terrain.values()]
        .filter((p) => {
          const [x, y] = iso(p.x + 0.5, p.y + 0.5);
          return Math.abs(x) <= size && Math.abs(y) <= size;
        })
        .sort((a, b) => a.x + a.y - (b.x + b.y) || a.x - b.x);
      expect(tilesInBounds(terrain, box)).toEqual(expected);
    }
  });
  it('prepares nearby buildings and tall roofs, reuses small pans and unloads distant plots', () => {
    const frame = makeFrame(),
      select = createRenderWindow();
    const first = select(frame);
    expect(first.padX).toBe(150);
    expect(first.padY).toBe(75);
    // Plot 1 is to the right of the viewport. Plot 4 has only its roof visible.
    expect(first.buildings.map((b) => b.id)).toEqual([0, 1, 4]);
    expect(first.tiles.length).toBeLessThan(frame.terrain.size);
    expect(select({ ...frame, panX: -70, panY: 10 })).toBe(first);
    const moved = select({ ...frame, panX: -1512 });
    expect(moved.buildings.map((b) => b.id)).toEqual([2]);
    expect(select(frame).buildings).toEqual(first.buildings);
    expect(select({ ...frame, zoom: 0.35 }).buildings.length).toBeGreaterThan(
      first.buildings.length,
    );
    expect(select({ ...frame, W: 900 }).padX).toBe(225);
    expect(select({ ...frame, buildings: new Map() }).buildings).toHaveLength(
      0,
    );
    expect(frame.buildings.size).toBe(6);
  });
  it('retains links across the view even with both endpoints offscreen', () => {
    const frame = makeFrame();
    const from = frame.buildings.get('14,-14')!,
      to = frame.buildings.get('-14,14')!;
    const link = { from, to, kind: 'power', weight: 1, active: true } as const;
    frame.links = [link, { ...link, to: from }];
    const view = createRenderWindow()(frame);
    expect(view.links).toEqual([link]);
    expect(view.buildings).not.toContain(from);
    expect(view.buildings).not.toContain(to);
  });
});
