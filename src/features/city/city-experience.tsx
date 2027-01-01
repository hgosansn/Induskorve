import {
  lazy,
  Suspense,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { MotionConfig } from 'motion/react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Toaster, toast } from 'sonner';
import type { CityStore } from '../../application/city-store';
import type { NetworkLayer } from '../../domain/city/model';
import type { CityScene } from '../../rendering/canvas/scene';
import { CityCanvas } from './city-canvas';
import { BuildingWorkshop } from './building-workshop';
import {
  BookOpen,
  ClipboardList,
  SlidersHorizontal,
  Minus,
  Plus,
  LocateFixed,
  Layers,
  CloudRain,
  Grid2X2,
  Blocks,
  ChevronDown,
} from 'lucide-react';
import { guestSuffix } from './guest-label';
import { CityBrand } from './city-brand';
import { PedestrianInspector } from './pedestrian-inspector';
import { CityGuide } from './city-guide';
const JoinCityDialog = lazy(() =>
  import('./join-city-dialog').then((m) => ({ default: m.JoinCityDialog })),
);
const StructureInspector = lazy(() =>
  import('./structure-inspector').then((m) => ({
    default: m.StructureInspector,
  })),
);
export function CityExperience({ store }: { store: CityStore }) {
  const citizenId = store((s) => s.citizenId),
    world = store((s) => s.world),
    layer = store((s) => s.layer),
    grid = store((s) => s.grid),
    warning = store((s) => s.warning),
    selectedId = store((s) => s.selectedId),
    guideOpen = store((s) => s.guideOpen),
    mode = store((s) => s.mode),
    signedIn = store((s) => s.signedIn),
    nameOnly = store((s) => s.nameOnly),
    profiles = store((s) => s.guestProfiles),
    returningName = profiles?.[0]?.name,
    suffix = profiles?.[0] && guestSuffix(profiles[0], profiles),
    activeSessions = store((s) => s.activeSessions),
    connectionStatus = store((s) => s.connectionStatus),
    pending = store((s) => s.pending),
    joinPrompt = store((s) => s.joinPrompt);
  const hydrated = store(
    (s) => s.mode !== 'live' || s.liveRevision !== undefined,
  );
  const citizen = world.citizens.find((c) => c.id === citizenId);
  const scene = useRef<CityScene | null>(null);
  const shell = useRef<HTMLElement>(null),
    header = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (!shell.current || !header.current) return;
    const measure = () =>
      shell.current?.style.setProperty(
        '--city-panel-top',
        `${header.current!.offsetTop + header.current!.offsetHeight + 16}px`,
      );
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(header.current);
    return () => observer.disconnect();
  }, []);
  const onReady = useCallback((value: CityScene | null) => {
    scene.current = value;
  }, []);
  const [joinOpenLocal, setJoinOpenLocal] = useState(false);
  const [pixelStyle, setPixelStyle] = useState(false);
  const [rain, setRain] = useState(false);
  const joinOpen = joinOpenLocal || joinPrompt;
  const setJoinOpen = (open: boolean) => {
    if (!open && store.getState().pending) return;
    setJoinOpenLocal(open);
    if (!open) store.setState({ joinPrompt: false });
  };
  const [workshopOpen, setWorkshopOpen] = useState(false);
  return (
    <MotionConfig reducedMotion="user">
      <main
        ref={shell}
        className="relative h-dvh min-h-80 overflow-hidden bg-background text-foreground"
      >
        {hydrated ? (
          <CityCanvas store={store} onReady={onReady} />
        ) : (
          <p
            role="status"
            className="grid h-full place-items-center text-sm text-muted-foreground"
          >
            Waiting for the shared city…
          </p>
        )}
        <header
          ref={header}
          className="absolute inset-x-4 top-5 flex flex-wrap items-center justify-between gap-3 sm:inset-x-9"
        >
          <div className="city-identity">
            <CityBrand
              sessions={activeSessions}
              connected={connectionStatus === 'ready'}
              status={
                mode === 'live'
                  ? connectionStatus === 'ready'
                    ? 'Shared city'
                    : connectionStatus
                  : 'Local city'
              }
            />
            <a
              className="docs-link"
              href="./docs/"
              target="_blank"
              rel="noopener"
              title="Engineering notes (opens in a new tab)"
            >
              <BookOpen aria-hidden="true" />
              Docs
            </a>
          </div>
          <div className="city-actions flex max-w-full items-center gap-3">
            <Button
              variant="outline"
              className="projects-action"
              aria-expanded={guideOpen}
              onClick={() =>
                store.getState().setGuideOpen(!store.getState().guideOpen)
              }
            >
              <ClipboardList />
              {citizen ? 'Contribute' : 'City projects'}
            </Button>
            <Dialog>
              <DialogTrigger asChild>
                <Button className="city-action" variant="outline">
                  <SlidersHorizontal />
                  City
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>City controls</DialogTitle>
                  <DialogDescription>
                    {world.buildings.length} structures ·{' '}
                    {world.citizens.length}{' '}
                    {mode === 'live' ? 'citizens' : 'local citizens'} · 24
                    ambient walkers.{' '}
                    {mode === 'live'
                      ? 'Saved to the shared city. Production advances every 10 seconds, including while you are away.'
                      : 'Saved in this browser. Local production runs every 10 seconds while joined and visible.'}{' '}
                    Feedstock is unlimited.
                  </DialogDescription>
                </DialogHeader>
                <p className="rounded-xl bg-muted p-3 text-sm font-bold text-primary">
                  Cycle {world.economy?.cycle ?? 0} ·{' '}
                  {world.economy?.shippedMetal ?? 0} metal dispatched
                </p>
                <ToggleGroup
                  type="single"
                  className="network-picker"
                  value={layer}
                  onValueChange={(v) => {
                    if (v) store.getState().setLayer(v as NetworkLayer);
                  }}
                  aria-label="Network visibility"
                >
                  {[
                    ['all', 'All'],
                    ['power', 'Power'],
                    ['materials', 'Materials'],
                    ['off', 'Buildings'],
                  ].map(([value, label]) => (
                    <ToggleGroupItem key={value} value={value!}>
                      {label}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
                <BuildingWorkshop store={store} browse />
                <div className="view-options">
                  <Button
                    variant="outline"
                    aria-pressed={pixelStyle}
                    onClick={() => {
                      setPixelStyle(!pixelStyle);
                      scene.current?.atmosphere(!pixelStyle, rain);
                    }}
                  >
                    <Blocks />
                    Pixel style
                  </Button>
                  <Button
                    variant="outline"
                    aria-pressed={rain}
                    onClick={() => {
                      setRain(!rain);
                      scene.current?.atmosphere(pixelStyle, !rain);
                    }}
                  >
                    <CloudRain />
                    Rain
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => scene.current?.zoom(-1)}
                  >
                    <Minus /> Zoom out
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => scene.current?.home()}
                  >
                    <LocateFixed /> Reset camera
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => scene.current?.zoom(1)}
                  >
                    <Plus /> Zoom in
                  </Button>
                  <Button
                    variant="outline"
                    aria-pressed={grid}
                    onClick={() => store.getState().toggleGrid()}
                  >
                    <Grid2X2 />
                    Grid
                  </Button>
                </div>
                {citizen && (
                  <>
                    <p className="text-sm [overflow-wrap:anywhere]">
                      {citizen.name}
                    </p>
                    <Button
                      variant="outline"
                      onClick={() => scene.current?.findCitizen()}
                    >
                      Find my pedestrian
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => store.getState().leave()}
                    >
                      Leave edit mode
                    </Button>
                  </>
                )}
                {mode === 'live' && signedIn && (
                  <Button
                    className="join-action"
                    disabled={pending}
                    onClick={() => {
                      void store
                        .getState()
                        .signOut()
                        .catch(() =>
                          toast.error('Sign-out could not complete.'),
                        );
                    }}
                  >
                    Sign out
                  </Button>
                )}
              </DialogContent>
            </Dialog>
            {citizen ? (
              <BuildingWorkshop
                store={store}
                open={workshopOpen}
                onKeyboardPlacement={() => scene.current?.focus()}
                onOpenChange={setWorkshopOpen}
              />
            ) : (
              <Dialog open={joinOpen} onOpenChange={setJoinOpen}>
                <DialogTrigger asChild>
                  <Button
                    className="join-action min-w-0"
                    data-returning={returningName ? true : undefined}
                    title={
                      returningName
                        ? `Continue as ${returningName}${suffix} or choose another citizen`
                        : undefined
                    }
                    disabled={
                      pending ||
                      (mode === 'live' &&
                        (signedIn || nameOnly) &&
                        connectionStatus !== 'ready')
                    }
                    onClick={(event) => {
                      if (mode === 'live' && !nameOnly && !signedIn) {
                        event.preventDefault();
                        void store
                          .getState()
                          .signIn()
                          .catch(() =>
                            toast.error(
                              'Sign-in could not start. Please try again.',
                            ),
                          );
                      }
                    }}
                  >
                    <span
                      aria-hidden="true"
                      className="worker-portrait shrink-0"
                    />
                    {returningName ? (
                      <>
                        <span className="flex min-w-0 max-w-80 max-sm:flex-col max-sm:leading-tight sm:gap-1">
                          <span className="shrink-0 max-sm:text-xs">
                            Continue as
                          </span>
                          <span className="flex min-w-0 justify-center gap-1">
                            <span className="truncate">{returningName}</span>
                            {suffix && (
                              <span className="shrink-0">{suffix}</span>
                            )}
                          </span>
                        </span>
                        <ChevronDown aria-hidden="true" />
                      </>
                    ) : (
                      'Join city'
                    )}
                  </Button>
                </DialogTrigger>
                {joinOpen && (
                  <Suspense fallback={null}>
                    <JoinCityDialog store={store} onOpenChange={setJoinOpen} />
                  </Suspense>
                )}
              </Dialog>
            )}
          </div>
          {warning && (
            <div
              role="alert"
              className="basis-full border-l-2 border-power bg-background p-3 text-sm text-power"
            >
              <p>{warning}</p>
              {mode === 'live' && (
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-2"
                  disabled={
                    connectionStatus === 'connecting' ||
                    connectionStatus === 'synchronizing'
                  }
                  onClick={() => {
                    void store
                      .getState()
                      .reconnect()
                      .catch(() =>
                        toast.error('The city is still unavailable.'),
                      );
                  }}
                >
                  Reconnect
                </Button>
              )}
            </div>
          )}
        </header>
        <nav className="map-tools" aria-label="Map controls">
          <div>
            <Button
              size="icon"
              variant="ghost"
              aria-label="Zoom in"
              onClick={() => scene.current?.zoom(1)}
            >
              <Plus />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              aria-label="Zoom out"
              onClick={() => scene.current?.zoom(-1)}
            >
              <Minus />
            </Button>
          </div>
          <Button
            variant="outline"
            size="icon"
            aria-label="Recenter city"
            title="Recenter city"
            onClick={() => scene.current?.home()}
          >
            <LocateFixed />
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label="Show networks"
            title="Show networks"
            aria-pressed={layer !== 'off'}
            onClick={() =>
              store.getState().setLayer(layer === 'off' ? 'all' : 'off')
            }
          >
            <Layers />
          </Button>
        </nav>
        <a
          className="kenney-credit"
          href="https://kenney.nl/"
          target="_blank"
          rel="noopener noreferrer"
        >
          Assets by <strong>Kenney</strong>
        </a>
        <CityGuide
          store={store}
          onInspect={(id) => {
            store.getState().select(id);
            scene.current?.findBuilding(id);
          }}
          onPlan={() => {
            store.getState().cancel();
            setWorkshopOpen(true);
          }}
        />
        {selectedId !== null && (
          <Suspense fallback={null}>
            <StructureInspector
              store={store}
              onInspect={(id) => scene.current?.findBuilding(id)}
            />
          </Suspense>
        )}
        <PedestrianInspector store={store} />
      </main>
      <Toaster theme="light" position="top-center" closeButton />
    </MotionConfig>
  );
}
