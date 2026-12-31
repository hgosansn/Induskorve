export type Point = [number, number];
export const iso = (x: number, y: number, z = 0): Point => [
  (x - y) * 27,
  (x + y) * 13.5 - z,
];

export function createGeometry(ctx: CanvasRenderingContext2D) {
  function polygon(points: Point[], fill: string, stroke?: string) {
    ctx.beginPath();
    points.forEach((point, i) =>
      i ? ctx.lineTo(...point) : ctx.moveTo(...point),
    );
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.lineWidth = 0.45;
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
  }
  function line(a: Point, b: Point, color: string, width = 0.65) {
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  return { line, polygon };
}
export function homeZoom(width: number, height: number) {
  // On narrow displays keep a street block large enough to interact with.
  return Math.min(3.5, Math.min(Math.max(1.05, width / 870), height / 570));
}
