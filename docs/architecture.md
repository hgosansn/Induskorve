# Architecture

## Persistent actions and live server

See [persistent actions](persistent-actions.md) for durable world/profile state, transient presence, local-only interactions, permissions and retries. `shared/city` owns SDK-independent content and the live protocol consumed by both sides. `spacetimedb/src/authority.ts` contains pure bigint planners; `reducer-foundation.ts` typechecks receipt adapters against the SDK. Actual reducers, generated SDK bindings, SpacetimeAuth and live store/read-model adapters are implemented and verified against an isolated server. The Pages build selects Maincloud and guest identities from `.env.live`. See [SpacetimeDB foundation](spacetimedb.md).

## Guided gameplay and extensible content

The city guide, contribution forecasts, project funding, technology capabilities and attributed history consume shared domain definitions. See [gameplay foundation](gameplay-foundation.md) for the implemented local loop, extension contracts, save compatibility and the multiplayer boundary.

## Dependency direction

```text
React features → application → domain
Canvas scene → render projection → domain
Browser persistence → application repository port
SpacetimeDB SDK adapter → live application port
```

The domain imports only Zod. It has no React, Canvas, storage, networking or styling dependencies. Commands enforce local spectator gating, occupancy and revealed-ground rules. Storage effects belong to the repository. UI compositions invoke commands and report errors through Sonner.

## Object model

| Record                     | Owns                                                                     | Excludes                                     |
| -------------------------- | ------------------------------------------------------------------------ | -------------------------------------------- |
| Building                   | ID, kind, grid position, operating switch, modules, creator attribution  | Height, palette, images, draw functions      |
| BuildingAppearance         | Building reference, geometry height, deterministic seed, local billboard | Services and production rules                |
| Citizen                    | Local identity and name                                                  | Authentication, Canvas motion, online status |
| ServiceState / NetworkLink | Derived allocation, demand, capacity, activity                           | Pixels, colors, animation                    |
| RenderBuilding / Walker    | Projected geometry and visual pedestrian motion                          | Persistent authority                         |

The projection joins entity and appearance records and maps service IDs to render references. Buildings, streets and pedestrians use typed Canvas renderers. Adverts, connections and scene orchestration remain in `artwork.js` behind a typed declaration.

## Rendering lifecycle

The [Kenney collection](kenney.md) supplies four local sprite sheets. The renderer selects models by building kind and saved design. The read-only collection and placement workshop share a single preview. The placement ghost and city use that same rendering path. Decoding a sheet invalidates the relevant caches even under reduced motion.

The [render window](../src/rendering/canvas/render-window.ts) covers 1.5 times the viewport in each direction and refreshes after a pan through 80% of either margin. The renderer queries projected tile rows, caches the ground, sorts stationary objects once per window and merges moving pedestrians on each draw. Network links spanning the screen remain visible even if both endpoints are outside it. The simulation retains the complete world.

Zustand commits immutable world snapshots after commands. Canvas subscribes directly; React does not receive camera or walker frames. Service allocation runs on world changes, not on every frame. Inspection memoizes allocation for stable building arrays.

The scene owns camera, hover, render caches and ambient motion. Pointer capture supports dragging outside the canvas; right-click/Escape cancel placement. AbortController removes listeners; ResizeObserver, animation requests and caches are released on unmount, including StrictMode remounts. Hidden tabs stop rendering. Reduced-motion preferences freeze visual world animation and interface transitions.

## Save integrity

The repository validates complete snapshots, unique building/cell/citizen IDs and one appearance per building. It migrates legacy appearance fields without deleting legacy data. Corrupt current data is not silently replaced by an older city. Storage failures leave the visit usable and show a warning.

Local save versions are separate from future network protocol revisions. Never use names as authority, automatically upload a local city, truncate live u64 IDs, or save a partial viewport as a complete city.

## Lean UI policy

Generic UI comes from the official shadcn registry under `components/ui`; application compositions are city-specific. Do not create a parallel design system, focus trap or animation framework. Add dependencies for actual use cases. No router is needed for this single-page canvas.

CI checks formatting, lint, frontend/server types, domain/persistence/transport invariants, browser interactions and production builds. Live multiplayer, scale, authenticated permissions and GIF playback require separate acceptance checks.

## Machinery, production and palette

`catalog.ts` owns module effects and building statistics. `networks.ts` allocates powered logistics before foundries, preserves deterministic ID ordering, and derives nearby heat recovery. `production.ts` advances one bounded integer stockpile step. The application timer runs only in a visible, joined local session, with no offline catch-up. Dispatch and module reconfiguration are validated commands; removing capacity cannot discard stored material. These rules are a local industrial pilot, not an authoritative shared economy.

The renderer joins stockpiles and module IDs to machinery. Ground exposure is derived from operational emissions within two tiles; scrubbers/outages alter it. No environmental simulation state is hidden in pixels. Placement projections use the same network rules as committed buildings and are recomputed when tile, draft or world changes, not every frame.

All authored colors live in `app/palette.css`. Tailwind aliases them and Canvas reads the same computed properties through `rendering/palette.ts`. Do not add renderer hex values or arbitrary Tailwind colors. The interface uses rounded panels, colorful flat controls and locally bundled Nunito and Fredoka fonts.
