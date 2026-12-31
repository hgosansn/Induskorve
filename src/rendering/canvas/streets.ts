import type { StreetTile } from '../../domain/city/streets';
import { stamp, verticalScale, type Sprite } from '../assets/kenney';
import frames from '../assets/kenney/frames.json';
import { iso } from './geometry';
import type { LampFixture, StreetProp } from './street-scenery';

// Index by N/E/S/W bits. The GLBs are rendered at quarter turns before projection.
const roads: Sprite<'roads'>[] = [
  'road-square',
  'road-end-3',
  'road-end-0',
  'road-bend-square-2',
  'road-end-1',
  'road-straight-1',
  'road-bend-square-3',
  'road-intersection-path-3',
  'road-end-2',
  'road-bend-square-1',
  'road-straight-0',
  'road-intersection-path-2',
  'road-bend-square-0',
  'road-intersection-path-1',
  'road-intersection-path-0',
  'road-crossroad-path',
];
export function roadModel(arms: boolean[]) {
  return roads[
    arms.reduce((mask, open, i) => (open ? mask | (1 << i) : mask), 0)
  ]!;
}

export function paintRoad(ctx: CanvasRenderingContext2D, tile: StreetTile) {
  stamp(
    ctx,
    'roads',
    roadModel(tile.arms),
    iso(tile.x + 0.5, tile.y + 0.5),
    1.01,
  );
}

export function createStreetLampRenderer(ctx: CanvasRenderingContext2D) {
  return (lamp: LampFixture) => {
    const name =
      lamp.kind === 'twin'
        ? 'light-square-double'
        : lamp.kind === 'capped'
          ? 'light-square'
          : 'light-curved';
    stamp(
      ctx,
      'roads',
      name,
      iso(lamp.x, lamp.y),
      (lamp.height * 0.85) / (verticalScale * frames.roads[name].height),
    );
  };
}
export function createStreetPropRenderer(ctx: CanvasRenderingContext2D) {
  return (prop: StreetProp) => {
    const name =
      prop.kind === 'route-post'
        ? 'road-sign-street'
        : prop.kind === 'cabinet'
          ? 'dumpster'
          : 'construction-cone';
    stamp(
      ctx,
      'roads',
      name,
      iso(prop.x, prop.y),
      name === 'dumpster' ? 0.14 : name === 'road-sign-street' ? 0.13 : 0.07,
    );
  };
}
