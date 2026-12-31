import type { BuildingKind, BuildingDesign } from '../../domain/city/model';
import type { RenderBuilding } from './view-model';
import { verticalScale } from '../assets/kenney';
import frames from '../assets/kenney/frames.json';

// Hand-picked silhouettes. The saved design indexes a catalog, with no procedural mesh generation.
type Industrial = Extract<keyof typeof frames.industrial, `building-${string}`>;
type Commercial = Extract<keyof typeof frames.commercial, `building-${string}`>;
type RoleModel<K> = K extends 'power' | 'warehouse' | 'factory'
  ? Industrial
  : Commercial;
const catalog = {
  power: [
    'building-b',
    'building-c',
    'building-e',
    'building-f',
    'building-r',
    'building-l',
  ],
  factory: [
    'building-g',
    'building-p',
    'building-k',
    'building-t',
    'building-m',
    'building-n',
  ],
  warehouse: [
    'building-s',
    'building-q',
    'building-h',
    'building-i',
    'building-j',
    'building-o',
    'building-a',
    'building-d',
  ],
  residential: [
    'building-a',
    'building-b',
    'building-j',
    'building-f',
    'building-l',
    'building-n',
    'building-i',
    'building-m',
  ],
  shop: [
    'building-c',
    'building-e',
    'building-k',
    'building-h',
    'building-d',
    'building-g',
  ],
  skyscraper: [
    'building-skyscraper-a',
    'building-skyscraper-c',
    'building-skyscraper-e',
    'building-skyscraper-b',
    'building-skyscraper-d',
  ],
} as const satisfies { [K in BuildingKind]: readonly RoleModel<K>[] };

export const shapes = ['block', 'stepped', 'tower'] as const;
export function modelsFor(kind: BuildingKind, shape: BuildingDesign['shape']) {
  const list = catalog[kind],
    index = shapes.indexOf(shape);
  return list.slice(
    Math.floor((index * list.length) / 3),
    Math.floor(((index + 1) * list.length) / 3),
  );
}

export function modelFor(
  kind: BuildingKind,
  shape: BuildingDesign['shape'] | undefined,
  seed: number,
) {
  const list = modelsFor(
    kind,
    shape ?? shapes[Math.min(2, Math.floor(seed * 3))]!,
  );
  return list[Math.round(seed * 1_000_000) % list.length]!;
}

export function displayOpeningFor(model: ReturnType<typeof modelFor>) {
  if (!(model in frames.commercial)) return undefined;
  const source = frames.commercial[model as Commercial];
  return 'displayOpening' in source ? source.displayOpening : undefined;
}

function layoutFor(b: RenderBuilding) {
  const industrial =
    b.type === 'power' || b.type === 'factory' || b.type === 'warehouse';
  const model = modelFor(b.type, b.design?.shape, b.variant);
  const source = industrial
    ? frames.industrial[model as Industrial]
    : frames.commercial[model as Commercial];
  const size = Math.min(1, Math.max(0, (b.h - 24) / 61));
  const span =
    Math.min(industrial ? 0.68 : 0.78, 0.725 / source.depth) *
    (0.84 + size * 0.16);
  const width = source.width * span,
    depth = source.depth * span;
  const x = industrial ? 0.41 : 0.49,
    y = 0.46;
  return {
    displayOpening: displayOpeningFor(model),
    model,
    industrial,
    span,
    width,
    depth,
    x,
    y,
    height: source.height * span * verticalScale,
  };
}
// RenderBuilding objects are immutable and reused during unchanged ticks.
const layouts = new WeakMap<RenderBuilding, ReturnType<typeof layoutFor>>();
export function buildingLayout(b: RenderBuilding) {
  let layout = layouts.get(b);
  if (!layout) {
    layout = layoutFor(b);
    layouts.set(b, layout);
  }
  return layout;
}
export const roofHeight = (b: RenderBuilding) => buildingLayout(b).height;

// Power lines terminate at the crossarm of the same single-pole sprite we draw.
export const poleSpan = 0.187;
export function attachment(
  b: RenderBuilding,
  kind: 'power' | 'materials' | 'heat',
) {
  if (kind === 'power')
    return {
      x: b.x + 0.89,
      y: b.y + 0.68,
      z:
        poleSpan *
        verticalScale *
        frames.roads['electricity-pole-single'].height *
        0.94,
    };
  return {
    x: b.x + (kind === 'heat' ? 0.84 : 0.56),
    y: b.y + (kind === 'heat' ? 0.41 : 0.84),
    z: 3,
  };
}
