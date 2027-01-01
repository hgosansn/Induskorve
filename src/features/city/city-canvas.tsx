import { useCallback, useEffect, useRef, useState } from 'react';
import type { CityStore } from '../../application/city-store';
import {
  createCityScene,
  type CityScene,
  type PlotCursor,
} from '../../rendering/canvas/scene';
import { toast } from 'sonner';
import { PlacementForecast } from './placement-forecast';
import type { Position } from '../../domain/city/model';
import { RULES } from '../../domain/city/catalog';

export function CityCanvas({
  store,
  onReady,
}: {
  store: CityStore;
  onReady(scene: CityScene | null): void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [cursor, setCursor] = useState<PlotCursor | null>(null);
  const tool = store((state) => state.tool);
  const place = useCallback(
    async (p: Position) => {
      const state = store.getState();
      if (state.pending || !state.citizenId || state.tool === 'inspect') return;
      try {
        await state.place(p);
        toast.success('Built · nearby services connect automatically');
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : 'Construction failed.',
        );
      }
    },
    [store],
  );
  useEffect(() => {
    if (!canvas.current) return;
    const scene = createCityScene(canvas.current, store.getState(), {
      cursor: setCursor,
      select: (id) => store.getState().select(id),
      selectPedestrian: (key) => store.getState().selectPedestrian(key),
      cancel: () => store.getState().cancel(),
      place,
    });
    const unsubscribe = store.subscribe((state) => scene.update(state));
    const timer = window.setInterval(() => {
      if (!document.hidden && store.getState().mode === 'local')
        store.getState().tick();
    }, RULES.cycleMs);
    const presenceTimer = window.setInterval(() => {
      const s = store.getState();
      if (s.mode !== 'live' || !s.citizenId || document.hidden) return;
      const p = scene.citizenPosition();
      if (p)
        void s.publishPresence?.(p.x, p.y).catch(() => {
          /* Ephemeral movement resumes after reconnect. */
        });
    }, 2000);
    onReady(scene);
    return () => {
      unsubscribe();
      window.clearInterval(timer);
      window.clearInterval(presenceTimer);
      scene.dispose();
      onReady(null);
    };
  }, [store, onReady, place]);
  return (
    <>
      <canvas
        ref={canvas}
        className="absolute inset-0 block h-full w-full touch-none"
        tabIndex={0}
        role="application"
        aria-label="Isometric industrial city. Drag to pan, scroll to zoom. Use arrow keys to move between plots. Enter inspects or builds. Escape cancels."
      />
      {tool === 'inspect' ? (
        <div
          role="status"
          className="map-keyboard-hint pointer-events-none absolute"
        >
          {cursor?.input === 'keyboard' && (
            <>
              <strong>
                Plot {cursor.position.x}, {cursor.position.y} · {cursor.label}
              </strong>
              <p>Arrow keys to move · Enter to inspect</p>
            </>
          )}
        </div>
      ) : (
        <PlacementForecast store={store} cursor={cursor} onPlace={place} />
      )}
    </>
  );
}
