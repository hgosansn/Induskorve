import { serviceStatus } from '../../domain/city/networks';
import { isRoadCorridor } from '../../domain/city/plots';
import { sheet } from '../assets/kenney';
import { readPalette } from '../palette';
import { createBuildingRenderer } from './buildings';
import { createTerrainRenderer, createTreeRenderer } from './terrain-art';
import { createStreetLampRenderer, createStreetPropRenderer } from './streets';
import { createRenderWindow } from './render-window';
import { createPedestrianRenderer } from './pedestrians';
import { iso } from './geometry';
import { attachment, buildingLayout, roofHeight } from './building-layout';

import { obscuresFocus } from './focus-visibility';
// Canvas orchestration and procedural adverts. Building assemblies and terrain are typed renderers.
// Its typed boundary is artwork.d.ts; camera/input/lifecycle live in scene.ts.
export function createArtwork(ctx) {
  let W,
    H,
    dpr,
    zoom,
    panX,
    panY,
    mode,
    hover,
    selected,
    hoveredBuilding,
    clock,
    buildings,
    terrain,
    net,
    links,
    walkers,
    citizen,
    layer,
    draft,
    preview,
    previewOnly;
  const key = (x, y) => `${x},${y}`;
  const P = readPalette();
  const getWindow = createRenderWindow();
  let currentView, currentTrees, objects;
  const drawBuilding = createBuildingRenderer(ctx, P);
  const drawTerrain = createTerrainRenderer(ctx, P);
  const drawTree = createTreeRenderer(ctx, P);
  const drawStreetLamp = createStreetLampRenderer(ctx);
  const drawStreetProp = createStreetPropRenderer(ctx);
  const drawPedestrian = createPedestrianRenderer(ctx, P);
  function port(b, kind) {
    const p = attachment(b, kind);
    return iso(p.x, p.y, p.z);
  }
  function connectionPoint(a, b, q, bend) {
    return [
      a[0] + (b[0] - a[0]) * q,
      a[1] + (b[1] - a[1]) * q + 4 * q * (1 - q) * bend,
    ];
  }
  function drawConnections(t, visible = layer) {
    if (visible === 'off') return;
    const left = (-W * 0.53 - panX) / zoom - 3;
    const top = (-H * 0.53 - panY) / zoom - 3;
    const right = left + W / zoom + 6;
    const bottom = top + H / zoom + 6;
    for (const l of links) {
      if (
        visible !== 'all' &&
        visible !== l.kind &&
        !(visible === 'power' && l.kind === 'heat')
      )
        continue;
      if (l.kind === 'materials' && !l.active) continue;
      const a = port(l.from, l.kind),
        b = port(l.to, l.kind);
      if (
        Math.max(a[0], b[0]) < left ||
        Math.min(a[0], b[0]) > right ||
        Math.max(a[1], b[1]) + (l.kind === 'power' ? 31 : 0) < top ||
        Math.min(a[1], b[1]) - (l.kind === 'materials' ? 65 : 0) > bottom
      )
        continue;
      const related = selected && (l.from === selected || l.to === selected),
        dim = selected && !related,
        span = Math.hypot(a[0] - b[0], a[1] - b[1]);
      ctx.save();
      if (l.kind === 'heat') {
        ctx.globalAlpha = dim ? 0.1 : 0.85;
        const from = attachment(l.from, 'heat'),
          to = attachment(l.to, 'heat');
        const lowA = iso(from.x, from.y, 3);
        const lowB = iso(to.x, to.y, 3);
        line(a, lowA, P.production, related ? 3 : 2);
        line(lowB, b, P.production, related ? 3 : 2);
        line(lowA, lowB, P.production, related ? 3 : 2);
      } else if (l.kind === 'power') {
        // A continuous suspended wire sags under its weight between roof insulators.
        const sag = Math.max(8, Math.min(31, span * 0.17));
        ctx.globalAlpha = dim ? 0.06 : related ? 0.9 : l.active ? 0.52 : 0.18;
        ctx.strokeStyle = l.active ? P['power'] : P['steel'];
        ctx.lineWidth = related ? 1.35 : 0.65 + l.weight * 0.45;
        ctx.beginPath();
        ctx.moveTo(...a);
        ctx.quadraticCurveTo(
          (a[0] + b[0]) / 2,
          (a[1] + b[1]) / 2 + sag * 2,
          ...b,
        );
        ctx.stroke();
      } else if (l.active) {
        // Wireless traffic arches upward, the inverse of hanging power cables.
        const arch = -Math.max(20, Math.min(65, span * 0.38)),
          count = Math.max(6, Math.min(16, Math.ceil(span / 13)));
        for (let i = 0; i < count; i++) {
          const q = (i / count + t * 0.1 + l.to.id * 0.071) % 1,
            p = connectionPoint(a, b, q, arch);
          ctx.globalAlpha =
            (dim ? 0.06 : related ? 0.95 : 0.6) * Math.sin(Math.PI * q);
          ctx.fillStyle = P['materials'];
          ctx.beginPath();
          ctx.arc(...p, related ? 1.2 : 0.85, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }
  function variation(b, n) {
    let v =
      Math.sin(
        (b.design ? 0 : b.x * 127.1 + b.y * 311.7) + b.variant * 71 + n * 74.7,
      ) * 43758.5453;
    return v - Math.floor(v);
  }
  function poly(points, fill, stroke) {
    ctx.beginPath();
    points.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 0.6;
      ctx.stroke();
    }
  }
  function line(a, b, color, width = 1) {
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  const advertCache = new Map(),
    advertImages = new Map();
  function prepareBuildingArt(view) {
    // Shared sheets stay decoded. Private images and display canvases are
    // resident only while a compatible building is in the loading buffer.
    const ids = new Set(),
      sources = new Set();
    const packs = new Set();
    for (const b of view.buildings) {
      const layout = buildingLayout(b);
      packs.add(layout.industrial ? 'industrial' : 'commercial');
      if (b.design?.balcony) packs.add('commercial');
      if (
        !(b.design?.display === 'animated' || b.adImage) ||
        !layout.displayOpening
      )
        continue;
      ids.add(b.id);
      if (!b.adImage) continue;
      sources.add(b.adImage);
      if (advertImages.has(b.adImage)) continue;
      const image = new Image();
      image.onload = () => {
        for (const cached of advertCache.values()) cached.frame = -1;
        window.dispatchEvent(new Event('induskorve:asset-ready'));
      };
      image.src = b.adImage;
      advertImages.set(b.adImage, image);
    }
    for (const pack of packs) sheet(pack);
    for (const id of advertCache.keys())
      if (!ids.has(id)) advertCache.delete(id);
    for (const [source, image] of advertImages) {
      if (sources.has(source)) continue;
      image.onload = null;
      image.removeAttribute('src');
      advertImages.delete(source);
    }
  }
  function drawAdvert(b, t, x, y, width, z, height, on) {
    const v = (n) => variation(b.design ? { ...b, x: 0, y: 0 } : b, n);
    let entry = advertCache.get(b.id);
    if (!entry) {
      const c = document.createElement('canvas');
      c.width = 96;
      // Match the native sign's 1:3 aspect before projecting it onto the wall.
      c.height = 288;
      entry = { canvas: c, frame: -1 };
      advertCache.set(b.id, entry);
    }
    const frame = Math.floor(t * 12);
    if (entry.frame !== frame) {
      entry.frame = frame;
      const g = entry.canvas.getContext('2d'),
        w = entry.canvas.width,
        h = entry.canvas.height,
        phase = t + v(51) * 20,
        palette = [
          P.card,
          [P.primary, P.production, P['leaf-shadow'], P.materials][
            Math.floor(v(62) * 4)
          ],
          P.card,
        ];
      g.fillStyle = palette[1];
      g.fillRect(0, 0, w, h);
      const image = b.adImage && advertImages.get(b.adImage);
      if (image?.complete && image.naturalWidth) {
        const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight),
          iw = image.naturalWidth * scale,
          ih = image.naturalHeight * scale;
        g.drawImage(image, (w - iw) / 2, (h - ih) / 2, iw, ih);
      } else {
        const style = Math.floor(v(53) * 4);
        g.strokeStyle = palette[0];
        g.fillStyle = palette[0];
        g.lineWidth = 5;
        g.save();
        g.translate(0, (h - 160) / 2);
        if (style === 0) {
          g.save();
          g.translate(48, 72);
          g.rotate(Math.sin(phase * 0.4) * 0.3);
          for (let k = 0; k < 5; k++) {
            g.beginPath();
            g.ellipse(
              0,
              0,
              13 + k * 5,
              29 + k * 4,
              phase * 0.15 + k * 0.3,
              0,
              Math.PI * 2,
            );
            g.stroke();
          }
          g.restore();
          g.fillStyle = palette[2];
          g.beginPath();
          g.arc(48 + Math.sin(phase) * 14, 72, 7, 0, 7);
          g.fill();
        } else if (style === 1) {
          for (let j = 0; j < 12; j++) {
            let yy = 28 + j * 8;
            g.beginPath();
            g.moveTo(0, yy);
            for (let xx = 0; xx <= 96; xx += 4)
              g.lineTo(
                xx,
                yy + Math.sin(xx * 0.065 + phase * 1.5 + j * 0.4) * 10,
              );
            g.stroke();
          }
        } else if (style === 2) {
          g.save();
          g.translate(48, 72);
          for (let k = 0; k < 4; k++) {
            g.rotate(phase * 0.05 + 0.5);
            g.strokeRect(-30 + k * 5, -30 + k * 5, 60 - k * 10, 60 - k * 10);
          }
          g.restore();
        } else {
          for (let k = 0; k < 14; k++) {
            let xx = k * 8 - 6,
              hh = 15 + Math.sin(k * 2 + phase) * 12 + v(60 + k) * 40;
            g.globalAlpha = 0.4 + (k % 3) * 0.25;
            g.fillRect(xx, 110 - hh, 6, hh);
          }
          g.globalAlpha = 1;
          g.beginPath();
          g.arc(48, 48, 21 + Math.sin(phase) * 3, 0, 7);
          g.stroke();
        }
        g.restore();
        g.textAlign = 'center';
        g.fillStyle = palette[2];
        g.font = '900 30px "Nunito Variable", sans-serif';
        g.fillText(
          ['ION', 'NØR', 'K-7', 'OXIDE', 'VEKT', 'ARC'][Math.floor(v(26) * 6)],
          48,
          46,
          w - 12,
        );
        g.font = 'bold 12px monospace';
        g.fillText(
          ['STAY ELECTRIC', 'AFTER HOURS', 'NEW HORIZONS', 'CITY SIGNAL'][
            style
          ],
          48,
          h - 38,
          w - 12,
        );
        g.fillRect(25, h - 24, 46, 4);
      }
      // LED scanlines and a slow scanning highlight, tied to this building's phase.
      g.fillStyle = P['ink'] + '16';
      for (let yy = 0; yy < h; yy += 3) g.fillRect(0, yy, w, 1);
      g.fillStyle = P['foreground'] + '14';
      g.fillRect(0, ((phase * 24) % (h + 20)) - 20, w, 16);
    }
    const { width: w, height: h } = entry.canvas;
    ctx.save();
    ctx.translate(...iso(x, y + width, z + height));
    ctx.transform((27 * width) / w, (-13.5 * width) / w, 0, height / h, 0, 0);
    // Keep the entire housing, including the bottom lip, in the baked model.
    // The thin inner seal stays dark around both city ads and uploaded images.
    ctx.fillStyle = P.ink;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha *= on ? 1 : 0.15;
    ctx.drawImage(entry.canvas, 3, 3, w - 6, h - 6);
    ctx.restore();
  }
  function building(b, t, ghost = false) {
    // Avoid building raster caches for structures outside the viewport.
    const origin = iso(b.x + 0.5, b.y + 0.5);
    const sx = W * 0.53 + panX + origin[0] * zoom;
    const sy = H * 0.53 + panY + origin[1] * zoom;
    if (
      sx < -45 * zoom ||
      sx > W + 45 * zoom ||
      sy + 30 * zoom < 0 ||
      sy - (roofHeight(b) + 52) * zoom > H
    )
      return;
    const on = net.get(b)?.active ?? (ghost || b.on);
    ctx.save();

    if (!ghost && obscuresFocus(b, selected)) ctx.globalAlpha *= 0.42;
    drawBuilding(b, on, t, {
      ghost,
      selected: selected === b || hoveredBuilding === b,
      display:
        b.design?.display === 'animated' || b.adImage
          ? (x, y, w, z, h) => drawAdvert(b, t, x, y, w, z, h, on)
          : undefined,
    });
    ctx.restore();
  }
  function draw(frame) {
    ({
      W,
      H,
      dpr,
      zoom,
      panX,
      panY,
      mode,
      hover,
      selected,
      hoveredBuilding,
      clock,
      buildings,
      terrain,
      net,
      links,
      walkers,
      citizen,
      layer,
      draft,
      preview,
      previewOnly,
    } = frame);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = previewOnly ? P.surface : P.water;
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.translate(W * 0.53 + panX, H * 0.53 + panY);
    ctx.scale(zoom, zoom);
    const view = getWindow(frame);
    const trees = drawTerrain(frame, view);
    links = view.links;
    if (view !== currentView || trees !== currentTrees) {
      if (view !== currentView) prepareBuildingArt(view);
      currentView = view;
      currentTrees = trees;
      // Static positions only need sorting when the buffered area changes.
      objects = [
        ...view.buildings.map((b) => ({ depth: b.x + b.y + 1, b })),
        ...trees.map((tree) => ({ depth: tree.x + tree.y, tree })),
        ...view.lamps.map((lamp) => ({ depth: lamp.x + lamp.y, lamp })),
        ...view.props.map((prop) => ({ depth: prop.x + prop.y, prop })),
      ].sort((a, b) => a.depth - b.depth);
    }
    // Merge moving pedestrians into the static depth order without re-sorting the city.
    const left = (-W * 0.53 - panX) / zoom - 24,
      right = left + W / zoom + 48;
    const top = (-H * 0.53 - panY) / zoom - 12,
      bottom = top + H / zoom + 44;
    const visible = (p) => {
      const x = (p.x - p.y) * 27,
        y = (p.x + p.y) * 13.5;
      return x > left && x < right && y > top && y < bottom;
    };
    const people = walkers
      .filter(visible)
      .sort((a, b) => a.x + a.y - (b.x + b.y));
    let i = 0;
    for (const obj of objects) {
      while (i < people.length && people[i].x + people[i].y <= obj.depth)
        drawPedestrian(people[i++], clock);
      if (obj.b) building(obj.b, clock);
      else if (obj.tree && visible(obj.tree)) drawTree(obj.tree);
      else if (obj.lamp && visible(obj.lamp)) drawStreetLamp(obj.lamp);
      else if (obj.prop && visible(obj.prop)) drawStreetProp(obj.prop);
    }
    while (i < people.length) drawPedestrian(people[i++], clock);
    drawConnections(clock);
    if (hover && citizen && mode !== 'inspect') {
      let { x, y } = hover;
      let valid =
        !isRoadCorridor(hover) &&
        !buildings.has(key(x, y)) &&
        terrain.has(key(x, y));
      poly(
        [iso(x, y), iso(x + 1, y), iso(x + 1, y + 1), iso(x, y + 1)],
        valid ? P['foreground'] + '22' : P['danger'] + '33',
        valid ? P['foreground'] : P['danger'],
      );
      const ghost = preview?.building ?? {
        x,
        y,
        id: -1,
        h: draft?.height ?? 48,
        design: draft?.design,
        modules: draft?.modules,
        type: mode,
        on: true,
        variant: draft?.seed ?? 0.5,
      };
      if (preview) net.set(ghost, preview.service);
      building(ghost, clock, true);
      if (preview) {
        net.delete(ghost);
        const existing = links;
        links = preview.links;
        ctx.save();
        ctx.setLineDash([3, 3]);
        drawConnections(clock, layer === 'off' ? 'all' : layer);
        ctx.restore();
        links = existing;
      }
      const label = iso(x + 0.5, y + 0.5, -23);
      const message = !valid
        ? isRoadCorridor(hover)
          ? 'ROAD / KEEP CLEAR'
          : 'OCCUPIED / UNREVEALED'
        : serviceStatus(ghost, preview?.service) +
          (preview?.service.output ? ` / ${preview.service.output} metal` : '');
      ctx.font = '800 9px "Nunito Variable", sans-serif';
      ctx.textAlign = 'center';
      const width = ctx.measureText(message).width + 12;
      ctx.fillStyle = P.card;
      ctx.beginPath();
      ctx.roundRect(label[0] - width / 2, label[1] - 10, width, 15, 7);
      ctx.fill();
      ctx.fillStyle = valid ? P.foreground : P.danger;
      ctx.fillText(message, ...label);
    }
    ctx.restore();
  }

  return {
    draw,
    clearCaches() {
      currentView = undefined;
      prepareBuildingArt({ buildings: [] });
    },
    dispose() {
      prepareBuildingArt({ buildings: [] });
    },
  };
}
