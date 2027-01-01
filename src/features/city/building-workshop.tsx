import { SolarControl } from './solar-control';
import { useRef, useState } from 'react';
import { BuildingPreview } from './building-preview';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Input } from '@/components/ui/input';
import {
  defaultDraft,
  framedTower,
  isCivicKind,
  moduleKinds,
  type BuildingModule,
  type BuildingDraft,
  type BuildingKind,
  type BuildingDesign,
} from '../../domain/city/model';
import type { CityStore } from '../../application/city-store';
import {
  BUILDINGS,
  MODULES,
  isSolarModule,
  buildingStats,
} from '../../domain/city/catalog';
import {
  Plus,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  Factory,
  Zap,
  Warehouse,
  House,
  Building2,
  Store,
} from 'lucide-react';
import {
  displayOpeningFor,
  modelFor,
  modelsFor,
  shapes,
} from '../../rendering/canvas/building-layout';

const icons = {
  power: Zap,
  warehouse: Warehouse,
  factory: Factory,
  residential: House,
  skyscraper: Building2,
  shop: Store,
};

export function BuildingWorkshop({
  store,
  browse = false,
  open: controlledOpen,
  onKeyboardPlacement,
  onOpenChange,
}: {
  store: CityStore;
  browse?: boolean;
  open?: boolean;
  onOpenChange?(open: boolean): void;
  onKeyboardPlacement?(): void;
}) {
  const keyboardPlacement = useRef(false);
  const [localOpen, setLocalOpen] = useState(false);
  const open = controlledOpen ?? localOpen;
  const setOpen = onOpenChange ?? setLocalOpen;
  const [draft, setDraft] = useState<BuildingDraft>(defaultDraft);
  const stats = buildingStats({
    id: -1,
    x: 0,
    y: 0,
    type: draft.kind,
    on: true,
    modules: draft.modules,
  });
  const [active, setActive] = useState(true);
  const variants = shapes.flatMap((shape) =>
    modelsFor(draft.kind, shape).map((model, index) => ({
      model,
      shape,
      seed: index / 1_000_000,
    })),
  );
  const model = modelFor(draft.kind, draft.design.shape, draft.seed);
  const current = variants.findIndex((v) => v.model === model);
  const hasFrame = !!displayOpeningFor(model);
  const step = (delta: number) => {
    const choice =
      variants[(current + delta + variants.length) % variants.length]!;
    setDraft({
      ...draft,
      design: { ...draft.design, shape: choice.shape },
      seed: choice.seed,
    });
  };
  const civic = isCivicKind(draft.kind);
  const design = (patch: Partial<BuildingDesign>) =>
    setDraft((d) => ({ ...d, design: { ...d.design, ...patch } }));
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (value && !browse) {
          store.getState().cancel();
          setDraft(store.getState().draft);
        }
        setOpen(value);
      }}
    >
      <DialogTrigger asChild>
        {browse ? (
          <Button variant="outline">
            <BookOpen />
            Building collection
          </Button>
        ) : (
          <Button className="join-action">
            <Plus />
            Add building
          </Button>
        )}
      </DialogTrigger>
      <DialogContent
        onCloseAutoFocus={(event) => {
          if (keyboardPlacement.current && onKeyboardPlacement) {
            keyboardPlacement.current = false;
            event.preventDefault();
            onKeyboardPlacement();
          }
        }}
        className="max-h-[90dvh] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-4xl"
      >
        <DialogHeader>
          <DialogTitle>
            {browse ? 'Building collection' : 'Design your building'}
          </DialogTitle>
          <DialogDescription>
            {browse
              ? 'Explore the city’s buildings and try out upgrades here. Your city stays unchanged.'
              : 'Pick a building and customize it before choosing a plot.'}
          </DialogDescription>
        </DialogHeader>
        <div className="grid min-h-0 gap-6 overflow-y-auto sm:grid-cols-2">
          <div className="self-start sm:sticky sm:top-0">
            <BuildingPreview
              draft={draft}
              active={!browse || active}
              className="h-52 sm:h-80"
            />
            <div className="my-3 flex items-center justify-between gap-2">
              <Button
                variant="secondary"
                size="icon"
                aria-label="Previous model"
                onClick={() => step(-1)}
              >
                <ChevronLeft />
              </Button>
              <span className="font-bold">
                {BUILDINGS[draft.kind].shortLabel} · {current + 1} /{' '}
                {variants.length}
              </span>
              <Button
                variant="secondary"
                size="icon"
                aria-label="Next model"
                onClick={() => step(1)}
              >
                <ChevronRight />
              </Button>
            </div>
            {browse && (
              <Button
                variant="outline"
                aria-pressed={active}
                onClick={() => setActive(!active)}
              >
                {active ? 'Operating' : 'Idle'}
              </Button>
            )}
          </div>
          <div className="space-y-5">
            <fieldset>
              <legend className="mb-2 text-sm">Purpose</legend>
              <ToggleGroup
                type="single"
                value={draft.kind}
                onValueChange={(v) => {
                  if (v)
                    setDraft((d) => ({
                      ...d,
                      kind: v as BuildingKind,
                      modules: [],
                      seed: v === 'skyscraper' ? framedTower.seed : d.seed,
                      height:
                        v === 'skyscraper' ? Math.max(72, d.height) : d.height,
                      design: {
                        ...d.design,
                        shape:
                          v === 'skyscraper'
                            ? framedTower.shape
                            : v === 'shop'
                              ? 'block'
                              : d.design.shape,
                        display: v === 'skyscraper' ? 'animated' : 'none',
                      },
                    }));
                }}
                aria-label="Building purpose"
                className="purpose-grid"
              >
                {(Object.keys(BUILDINGS) as BuildingKind[]).map((value) => {
                  const Icon = icons[value];
                  return (
                    <ToggleGroupItem
                      key={value}
                      value={value}
                      data-kind={value}
                    >
                      <Icon />
                      {BUILDINGS[value].shortLabel}
                    </ToggleGroupItem>
                  );
                })}
              </ToggleGroup>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                {BUILDINGS[draft.kind].description}
              </p>
            </fieldset>
            <div>
              <Label htmlFor="building-height">
                Building size · {draft.height}
              </Label>
              <Input
                id="building-height"
                type="range"
                min={24}
                max={85}
                value={draft.height}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, height: Number(e.target.value) }))
                }
              />
            </div>
            <fieldset className="space-y-2">
              <legend className="mb-2 text-sm">
                {civic ? 'Local services' : 'Functional modules'}
              </legend>
              {(Object.keys(MODULES) as BuildingModule[])
                .filter(
                  (m) => !isSolarModule(m) && moduleKinds[m] === draft.kind,
                )
                .map((m) => (
                  <Label
                    key={m}
                    className="items-start border border-border p-3"
                  >
                    <input
                      type="checkbox"
                      checked={draft.modules?.includes(m) ?? false}
                      onChange={(e) =>
                        setDraft((d) => ({
                          ...d,
                          modules: e.target.checked
                            ? [...(d.modules ?? []), m]
                            : d.modules?.filter((v) => v !== m),
                        }))
                      }
                    />
                    <span>
                      {MODULES[m].label}
                      <span className="mt-1 block text-xs font-normal leading-relaxed text-muted-foreground">
                        {MODULES[m].description}
                      </span>
                    </span>
                  </Label>
                ))}
              {draft.kind === 'warehouse' && (
                <SolarControl
                  modules={draft.modules}
                  onChange={(modules) => setDraft((d) => ({ ...d, modules }))}
                />
              )}
              <p className="border-l-2 border-primary pl-3 font-mono text-xs leading-relaxed">
                {draft.kind === 'power'
                  ? `${stats.powerCapacity} power available`
                  : `${stats.demand} power required`}
                {draft.kind === 'factory' &&
                  ` · ${stats.output} metal / 10 s + recovered heat`}
                {draft.kind === 'warehouse' &&
                  ` · ${stats.storageCapacity} connections · ${stats.metalCapacity} metal capacity`}
              </p>
            </fieldset>
            <fieldset className="space-y-2">
              <legend className="mb-2 text-sm">Facade details</legend>
              <Label>
                <input
                  type="checkbox"
                  checked={draft.design.balcony}
                  onChange={(e) => design({ balcony: e.target.checked })}
                />
                Entrance canopy
              </Label>
            </fieldset>
            {hasFrame ? (
              <fieldset>
                <legend className="mb-2 text-sm">Facade display</legend>
                <ToggleGroup
                  type="single"
                  value={draft.design.display}
                  onValueChange={(v) => {
                    if (v) design({ display: v as BuildingDesign['display'] });
                  }}
                  aria-label="Facade display"
                >
                  <ToggleGroupItem value="animated">
                    Animated LED
                  </ToggleGroupItem>
                  <ToggleGroupItem value="none">No display</ToggleGroupItem>
                </ToggleGroup>
              </fieldset>
            ) : draft.kind === 'skyscraper' ? (
              <p className="text-sm text-muted-foreground">
                Windows on both sides. Choose model 3 for a framed LED display.
              </p>
            ) : null}
          </div>
        </div>
        {!browse && (
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={(event) => {
                keyboardPlacement.current = event.detail === 0;
                store.getState().prepare(
                  hasFrame
                    ? draft
                    : {
                        ...draft,
                        design: { ...draft.design, display: 'none' },
                      },
                );
                setOpen(false);
              }}
            >
              Choose location
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
