import { Minus, Plus, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { solarCount, withSolarCount } from '../../domain/city/catalog';
import type { BuildingModule } from '../../domain/city/model';

export function SolarControl({
  modules,
  onChange,
  canRemove = true,
  disabled = false,
}: {
  modules?: readonly BuildingModule[];
  onChange(modules: BuildingModule[]): void;
  canRemove?: boolean;
  disabled?: boolean;
}) {
  const count = solarCount(modules);
  return (
    <div
      role="group"
      aria-label="Solar roof"
      className="space-y-2 rounded-xl border border-border bg-muted/40 p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-sm font-bold">
          <Sun className="size-4 text-power" aria-hidden />
          Solar roof
        </span>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="icon"
            variant="outline"
            aria-label="Remove solar panel"
            disabled={disabled || !canRemove || count === 0}
            onClick={() => onChange(withSolarCount(modules, count - 1))}
          >
            <Minus />
          </Button>
          <output
            className="text-sm font-bold tabular-nums"
            aria-label="Solar panels"
          >
            {count} / 4
          </output>
          <Button
            type="button"
            size="icon"
            aria-label="Add solar panel"
            disabled={disabled || count === 4}
            onClick={() => onChange(withSolarCount(modules, count + 1))}
          >
            <Plus />
          </Button>
        </div>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        Each panel saves 1 power. A grid connection is still required.
      </p>
    </div>
  );
}
