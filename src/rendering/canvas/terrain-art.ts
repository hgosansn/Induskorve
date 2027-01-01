import { tileKey } from '../../domain/city/model';
import type { Palette } from '../palette';
import type { RenderWindow } from './render-window';
import type { RenderFrame } from './view-model';
import { paintRoad } from './streets';
import { sheet } from '../assets/kenney';
import { streetHash } from './street-scenery';
import { createGeometry, iso, type Point } from './geometry';

const bankHeight = 7;

// Walk clockwise from one exposed midpoint to the next. (nx, ny) points to water.
function traceFoam(
  path: Path2D,
  terrain: RenderFrame['terrain'],
  x: number,
  y: number,
  nx: number,
  ny: number,
) {
  const dx = -ny,
    dy = nx;
  const level = nx + ny > 0 ? bankHeight : -1;
  const mx = x + (1 + nx) / 2,
    my = y + (1 + ny) / 2;
  path.moveTo(...iso(mx, my, -level));
  const landAhead = terrain.has(tileKey(x + dx, y + dy));
  if (landAhead && !terrain.has(tileKey(x + dx + nx, y + dy + ny))) {
    path.lineTo(...iso(mx + dx, my + dy, -level));
    return;
  }
  const turn = landAhead ? -1 : 1;
  const nextLevel = (dx + dy) * turn > 0 ? bankHeight : -1;
  const cx = mx + dx / 2,
    cy = my + dy / 2;
  const end = iso(cx - (turn * nx) / 2, cy - (turn * ny) / 2, -nextLevel);
  // Projected banks have slopes ±1/2. Their intersection shifts sideways
  // where the foam passes from the raised back edge to the base of the sand.
  const [u, v] = iso(cx, cy, -(nextLevel + level) / 2);
  const tip = u + (nx ? level - nextLevel : nextLevel - level);
  const inlet = landAhead && nextLevel !== level;
  path.arcTo(tip, v, ...end, inlet ? 2 : 6);
  path.lineTo(...end);
  // Cover the narrow gap between the inside curve and the foot of the bank.
  if (inlet) {
    path.lineTo(tip, v);
    path.closePath();
  }
}

interface Tree {
  x: number;
  y: number;
  scale: number;
  light: boolean;
}

export function createTreeRenderer(ctx: CanvasRenderingContext2D, p: Palette) {
  const { polygon } = createGeometry(ctx);
  return ({ x, y, scale, light }: Tree) => {
    ctx.save();
    ctx.translate(...iso(x, y));
    ctx.scale(scale, scale);
    ctx.fillStyle = p.trunk;
    ctx.fillRect(-0.9, -6, 1.8, 6);
    const top: Point = [0, -16],
      mid: Point = [-1, -9],
      base: Point = [0, -3];
    polygon(
      [[-5, -10], top, mid, base, [-4, -5]],
      light ? p['leaf-light'] : p.leaf,
    );
    polygon(
      [top, [4, -12], [5, -7], [3, -4], base, mid],
      light ? p.leaf : p['leaf-shadow'],
    );
    polygon(
      [[-5, -10], [-3, -14], top, [4, -12], mid],
      light ? p['ground-alt'] : p['leaf-light'],
    );
    ctx.restore();
  };
}

function createTerrainPainter(ctx: CanvasRenderingContext2D, p: Palette) {
  const { polygon, line } = createGeometry(ctx);
  function oval(x: number, y: number, w: number, h: number, color: string) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  return (frame: RenderFrame, view: RenderWindow) => {
    // Cache shadows with the ground, but sort each trunk and crown at its roots.
    const trees: Tree[] = [];
    function tree(x: number, y: number, scale: number, light: boolean) {
      trees.push({ x, y, scale, light });
      const [u, v] = iso(x, y);
      oval(u + 2 * scale, v, 6 * scale, 2.4 * scale, p['leaf-shadow'] + '55');
    }
    const { terrain, buildings, grid, previewOnly, streets } = frame;
    const { tiles } = view;
    if (!previewOnly) {
      ctx.save();
      ctx.setTransform(frame.dpr, 0, 0, frame.dpr, 0, 0);
      // Anchor waves to the island across buffer refreshes.
      const ox = view.panX + view.padX,
        oy = view.panY + view.padY;
      ctx.translate(ox, oy);
      ctx.lineCap = 'round';
      for (
        let j = Math.floor(-oy / 62);
        j < (frame.H + 2 * view.padY - oy) / 62;
        j++
      )
        for (
          let i = Math.floor((-ox - 24) / 113);
          i < (frame.W + 2 * view.padX - ox) / 113;
          i++
        ) {
          const seed = streetHash(i, j, 7);
          const x = i * 113 + (seed % 97),
            y = j * 62 + (seed % 53);
          line([x, y], [x + 10 + (seed % 17), y], p.wave + '99', 3);
          if (seed % 3 === 0)
            line([x + 12, y + 7], [x + 21, y + 7], p.wave + '99', 2);
        }
      ctx.restore();
    }
    // The near shore washes over the banks. The plots hide the far shore's inner edge.
    ctx.save();
    ctx.lineJoin = ctx.lineCap = 'round';
    const foam = new Path2D();
    for (const { x, y } of tiles) {
      const left = !terrain.has(tileKey(x - 1, y)),
        right = !terrain.has(tileKey(x, y - 1)),
        front = !terrain.has(tileKey(x + 1, y)),
        side = !terrain.has(tileKey(x, y + 1));
      if (!left && !right && !front && !side) continue;
      const b = iso(x + 1, y),
        c = iso(x + 1, y + 1),
        d = iso(x, y + 1);
      if (previewOnly) {
        polygon([iso(x, y), b, c, d], '');
        ctx.strokeStyle = p.steel;
        ctx.lineWidth = 7;
        ctx.stroke();
      } else {
        if (right) traceFoam(foam, terrain, x, y, 0, -1);
        if (front) traceFoam(foam, terrain, x, y, 1, 0);
        if (side) traceFoam(foam, terrain, x, y, 0, 1);
        if (left) traceFoam(foam, terrain, x, y, -1, 0);
      }
      const edge = (u: Point, v: Point, color: string) => {
        const down = ([x, y]: Point, d: number): Point => [x, y + d];
        polygon([u, v, down(v, bankHeight), down(u, bankHeight)], color, color);
        polygon([u, v, down(v, 2), down(u, 2)], p.grass);
      };
      if (front) edge(b, c, p['sand-shadow']);
      if (side) edge(c, d, p.sand);
    }
    ctx.strokeStyle = p.foam;
    ctx.lineWidth = 2.3;
    ctx.stroke(foam);
    ctx.restore();
    for (const { x, y, exposure } of tiles) {
      const key = tileKey(x, y),
        street = !previewOnly && streets.roads.get(key),
        occupied = buildings.has(key);
      const seed = streetHash(x, y, 17);
      const base = street
        ? p.road
        : occupied
          ? p['concrete-light']
          : seed % 4
            ? p.ground
            : p['ground-alt'];
      const corners = [
        iso(x, y),
        iso(x + 1, y),
        iso(x + 1, y + 1),
        iso(x, y + 1),
      ];
      polygon(corners, base, base);
      if (street) paintRoad(ctx, street);
      else if (occupied) {
        polygon(
          [
            iso(x + 0.08, y + 0.09),
            iso(x + 0.97, y + 0.09),
            iso(x + 0.97, y + 0.84),
            iso(x + 0.08, y + 0.84),
          ],
          p.concrete,
        );

        line(iso(x + 0.12, y + 0.91), iso(x + 0.41, y + 0.91), p.card, 1);
        line(iso(x + 0.48, y + 0.91), iso(x + 0.77, y + 0.91), p.card, 1);
      } else {
        const [u, v] = iso(x + 0.5, y + 0.5);
        for (let i = 0; i < 4; i++)
          oval(
            u + ((seed >> (i * 4)) & 15) - 8,
            v + ((seed >> (i * 5)) & 7) - 4,
            1.25,
            0.67,
            i === 0 && seed % 5 === 1 ? p.card : p.grass,
          );
        if (seed % 4 !== 0) {
          tree(x + 0.35, y + 0.35, 0.76 + (seed % 8) * 0.065, !!(seed & 4));
          if (seed % 3 === 0) tree(x + 0.72, y + 0.3, 0.65, !(seed & 4));
          if (seed % 5 === 0) tree(x + 0.4, y + 0.75, 0.58, true);
        }
      }
      if (exposure) {
        ctx.save();
        ctx.globalAlpha = Math.min(0.25, exposure * 0.018);
        polygon(corners, p.soot);
        ctx.restore();
      }
      if (grid) polygon(corners, '', p.ink + '70');
    }
    return trees;
  };
}
// Rasterize static terrain only when the view, streets, exposure or atlas changes.
export function createTerrainRenderer(
  ctx: CanvasRenderingContext2D,
  p: Palette,
) {
  const surface = document.createElement('canvas');
  const target = surface.getContext('2d')!;
  const paint = createTerrainPainter(target, p);
  let previous: unknown[] = [];
  let trees: Tree[] = [];
  return (frame: RenderFrame, view: RenderWindow) => {
    if (frame.W <= 0 || frame.H <= 0) return [];
    const keys = [view, frame.grid, sheet('roads')];
    const { dpr, W, H } = frame;
    if (keys.some((key, i) => key !== previous[i])) {
      previous = keys;
      const width = Math.ceil((W + 2 * view.padX) * dpr),
        height = Math.ceil((H + 2 * view.padY) * dpr);
      if (surface.width !== width || surface.height !== height) {
        surface.width = width;
        surface.height = height;
      } else {
        target.setTransform(1, 0, 0, 1, 0, 0);
        target.clearRect(0, 0, width, height);
      }
      target.setTransform(dpr, 0, 0, dpr, 0, 0);
      target.translate(
        W * 0.53 + view.panX + view.padX,
        H * 0.53 + view.panY + view.padY,
      );
      target.scale(frame.zoom, frame.zoom);
      trees = paint(frame, view);
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const sx = (view.padX + view.panX - frame.panX) * dpr;
    const sy = (view.padY + view.panY - frame.panY) * dpr;
    ctx.drawImage(surface, sx, sy, W * dpr, H * dpr, 0, 0, W * dpr, H * dpr);
    ctx.restore();
    return trees;
  };
}
