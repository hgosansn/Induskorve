import type { Citizen } from '../../domain/city/model';
import { walkingRoute } from '../../domain/city/streets';
import type { RenderWorld, Walker } from './view-model';

import type { Palette } from '../palette';
import { iso } from './geometry';
import { characters, paintDetailedPedestrian } from '../assets/pedestrians';

export function syncWalkers(
  walkers: Walker[],
  citizens: readonly Citizen[],
  world: RenderWorld,
): Walker[] {
  const ids = new Set(citizens.map((c) => c.id));
  const nodes = [...world.streets.nodes.values()];
  if (!nodes.length) return [];
  const next = walkers.filter(
    (w) => w.ambient || (w.person && ids.has(w.person.id)),
  );
  const create = (i: number, person?: Citizen): Walker => {
    const value = person
      ? [...person.id].reduce((sum, c) => sum + c.charCodeAt(0), 0)
      : i;
    const owned = person && nodes.find((n) => n.stop && n.owner === person.id);
    const sidewalk = nodes.filter((n) => n.plotId === undefined);
    const spawn = sidewalk.length ? sidewalk : nodes;
    const p = owned || spawn[(i * 7) % spawn.length]!;
    return {
      x: p.x,
      y: p.y,
      tx: p.x,
      ty: p.y,
      node: p.id,
      phase: value * 0.31,

      person,
      ambient: !person,
      wait: i * 0.12,
    };
  };
  if (!next.some((w) => w.ambient))
    for (let i = 0; i < 24; i++) next.push(create(i));
  for (const citizen of citizens)
    if (!next.some((w) => w.person?.id === citizen.id))
      next.push(create(next.length, citizen));
  for (const w of next) {
    // Rehome only when construction invalidates the occupied path, not on ticks.
    if (
      !w.node ||
      !world.streets.nodes.has(w.node) ||
      (w.target && !world.streets.neighbors.get(w.node)?.includes(w.target))
    ) {
      const p = nodes.reduce((best, n) =>
        Math.hypot(n.x - w.x, n.y - w.y) <
        Math.hypot(best.x - w.x, best.y - w.y)
          ? n
          : best,
      );
      Object.assign(w, {
        x: p.x,
        y: p.y,
        tx: p.x,
        ty: p.y,
        node: p.id,
        target: undefined,
        route: [],
        moving: false,
      });
    }
    if (w.route?.some((id) => !world.streets.nodes.has(id))) w.route = [];
  }
  return next;
}

// Movement follows the same graph used to paint sidewalks and crossings.
export function advanceWalkers(
  walkers: Walker[],
  world: RenderWorld,
  dt: number,
) {
  const layout = world.streets;
  for (const w of walkers) {
    w.moving = false;
    if (w.held) continue;
    const temperament = Math.abs(Math.floor(w.phase * 100));
    if ((w.wait ?? 0) > 0) {
      w.wait = Math.max(0, w.wait! - dt);
      continue;
    }
    if (!w.node) continue;
    if (!w.target) {
      if (!w.route?.length) {
        w.trips = (w.trips ?? 0) + 1;
        const stops = [...layout.nodes.values()].filter(
          (n) => n.stop && n.id !== w.node,
        );
        const owned =
          w.person &&
          w.trips % 3 === 1 &&
          stops.find((n) => n.owner === w.person!.id);
        const destination =
          owned ||
          stops[
            Math.abs(Math.floor(w.phase * 100 + w.trips * 7)) % stops.length
          ];
        w.route = destination
          ? walkingRoute(layout, w.node, destination.id)
          : [];
        if (!w.route.length) {
          const options = layout.neighbors.get(w.node) ?? [];
          const next =
            options[
              Math.abs(Math.floor(w.phase * 100 + w.trips)) % options.length
            ];
          if (next) w.route = [next];
        }
      }
      const next = w.route.shift();
      if (!next || !layout.neighbors.get(w.node)?.includes(next)) {
        w.route = [];
        continue;
      }
      w.target = next;
      const p = layout.nodes.get(next)!;
      w.tx = p.x;
      w.ty = p.y;
    }
    const speed = 0.16 + (temperament % 7) * 0.008;
    const distance = Math.hypot(w.tx - w.x, w.ty - w.y),
      step = Math.min(distance, Math.max(0, dt) * speed);
    if (distance > 0) {
      w.x += ((w.tx - w.x) / distance) * step;
      w.y += ((w.ty - w.y) / distance) * step;
      w.moving = true;
      w.strollTime = (w.strollTime ?? 0) + step / speed;
    }
    if (step === distance) {
      w.x = w.tx;
      w.y = w.ty;
      w.node = w.target;
      w.target = undefined;
      if (layout.nodes.get(w.node!)?.stop) {
        w.wait = 5 + ((temperament + (w.trips ?? 0)) % 7);
        w.strollTime = 0;
        w.moving = false;
      } else if ((w.strollTime ?? 0) >= 12 + (temperament % 11)) {
        // Pause at a path node (on the curb/apron), never mid-crossing.
        // Keep the remaining route so the same journey resumes afterwards.
        w.wait = 2 + ((temperament + (w.trips ?? 0)) % 5);
        w.strollTime = 0;
        w.moving = false;
      }
    }
  }
}

export interface PedestrianAppearance {
  seed: number;
  kind: (typeof characters)[number];
  height: number;
  cadence: number;
}

// Projected height at 1× zoom, just under a typical ground-floor doorway.
export const pedestrianHeight = 4.5;

// Identity defines the person, never their current tile, route or frame.
export function pedestrianAppearance(
  walker: Pick<Walker, 'phase' | 'person'>,
): PedestrianAppearance {
  const identity = walker.person?.id
    ? `citizen:${walker.person.id}`
    : `ambient:${Number.isFinite(walker.phase) ? walker.phase.toPrecision(12) : '0'}`;
  let seed = 2166136261;
  for (const character of identity)
    seed = Math.imul(seed ^ character.charCodeAt(0), 16777619) >>> 0;
  return {
    seed,
    kind: characters[seed % characters.length]!,
    height: pedestrianHeight + (((seed >>> 6) % 12) - 5.5) * 0.05,
    cadence: 8 + ((seed >>> 9) % 6) * 0.4,
  };
}

export function createPedestrianRenderer(
  ctx: CanvasRenderingContext2D,
  p: Palette,
): (walker: Walker, time: number) => void {
  const identities = new WeakMap<
    Walker,
    { key: string; appearance: PedestrianAppearance; facing: number }
  >();
  return (walker, time) => {
    const key = walker.person?.id
      ? `citizen:${walker.person.id}`
      : `ambient:${walker.phase}`;
    let identity = identities.get(walker);
    if (!identity || identity.key !== key) {
      const appearance = pedestrianAppearance(walker);
      identity = { key, appearance, facing: appearance.seed % 2 ? 1 : -1 };
      identities.set(walker, identity);
    }
    const a = identity.appearance;
    const heading = walker.tx - walker.x - (walker.ty - walker.y);
    if (walker.moving && !walker.held && Math.abs(heading) > 0.0001)
      identity.facing = heading < 0 ? -1 : 1;
    const facing = identity.facing;
    ctx.save();
    ctx.translate(...iso(walker.x, walker.y));
    ctx.save();
    ctx.globalAlpha *= 0.32;
    ctx.fillStyle = p.ink;
    ctx.beginPath();
    ctx.ellipse(0, 0, a.height * 0.26, a.height * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    paintDetailedPedestrian(ctx, walker, a, time, facing);
    if (walker.person && !walker.ambient) {
      ctx.font = '900 3.2px "Nunito Variable", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = p.foreground;
      ctx.fillText(walker.person.name, 0, -a.height - 1.25, 38);
    }
    ctx.restore();
  };
}
