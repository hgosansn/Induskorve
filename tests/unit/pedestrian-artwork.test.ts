import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createPedestrianRenderer,
  pedestrianAppearance,
} from '../../src/rendering/canvas/pedestrians';
import type { Walker } from '../../src/rendering/canvas/view-model';
import type { Palette } from '../../src/rendering/palette';

const palette = Object.fromEntries(
  [
    ...readFileSync('src/app/palette.css', 'utf8').matchAll(
      /--([\w-]+):\s*([^;]+);/g,
    ),
  ].map((m) => [m[1], m[2]!.trim()]),
) as Palette;
const walker = (phase = 0): Walker => ({
  x: 0,
  y: 0,
  tx: 1,
  ty: 0,
  phase,
  ambient: true,
  moving: false,
});
afterEach(() => vi.unstubAllGlobals());
function recording() {
  const calls: unknown[][] = [];
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    font: '',
    textAlign: '',
    textBaseline: '',
    save() {
      calls.push(['save']);
    },
    restore() {
      calls.push(['restore']);
    },
    translate(...args: number[]) {
      calls.push(['translate', ...args]);
    },
    scale(...args: number[]) {
      calls.push(['scale', ...args]);
    },
    beginPath() {
      calls.push(['begin']);
    },
    closePath() {
      calls.push(['close']);
    },
    moveTo(...args: number[]) {
      calls.push(['move', ...args]);
    },
    lineTo(...args: number[]) {
      calls.push(['line', ...args]);
    },
    fill() {
      calls.push(['fill', this.fillStyle]);
    },
    stroke() {
      calls.push(['stroke', this.strokeStyle, this.lineWidth]);
    },
    fillRect(...args: number[]) {
      calls.push(['rect', this.fillStyle, ...args]);
    },
    ellipse(...args: number[]) {
      calls.push(['ellipse', ...args]);
    },
    fillText(text: string, ...args: number[]) {
      calls.push(['label', text, ...args]);
    },
    drawImage(image: object, ...args: number[]) {
      calls.push(['image', image, ...args]);
    },
  };
  return {
    calls,
    ctx,
    draw: createPedestrianRenderer(
      ctx as unknown as CanvasRenderingContext2D,
      palette,
    ),
  };
}
describe('pedestrian identity and gait artwork', () => {
  it('keeps named and ambient appearances stable across routes, positions, names and frames', () => {
    const ambient = walker(0.31);
    const moved = { ...ambient, x: 100, y: -50, tx: 101 };
    expect(pedestrianAppearance(moved)).toEqual(pedestrianAppearance(ambient));
    const citizen = {
      ...ambient,
      ambient: false,
      person: { id: 'stable-id', name: 'First name' },
    };
    expect(
      pedestrianAppearance({
        ...citizen,
        phase: 900,
        person: { id: 'stable-id', name: 'Renamed' },
      }),
    ).toEqual(pedestrianAppearance(citizen));
  });
  it('distributes Mini Characters, heights and cadences through stable identities', () => {
    const appearances = Array.from({ length: 160 }, (_, i) =>
      pedestrianAppearance(walker(i * 0.31)),
    );
    expect(new Set(appearances.map((a) => a.kind)).size).toBe(14);
    // Keep every variant within the projected doorway height at 1×.
    expect(appearances.every(({ height }) => height >= 4 && height <= 5)).toBe(
      true,
    );
    expect(new Set(appearances.map((a) => a.height)).size).toBeGreaterThan(6);
    expect(new Set(appearances.map((a) => a.cadence)).size).toBeGreaterThan(5);
  });
  it('renders a still idle body and labels only named citizens without mutating walkers', () => {
    const w = walker(0.93),
      before = structuredClone(w),
      idle = recording();
    idle.draw(w, 0);
    const initial = structuredClone(idle.calls);
    idle.calls.length = 0;
    idle.draw(w, 50);
    expect(idle.calls).toEqual(initial);
    expect(w).toEqual(before);
    expect(idle.calls.some((c) => c[0] === 'label')).toBe(false);
    const named = recording();
    named.draw(
      { ...w, ambient: false, person: { id: 'citizen-1', name: 'Ada' } },
      0,
    );
    expect(named.calls.filter((c) => c[0] === 'label')).toEqual([
      ['label', 'Ada', 0, expect.any(Number), 38],
    ]);
  });
});
