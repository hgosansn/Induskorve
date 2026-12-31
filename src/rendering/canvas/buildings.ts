import { solarCount } from '../../domain/city/catalog';
import { stamp, verticalScale, type Sprite } from '../assets/kenney';
import frames from '../assets/kenney/frames.json';
import type { Palette } from '../palette';
import { iso } from './geometry';
import { attachment, buildingLayout, poleSpan } from './building-layout';
import type { RenderBuilding } from './view-model';

interface Options {
  selected: boolean;
  ghost: boolean;
  display?: (
    x: number,
    y: number,
    width: number,
    z: number,
    height: number,
  ) => void;
}

export function createBuildingRenderer(
  ctx: CanvasRenderingContext2D,
  p: Palette,
) {
  return (
    b: RenderBuilding,
    active: boolean,
    time: number,
    options: Options,
  ) => {
    const { industrial, model, x, y, width, depth, span, displayOpening } =
      buildingLayout(b);
    const at = (u: number, v: number, z = 0) => iso(b.x + u, b.y + v, z);
    const accent =
      b.type === 'power'
        ? p.power
        : b.type === 'factory'
          ? p.production
          : p.materials;
    const modules = b.modules ?? [];
    ctx.save();
    if (options.ghost) ctx.globalAlpha *= 0.62;
    if (options.selected) {
      ctx.beginPath();
      for (const point of [at(0, 0), at(1, 0), at(1, 1), at(0, 1)])
        ctx.lineTo(...point);
      ctx.closePath();
      ctx.fillStyle = accent + '55';
      ctx.fill();
      ctx.strokeStyle = p.card;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    const equipment = (
      name: Sprite<'industrial'>,
      u: number,
      v: number,
      scale: number,
      z = 0,
    ) => stamp(ctx, 'industrial', name, at(u, v, z), scale);
    if (!active) ctx.globalAlpha *= 0.74;
    if (industrial)
      stamp(
        ctx,
        'industrial',
        model as Sprite<'industrial'>,
        at(x, y),
        span,
        b.type === 'warehouse' ? solarCount(modules) : 0,
      );
    else
      stamp(ctx, 'commercial', model as Sprite<'commercial'>, at(x, y), span);

    // The sprite supplies the raised bezel. Project only its recessed insert,
    // using the same normalized model coordinates and scale as the sprite.
    if (options.display && displayOpening) {
      const slot = displayOpening;
      options.display(
        b.x + x + span * slot.x,
        b.y + y + span * slot.y,
        span * slot.width,
        span * slot.z * verticalScale,
        span * slot.height * verticalScale,
      );
    }
    if (b.design?.balcony)
      stamp(
        ctx,
        'commercial',
        'detail-awning',
        at(x, y + depth / 2 + 0.033),
        Math.min(width * 0.55, 0.2),
      );

    if (b.type === 'power') {
      equipment('chimney-large', 0.845, 0.42, 0.19);
      if (modules.includes('turbine')) equipment('windmill', 0.84, 0.17, 0.22);
      if (modules.includes('heat-exchanger'))
        equipment('detail-tank', 0.67, 0.85, 0.25);
    } else if (b.type === 'factory') {
      const stack = modules.includes('scrubber')
        ? 'chimney-small'
        : 'chimney-medium';
      const size = stack === 'chimney-small' ? 0.17 : 0.14;
      equipment(stack, 0.845, 0.41, size);
      if (modules.includes('furnace'))
        equipment('detail-tank-large', 0.84, 0.17, 0.18);
      if (active) {
        const [sx, sy] = at(
          0.845,
          0.41,
          size * verticalScale * frames.industrial[stack].height,
        );
        ctx.save();
        ctx.fillStyle = p.card;
        const alpha = ctx.globalAlpha;
        for (let i = 0; i < 4; i++) {
          const phase = (time * 0.45 + b.variant + i / 4) % 1;
          ctx.globalAlpha = alpha * (1 - phase) * 0.67;
          ctx.beginPath();
          ctx.arc(
            sx + phase * phase * 7,
            sy - phase * 13,
            1.3 + phase * 2.7,
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
        ctx.restore();
      }
    } else if (b.type === 'warehouse') {
      if (modules.includes('loading-bay'))
        equipment('shipping-container-b', 0.83, 0.4, 0.21);
      const count = Math.min(3, Math.ceil((b.stock ?? 0) / 50));
      for (let i = 0; i < count; i++)
        equipment(
          i === 1 ? 'shipping-container-c' : 'shipping-container-a',
          0.61,
          0.84,
          0.24,
          i *
            verticalScale *
            0.24 *
            frames.industrial['shipping-container-a'].height,
        );
    }
    const grid = attachment(b, 'power');
    stamp(
      ctx,
      'roads',
      'electricity-pole-single',
      iso(grid.x, grid.y),
      poleSpan,
    );
    if (industrial) {
      const [sx, sy] = at(0.73, 0.88);
      ctx.fillStyle = active ? accent : p.steel;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 3, sy + 1.5);
      ctx.lineTo(sx + 1, sy + 2.5);
      ctx.lineTo(sx - 2, sy + 1);
      ctx.fill();
    }
    ctx.restore();
  };
}
