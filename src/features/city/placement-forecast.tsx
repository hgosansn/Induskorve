import { useMemo } from 'react';
import type { CityStore } from '../../application/city-store';
import { applyCityCommand } from '../../domain/city/commands';
import { describeImpact } from '../../domain/city/guidance';
import { BUILDINGS } from '../../domain/city/catalog';
import type { PlotCursor } from '../../rendering/canvas/scene';
import type { Position } from '../../domain/city/model';
import { Button } from '@/components/ui/button';

export function PlacementForecast({
  store,
  cursor,
  onPlace,
}: {
  store: CityStore;
  cursor: PlotCursor | null;
  onPlace(position: Position): void;
}) {
  const position = cursor?.position;
  const pinned = cursor && cursor.input !== 'mouse';
  const world = store((s) => s.world),
    draft = store((s) => s.draft),
    pending = store((s) => s.pending),
    actor = store((s) => s.citizenId),
    tool = store((s) => s.tool);
  const result = useMemo(() => {
    if (!position || tool === 'inspect') return null;
    try {
      return {
        impact: describeImpact(
          world,
          applyCityCommand(world, actor, {
            type: 'place',
            draft: { ...draft, kind: tool },
            position,
          }),
        ),
      };
    } catch (e) {
      return {
        error: e instanceof Error ? e.message : 'Choose an available plot.',
      };
    }
  }, [world, draft, position, actor, tool]);
  if (tool === 'inspect') return null;
  return (
    <aside
      aria-label="Placement forecast"
      className="surface city-context-panel placement-forecast absolute right-4 z-10 max-w-sm space-y-3 overflow-y-auto p-4 sm:right-8"
    >
      <div
        aria-live={pinned ? 'polite' : 'off'}
        aria-atomic="true"
        className="space-y-1 text-sm"
      >
        <h2>{BUILDINGS[tool].label}</h2>
        {pinned && (
          <p className="font-bold">
            Plot {cursor.position.x}, {cursor.position.y} · {cursor.label}
          </p>
        )}
        {!result ? (
          <p className="text-muted-foreground">
            <span className="touch-instruction">
              Tap a green plot to preview it. Drag to pan.
            </span>
            <span className="mouse-instruction">
              Hover over an open plot to preview it, then click to build.
            </span>
          </p>
        ) : 'error' in result ? (
          <p className="text-power">{result.error}</p>
        ) : (
          <>
            <p>
              Metal next cycle {result.impact.outputBefore} →{' '}
              {result.impact.outputAfter}
            </p>
            <p className="text-muted-foreground">
              {result.impact.lostService.length
                ? `Loses service: ${result.impact.lostService.map((id) => `#${id}`).join(', ')}`
                : 'No service loss.'}
            </p>
          </>
        )}
      </div>
      {cursor?.input === 'keyboard' && (
        <p className="text-sm text-muted-foreground">
          Arrow keys to move{result?.impact && ' · Enter to build'}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {pinned && (
          <Button
            className="min-h-11 flex-1"
            disabled={pending || !result?.impact}
            onClick={() => onPlace(cursor.position)}
          >
            Build here
          </Button>
        )}
        <Button
          className="min-h-11 flex-1"
          variant="outline"
          aria-label="Cancel placement"
          onClick={() => store.getState().cancel()}
        >
          {pinned ? 'Cancel' : 'Cancel placement'}
        </Button>
      </div>
    </aside>
  );
}
