import { beyondMargin, windowPadding } from './render-margin';
import { tileKey, type Position } from '../../domain/city/model';
import type { RenderFrame } from './view-model';
import { buildingLayout } from './building-layout';
import { streetScenery } from './street-scenery';

export interface Bounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

// Tile centres project to ((x-y)*27, (x+y+1)*13.5). Walk only the rows
// and columns within the view, using the existing tile maps as spatial indexes.
export function tilesInBounds<T extends Position>(
  map: Map<string, T>,
  box: Bounds,
) {
  const first = Math.ceil(box.left / 27),
    last = Math.floor(box.right / 27);
  const start = Math.ceil(box.top / 13.5) - 1,
    end = Math.floor(box.bottom / 13.5) - 1;
  const found: T[] = [];
  // A sparse island at minimum zoom may be much cheaper to scan directly.
  if ((last - first + 1) * (end - start + 1) > map.size * 4) {
    for (const tile of map.values()) {
      const sum = tile.x + tile.y,
        diff = tile.x - tile.y;
      if (sum >= start && sum <= end && diff >= first && diff <= last)
        found.push(tile);
    }
    return found.sort((a, b) => a.x + a.y - (b.x + b.y) || a.x - b.x);
  }
  for (let sum = start; sum <= end; sum++) {
    for (let diff = first + ((sum - first) & 1); diff <= last; diff += 2) {
      const tile = map.get(tileKey((sum + diff) / 2, (sum - diff) / 2));
      if (tile) found.push(tile);
    }
  }
  return found;
}

// The tallest tower projects to 102 units. Allow space for the roof and smoke.
export const maxRise = 160;

export function createRenderWindow() {
  let previous: ReturnType<typeof prepare> | undefined;
  let keys: unknown[] = [];
  return (frame: RenderFrame) => {
    const next = [
      frame.W,
      frame.H,
      frame.dpr,
      frame.zoom,
      frame.terrain,
      frame.buildings,
      frame.streets,
      frame.links,
      frame.previewOnly,
    ];
    if (
      !previous ||
      next.some((v, i) => v !== keys[i]) ||
      beyondMargin(frame.panX - previous.panX, previous.padX) ||
      beyondMargin(frame.panY - previous.panY, previous.padY)
    ) {
      previous = prepare(frame);
      keys = next;
    }
    return previous;
  };
}

function prepare(frame: RenderFrame) {
  const { W, H, panX, panY, zoom, previewOnly } = frame;
  // Half a viewport of total overscan on each axis, shared by both edges.
  const padX = previewOnly ? 0 : windowPadding(W),
    padY = previewOnly ? 0 : windowPadding(H);
  const left = (-W * 0.53 - panX - padX) / zoom,
    top = (-H * 0.53 - panY - padY) / zoom;
  const right = left + (W + 2 * padX) / zoom,
    bottom = top + (H + 2 * padY) / zoom;
  const tiles = tilesInBounds(frame.terrain, {
    left: left - 33,
    right: right + 33,
    top: top - 25,
    bottom: bottom + 34,
  });
  const buildings = tilesInBounds(frame.buildings, {
    left: left - 45,
    right: right + 45,
    top: top - 30,
    bottom: bottom + maxRise,
  }).filter(
    (b) => (b.x + b.y + 1) * 13.5 - bottom <= buildingLayout(b).height + 52,
  );
  const nearby = (p: Position) => {
    const x = (p.x - p.y) * 27,
      y = (p.x + p.y) * 13.5;
    return (
      x >= left - 24 && x <= right + 24 && y >= top - 12 && y <= bottom + 32
    );
  };
  const scenery = previewOnly ? undefined : streetScenery(frame.streets);
  const lamps = scenery?.lamps.filter(nearby) ?? [];
  const props = scenery?.props.filter(nearby) ?? [];
  // Keep crossing links even when both endpoints are outside. Include sag,
  // freight arcs and the offsets between tile centres and connection ports.
  const links = frame.links.filter(({ from, to }) => {
    const ax = (from.x - from.y) * 27,
      ay = (from.x + from.y + 1) * 13.5;
    const bx = (to.x - to.y) * 27,
      by = (to.x + to.y + 1) * 13.5;
    return (
      Math.max(ax, bx) >= left - 30 &&
      Math.min(ax, bx) <= right + 30 &&
      Math.max(ay, by) >= top - 50 &&
      Math.min(ay, by) <= bottom + 95
    );
  });
  return { panX, panY, padX, padY, tiles, buildings, lamps, props, links };
}
export type RenderWindow = ReturnType<typeof prepare>;
