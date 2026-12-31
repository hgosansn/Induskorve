import { createCanvasLoop } from '../../rendering/canvas/frame-loop';
import { useEffect, useRef } from 'react';
import type { BuildingDraft } from '../../domain/city/model';
import { createArtwork } from '../../rendering/canvas/artwork.js';
import { projectWorld } from '../../rendering/canvas/view-model';
import { roofHeight } from '../../rendering/canvas/building-layout';

export function BuildingPreview({
  draft,
  active = true,
  className = 'h-64',
  maxZoom = 6,
}: {
  draft: BuildingDraft;
  active?: boolean;
  className?: string;
  maxZoom?: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current,
      ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    const art = createArtwork(ctx);
    const world = projectWorld({
      version: 3,
      citizens: [],
      buildings: [
        {
          id: 0,
          x: 0,
          y: 0,
          type: draft.kind,
          on: active,
          modules: draft.modules,
        },
      ],
      appearances: [
        {
          buildingId: 0,
          height: draft.height,
          seed: draft.seed,
          design: draft.design,
        },
      ],
    });
    world.terrain = new Map([['0,0', { x: 0, y: 0 }]]);
    for (const n of world.net.values()) n.active = active;
    const upper = Math.max(26, roofHeight(world.buildings.get('0,0')!));
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const draw = (time: number) => {
      // Layout size is stable during the dialog opening transform.
      const rect = { width: el.clientWidth, height: el.clientHeight },
        dpr = Math.min(devicePixelRatio, 2);
      if (rect.width <= 0 || rect.height <= 0) return;
      if (
        el.width !== Math.round(rect.width * dpr) ||
        el.height !== Math.round(rect.height * dpr)
      ) {
        el.width = Math.round(rect.width * dpr);
        el.height = Math.round(rect.height * dpr);
      }
      const zoom = Math.min(
        maxZoom,
        (rect.width - 36) / 56,
        (rect.height - 32) / (upper + 36),
      );
      art.draw({
        ...world,
        W: rect.width,
        H: rect.height,
        dpr,
        zoom,
        panX: -rect.width * 0.03,
        panY: -rect.height * 0.03 + (upper / 2 - 18) * zoom,
        clock: reduced.matches ? 0 : time / 1000,
        mode: 'inspect',
        grid: false,
        hover: null,
        selected: null,
        citizen: null,
        layer: 'off',
        walkers: [],
        previewOnly: true,
      });
    };
    const loop = createCanvasLoop(el, draw, () => !reduced.matches);
    const resize = new ResizeObserver(() => loop.invalidate());
    resize.observe(el);
    const preference = () => loop.invalidate();
    reduced.addEventListener('change', preference);
    return () => {
      loop.dispose();
      resize.disconnect();
      reduced.removeEventListener('change', preference);
      art.dispose();
    };
  }, [draft, active, maxZoom]);
  return (
    <canvas
      ref={canvas}
      aria-label="Configured building preview"
      className={`${className} w-full rounded-2xl`}
    />
  );
}
