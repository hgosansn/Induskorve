import type { PedestrianAppearance } from '../canvas/pedestrians';
import type { Walker } from '../canvas/view-model';
import { sheet } from './kenney';
import frames from './kenney/frames.json';

export const characters = Object.keys(
  frames['mini-characters'],
) as (keyof (typeof frames)['mini-characters'])[];

export function paintDetailedPedestrian(
  ctx: CanvasRenderingContext2D,
  walker: Walker,
  appearance: PedestrianAppearance,
  time: number,
  facing: number,
) {
  const image = sheet('mini-characters');
  if (!image) return false;
  const f = frames['mini-characters'][appearance.kind];
  const moving = walker.moving && !walker.held && (walker.wait ?? 0) <= 0;
  const row = moving
    ? 1 + (Math.floor(time * appearance.cadence + (appearance.seed % 8)) % 8)
    : 0;
  const scale = appearance.height / (f.ppm * Math.sqrt(0.75));
  ctx.save();
  // Kenney characters face lower left in the baked view.
  ctx.scale(-facing, 1);
  ctx.drawImage(
    image,
    f.left,
    row * f.h,
    f.w,
    f.h,
    (-f.w * scale) / 2,
    -f.anchor * scale,
    f.w * scale,
    f.h * scale,
  );
  ctx.restore();
  return true;
}
