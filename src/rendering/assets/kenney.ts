import commercial from './kenney/commercial.webp';
import industrial from './kenney/industrial.webp';
import roads from './kenney/roads.webp';
import people from './kenney/mini-characters.webp';
import frames from './kenney/frames.json';

const urls = { commercial, industrial, roads, 'mini-characters': people };
export type Pack = keyof typeof frames;
export type Sprite<P extends Pack> = keyof (typeof frames)[P];
type Frame = Pick<
  (typeof frames)['commercial']['building-a'],
  'left' | 'top' | 'w' | 'h' | 'anchor' | 'ppm'
> & { solar?: (typeof frames)['industrial']['building-a']['solar'] };
const decoded = new Map<Pack, HTMLImageElement>();
const started = new Set<Pack>();

export function sheet(pack: Pack) {
  if (!started.has(pack) && typeof Image !== 'undefined') {
    started.add(pack);
    const image = new Image();
    image.src = urls[pack];
    void image
      .decode()
      .then(() => {
        decoded.set(pack, image);
        window.dispatchEvent(new Event('induskorve:asset-ready'));
      })
      .catch(() => console.error('Could not decode Kenney sheet', pack));
  }
  return decoded.get(pack);
}

export const pixelsPerTile = 27 * Math.SQRT2;
export const verticalScale = pixelsPerTile * Math.sqrt(0.75);

// Anchor sprites at ground centre. Span is the longer footprint side in tiles.
export function stamp<P extends Pack>(
  ctx: CanvasRenderingContext2D,
  pack: P,
  name: Sprite<P>,
  [x, y]: [number, number],
  span: number,
  panels = 0,
) {
  const image = sheet(pack);
  if (!image) return;
  const f = frames[pack][name] as Frame;
  const scale = (span * pixelsPerTile) / f.ppm;
  ctx.drawImage(
    image,
    f.left,
    f.top,
    f.w,
    f.h,
    x - (f.w * scale) / 2,
    y - f.anchor * scale,
    f.w * scale,
    f.h * scale,
  );
  if (panels && f.solar) {
    const overlay = f.solar[panels - 1];
    if (overlay)
      ctx.drawImage(
        image,
        overlay.left,
        overlay.top,
        overlay.w,
        overlay.h,
        x + (overlay.x - f.w / 2) * scale,
        y + (overlay.y - f.anchor) * scale,
        overlay.w * scale,
        overlay.h * scale,
      );
  }
}
