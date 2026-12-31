import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { BUILDINGS } from '../../src/domain/city/catalog';
import {
  defaultDraft,
  framedTower,
  type BuildingKind,
} from '../../src/domain/city/model';
import frames from '../../src/rendering/assets/kenney/frames.json';
import {
  buildingLayout,
  modelFor,
  modelsFor,
  shapes,
} from '../../src/rendering/canvas/building-layout';
import { roadModel } from '../../src/rendering/canvas/streets';

it('covers every full-detail building, preserving the model across previews, moves and retrofits', () => {
  const models = new Set<string>();
  for (const type of Object.keys(BUILDINGS) as BuildingKind[]) {
    for (const shape of shapes) {
      for (const [i, name] of modelsFor(type, shape).entries()) {
        const b = {
          id: 1,
          x: 0,
          y: 0,
          type,
          h: 85,
          on: true,
          design: { ...defaultDraft.design, shape },
          variant: i / 1e6,
        };
        const layout = buildingLayout(b);
        expect(layout.model).toBe(name);
        expect(
          buildingLayout({
            ...b,
            x: 5,
            y: -3,
            stock: 50,
            on: false,
            modules: [],
          }),
        ).toEqual(layout);
        expect(buildingLayout({ ...b, h: 24 }).height).toBeLessThan(
          layout.height,
        );
        const { x, y, width, depth, displayOpening } = layout;
        expect(x - width / 2).toBeGreaterThan(0.04);
        expect(x + width / 2).toBeLessThan(0.96);
        expect(y - depth / 2).toBeGreaterThan(0.04);
        expect(y + depth / 2).toBeLessThan(0.89);
        if (name === 'building-skyscraper-e') {
          const slot = displayOpening!;
          expect(slot.height / slot.width).toBeCloseTo(3, 1);
          expect(slot.x).toBeLessThan(0.5);
          expect((slot.z + slot.height) * layout.span).toBeLessThan(
            frames.commercial[name].height * layout.span,
          );
          expect(slot.y + slot.width).toBeLessThan(0.5);
          expect(
            modelFor('skyscraper', framedTower.shape, framedTower.seed),
          ).toBe(name);
        } else expect(displayOpening).toBeUndefined();
        models.add((layout.industrial ? 'industrial/' : 'commercial/') + name);
      }
    }
  }
  expect(models.size).toBe(39);
  for (const pack of ['industrial', 'commercial'] as const)
    for (const name of Object.keys(frames[pack]).filter((key) =>
      key.startsWith('building-'),
    ))
      expect(models.has(pack + '/' + name)).toBe(true);
});

it('matches each road connection mask to a rotated City Kit tile', () => {
  const seen = new Set<string>();
  for (let mask = 0; mask < 16; mask++) {
    const arms = [1, 2, 4, 8].map((bit) => Boolean(mask & bit));
    const name = roadModel(arms);
    const count = arms.filter(Boolean).length;
    const shape =
      count === 2
        ? arms[0] === arms[2]
          ? 'straight'
          : 'bend-square'
        : ['square', 'end', '', 'intersection-path', 'crossroad-path'][count];
    expect(name).toContain('road-' + shape);
    expect(frames.roads[name]).toBeDefined();
    seen.add(name);
  }
  expect(seen.size).toBe(16);
  expect(roadModel([true, false, true, false])).toBe('road-straight-1');
  expect(roadModel([false, true, false, true])).toBe('road-straight-0');
});

it('has local GLB sources, textures and CC0 notices for each sheet', () => {
  for (const [pack, entries] of Object.entries(frames)) {
    const dir = 'art/kenney/' + pack;
    expect(readFileSync(dir + '/License.txt', 'utf8')).toContain('CC0');
    expect(existsSync(dir + '/Textures/colormap.png')).toBe(true);
    for (const name of Object.keys(entries))
      expect(existsSync(dir + '/' + name.replace(/-[0-3]$/, '') + '.glb')).toBe(
        true,
      );
  }
});

it('has four registered solar overlays inside every storage sprite', () => {
  for (const shape of shapes)
    for (const model of modelsFor('warehouse', shape)) {
      const frame = frames.industrial[model as keyof typeof frames.industrial];
      if (!('solar' in frame)) throw Error('Missing panels for ' + model);
      expect(frame.solar).toHaveLength(4);
      for (const crop of frame.solar) {
        expect(crop.x).toBeGreaterThanOrEqual(0);
        expect(crop.y).toBeGreaterThanOrEqual(0);
        expect(crop.w * crop.h).toBeGreaterThan(0);
        expect(crop.x + crop.w).toBeLessThanOrEqual(frame.w);
        expect(crop.y + crop.h).toBeLessThanOrEqual(frame.h);
      }
    }
});
