import { useMemo, useState } from 'react';
import { ArrowRight, Check, Package, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import type { CityStore } from '../../application/city-store';
import type { CityCommand } from '../../domain/city/commands';
import { BUILDINGS, RULES } from '../../domain/city/catalog';
import { cityOverview, explainNeed } from '../../domain/city/guidance';
import {
  availableStock,
  hasCapability,
  projectStatus,
  unlockedTechnologies,
} from '../../domain/city/progression';
import {
  PROJECTS,
  TECHNOLOGIES,
  type ProjectId,
  type TechnologyId,
} from '../../domain/city/technology';
import { CommandConfirmation } from './command-confirmation';

export function CityGuide({
  store,
  onInspect,
  onPlan,
}: {
  store: CityStore;
  onInspect(id: number): void;
  onPlan(): void;
}) {
  const world = store((s) => s.world),
    open = store((s) => s.guideOpen),
    citizenId = store((s) => s.citizenId),
    mode = store((s) => s.mode);
  const view = store((s) => s.guideView);
  const setView = store((s) => s.setGuideView);
  const [pending, setPending] = useState<CityCommand | null>(null);
  const [warehouseId, setWarehouseId] = useState<number | null>(null);
  const [pooled, setPooled] = useState(false);
  const [amounts, setAmounts] = useState<Partial<Record<ProjectId, string>>>(
    {},
  );
  const overview = useMemo(
    () => (open ? cityOverview(world) : null),
    [world, open],
  );
  const stocks = useMemo(
    () => (overview ? availableStock(world, overview.networks) : []),
    [world, overview],
  );
  const unlocked = unlockedTechnologies(world);
  const source = stocks.find((s) => s.buildingId === warehouseId) ?? stocks[0];
  const canPool = hasCapability(world, 'pooled-funding');
  const totalReady = stocks.reduce((sum, s) => sum + s.metal, 0);
  const events = [...(world.progression?.events ?? [])].reverse();
  if (!open || !overview) return null;
  const projects = (Object.keys(PROJECTS) as ProjectId[])
    .map((id) => ({ id, ...projectStatus(world, id) }))
    .sort(
      (a, b) =>
        Number(a.complete) - Number(b.complete) ||
        Number(b.available) - Number(a.available),
    );
  const fundingSources = (id: ProjectId, maximum: number) => {
    let remaining = amounts[id] === undefined ? maximum : Number(amounts[id]);
    if (
      !Number.isSafeInteger(remaining) ||
      remaining <= 0 ||
      remaining > maximum
    )
      return [];
    return (pooled && canPool ? stocks : source ? [source] : [])
      .map((s) => {
        const amount = Math.min(remaining, s.metal);
        remaining -= amount;
        return { warehouseId: s.buildingId, amount };
      })
      .filter((s) => s.amount > 0);
  };
  return (
    <>
      <aside
        aria-label="City guide"
        className="surface city-context-panel absolute right-4 z-10 w-[calc(100%-2rem)] max-w-sm overflow-y-auto sm:right-8"
      >
        <div className="flex items-center justify-between gap-3 px-5 pt-4">
          <h2>{citizenId ? 'Contribute' : 'City projects'}</h2>
          <Button
            size="icon"
            variant="ghost"
            aria-label="Close city guide"
            onClick={() => store.getState().setGuideOpen(false)}
          >
            <X aria-hidden="true" />
          </Button>
        </div>
        <nav
          aria-label="City guide sections"
          className="flex flex-wrap gap-1 border-b border-border px-3 py-2"
        >
          {(
            [
              ['needs', 'Needs'],
              ['projects', 'Projects'],
              ['history', 'History'],
            ] as const
          ).map(([value, label]) => (
            <Button
              key={value}
              variant={view === value ? 'secondary' : 'ghost'}
              aria-pressed={view === value}
              onClick={() => setView(value)}
            >
              {label}
            </Button>
          ))}
        </nav>
        <div className="space-y-4 p-4 text-sm leading-relaxed">
          {view === 'needs' && (
            <>
              <div>
                <h3 className="font-bold">
                  {overview.needs.length
                    ? `${overview.needs.length} ${overview.needs.length === 1 ? 'structure needs' : 'structures need'} attention`
                    : 'Required services are available'}
                </h3>
                <ul className="divide-y divide-border">
                  {overview.needs.slice(0, 3).map(({ building, service }) => {
                    const need = explainNeed(building, service);
                    return (
                      <li key={building.id} className="space-y-2 pt-3 pb-2">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <span>
                            {need.label} #{building.id}
                          </span>
                          <span className="text-xs text-power">
                            {need.status}
                          </span>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {need.explanation}
                        </p>
                        <Button
                          className="min-h-10"
                          onClick={() => onInspect(building.id)}
                        >
                          Inspect structure <ArrowRight aria-hidden="true" />
                        </Button>
                      </li>
                    );
                  })}
                </ul>
                {!overview.needs.length && (
                  <p className="text-muted-foreground">
                    Explore an upgrade or put available metal toward the next
                    project.
                  </p>
                )}
              </div>
              <div className="grid gap-2">
                <Button variant="outline" onClick={() => setView('projects')}>
                  <Package aria-hidden="true" />
                  Explore city projects
                </Button>
                {citizenId && <Button onClick={onPlan}>Plan a building</Button>}
              </div>
              {!citizenId && (
                <p className="text-muted-foreground">
                  You can inspect freely. Join city to build or contribute.
                </p>
              )}
              <dl className="grid grid-cols-2 gap-4 border-t border-border pt-4">
                <div>
                  <dt className="text-xs text-muted-foreground">
                    Metal in storage
                  </dt>
                  <dd className="mt-1 font-mono text-xl">{overview.stored}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">
                    Added next cycle
                  </dt>
                  <dd className="mt-1 font-mono text-xl">
                    +{overview.nextCycleMetal}
                  </dd>
                </div>
              </dl>
              <details className="text-sm text-muted-foreground">
                <summary className="cursor-pointer font-bold">
                  How production works
                </summary>
                <p className="mt-1">
                  Ironworks add metal every {RULES.cycleMs / 1000} seconds when
                  they have power and warehouse space.{' '}
                  {mode === 'live'
                    ? 'Production continues while you are away.'
                    : 'Production runs while you are in edit mode with this tab visible.'}
                </p>
              </details>
            </>
          )}
          {view === 'projects' && (
            <>
              {!citizenId && (
                <p>Join the city to contribute metal to a project.</p>
              )}
              {citizenId && !stocks.length && (
                <p className="text-muted-foreground">
                  No metal is ready in powered warehouses. Check power and
                  storage in Needs.
                </p>
              )}
              {citizenId && hasCapability(world, 'dispatch-all') && (
                <Button
                  disabled={!totalReady}
                  onClick={() => setPending({ type: 'dispatch-all' })}
                >
                  Preview coordinated dispatch
                </Button>
              )}
              <div className="space-y-4">
                {projects.map((status) => {
                  const { id } = status;
                  const technology = TECHNOLOGIES[status.definition.unlock];
                  const maximum = Math.min(
                    status.remaining,
                    pooled && canPool ? totalReady : (source?.metal ?? 0),
                  );
                  const sources = fundingSources(id, maximum);
                  const amount = sources.reduce((sum, s) => sum + s.amount, 0);
                  return (
                    <section
                      key={id}
                      aria-label={status.definition.label}
                      className="project-card rounded-xl bg-muted p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h3 className="font-medium">
                          {status.definition.label}
                        </h3>
                        {status.complete && (
                          <span className="flex items-center gap-1 text-xs">
                            <Check className="size-4" aria-hidden="true" />
                            Complete
                          </span>
                        )}
                      </div>
                      <p className="mt-1 font-mono">
                        {status.delivered} / {status.definition.cost} metal
                      </p>
                      <div
                        role="progressbar"
                        aria-label={`${status.definition.label} deliveries`}
                        aria-valuemin={0}
                        aria-valuemax={status.definition.cost}
                        aria-valuenow={status.delivered}
                        className="my-2 h-2 overflow-hidden rounded-full bg-background"
                      >
                        <div
                          className="h-full bg-materials"
                          style={{
                            width: `${(100 * status.delivered) / status.definition.cost}%`,
                          }}
                        />
                      </div>
                      <p className="text-sm">
                        {status.complete ? 'Unlocked' : 'Unlocks'}{' '}
                        {technology.label}
                      </p>
                      {!status.available && (
                        <p className="mt-3 text-xs text-power">
                          Requires{' '}
                          {status.definition.prerequisites
                            .map((t) => TECHNOLOGIES[t].label)
                            .join(', ')}
                          .
                        </p>
                      )}
                      {citizenId &&
                        status.available &&
                        !status.complete &&
                        stocks.length > 0 && (
                          <div className="mt-3 space-y-2">
                            <Label htmlFor={`source-${id}`}>
                              Powered warehouse
                            </Label>
                            <select
                              id={`source-${id}`}
                              className="w-full border border-input bg-background px-3 text-sm"
                              value={source?.buildingId ?? ''}
                              onChange={(e) =>
                                setWarehouseId(Number(e.target.value))
                              }
                              disabled={pooled && canPool}
                            >
                              {stocks.map((s) => (
                                <option key={s.buildingId} value={s.buildingId}>
                                  #{s.buildingId} · {s.metal} metal
                                </option>
                              ))}
                            </select>
                            {canPool && (
                              <Label className="min-h-11">
                                <input
                                  type="checkbox"
                                  checked={pooled}
                                  onChange={(e) => setPooled(e.target.checked)}
                                />
                                Coordinate all powered warehouses
                              </Label>
                            )}
                            <Label htmlFor={`fund-${id}`}>
                              Contribution · metal
                            </Label>
                            <Input
                              id={`fund-${id}`}
                              type="number"
                              inputMode="numeric"
                              min={1}
                              max={maximum}
                              step={1}
                              value={amounts[id] ?? maximum}
                              aria-invalid={amount === 0}
                              aria-describedby={`fund-help-${id}`}
                              onChange={(e) =>
                                setAmounts((current) => ({
                                  ...current,
                                  [id]: e.target.value,
                                }))
                              }
                            />
                            <p
                              id={`fund-help-${id}`}
                              className={`text-xs ${amount === 0 ? 'text-power' : 'text-muted-foreground'}`}
                            >
                              Enter 1 to {maximum} whole units of metal.
                            </p>
                            <Button
                              className="h-auto min-h-11 w-full whitespace-normal"
                              aria-label={`Preview ${amount} metal contribution`}
                              disabled={amount === 0}
                              onClick={() =>
                                setPending({
                                  type: 'contribute',
                                  projectId: id,
                                  sources,
                                })
                              }
                            >
                              Preview {amount} metal
                            </Button>
                          </div>
                        )}
                      <p className="mt-3 text-sm text-muted-foreground">
                        {technology.description}
                      </p>
                      {status.contributors.length > 0 && (
                        <p className="mt-3 text-xs text-muted-foreground">
                          Contributions:{' '}
                          {status.contributors
                            .map(
                              (c) =>
                                `${world.citizens.find((v) => v.id === c.citizenId)?.name ?? 'Citizen'} · ${c.amount}`,
                            )
                            .join('; ')}
                        </p>
                      )}
                    </section>
                  );
                })}
              </div>
              <div>
                <h3 className="font-bold">City technology</h3>
                <ul className="space-y-3">
                  {(Object.keys(TECHNOLOGIES) as TechnologyId[]).map((id) => (
                    <li key={id}>
                      <span>{TECHNOLOGIES[id].label}</span>
                      <span className="ml-2 text-xs text-muted-foreground">
                        {unlocked.includes(id)
                          ? 'Available to this city'
                          : 'Not yet unlocked'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
          {view === 'history' && (
            <>
              {events.length ? (
                <ol className="divide-y divide-border">
                  {events.map((event) => (
                    <li key={event.id} className="space-y-2 py-4">
                      <p>{event.summary}</p>
                      <p className="text-xs text-muted-foreground">
                        {event.actor}
                        {event.actorId === citizenId ? ' · you' : ''} · cycle{' '}
                        {event.cycle}
                      </p>
                      {event.buildingId !== undefined &&
                        world.buildings.some(
                          (b) => b.id === event.buildingId,
                        ) && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => onInspect(event.buildingId!)}
                          >
                            Find{' '}
                            {
                              BUILDINGS[
                                world.buildings.find(
                                  (b) => b.id === event.buildingId,
                                )!.type
                              ].label
                            }{' '}
                            #{event.buildingId}
                          </Button>
                        )}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="border-l-2 border-materials pl-3 text-muted-foreground">
                  Your next contribution starts the record. Earlier saved
                  buildings keep their original creator attribution.
                </p>
              )}
              <p className="text-xs text-muted-foreground">
                Latest 120 contributions. Earlier buildings keep their creator
                credits.
              </p>
            </>
          )}
        </div>
      </aside>
      {pending && (
        <CommandConfirmation
          store={store}
          command={pending}
          onClose={() => setPending(null)}
        />
      )}
    </>
  );
}
