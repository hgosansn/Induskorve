# Induskorve

**An industrial city, built one contribution at a time.**

Explore an island city of foundries, workshops, homes and shops. Follow a pedestrian through town, connect a factory to power or fund the next city project.

![Induskorve island with Kenney buildings and streets](docs/images/city-island.jpg)

**[Play the prototype](https://hgosansn.github.io/Induskorve/)** · [How it works](docs/gameplay-foundation.md) · [Run locally](#run-locally)

## A city worth looking into

- **One continuous city.** Pan and zoom from the skyline to a factory apron. Construction reveals nearby ground and grows an irregular city outline.
- **Useful contributions.** Inspect shortages, forecast changes, place buildings and retrofit machinery. Power, storage, production and heat recovery follow explicit local rules.
- **Projects with a purpose.** Contribute stored metal to unlock pooled funding and coordinated dispatch. Accepted actions retain contribution attribution.
- **A mixed skyline.** Browse 39 building models in **City → Building collection**. Join to choose a model, change its size, fit equipment or enable the framed LED display on Skyscraper 3.
- **Street life.** Mini Characters follow sidewalks and cross at intersections. Click to inspect them or drag your own pedestrian to a nearby path.
- **Map controls.** Use the layer button for network lines. Open **City** to show individual networks, the grid, pixel rendering or rain.

![Street detail with machinery, homes, shops and facade screens](docs/images/streets-and-screens.jpg)

## Try the contribution loop

Start as a spectator. Open **City projects** to explore the district's needs, projects and history. **Join city** unlocks contribution controls and gives you a local character. Preview the effect of a change before confirming it, then inspect the result.

![City projects showing material funding and technology unlocks](docs/images/city-projects.jpg)

| Action                        | Control                                    |
| ----------------------------- | ------------------------------------------ |
| Move around                   | Drag the city background                   |
| Zoom                          | Mouse wheel or City controls               |
| Inspect a building            | Click its ground square                    |
| Inspect a pedestrian          | Click near the character                   |
| Move your pedestrian          | Drag and drop near a sidewalk or entrance  |
| Build                         | Join → Add building → Choose location      |
| Cancel placement or selection | Escape; right-click also cancels placement |
| Explore the artwork           | City → Building collection                 |

## Prototype status

The [Pages build](https://hgosansn.github.io/Induskorve/) targets one shared SpacetimeDB city. Every connected game tab counts as a session, including spectators. Choose **Join city** to create your first citizen. In another tab, open **Continue as …** to use a saved citizen or **Create a new citizen** to play independently. Each tab remembers its choice on refresh. Clearing site data loses access to those citizens. See [live setup and deployment](docs/spacetimedb.md).

Use `npm run build:live` for the shared client. The ordinary `npm run dev` and `npm run build` use the local prototype by default. Local saves stay in this browser. Live production runs on the server even when everyone leaves. Ambient walkers do not count as sessions.

The game uses [Kenney’s CC0 artwork](docs/kenney.md) from City Kit Industrial, Commercial, Roads and Mini Characters. The editable GLBs and colormaps are in `art/kenney/`. The [previous project snapshot](archive/pre-kenney.zip) preserves the old assets, procedural generation and testing interfaces.

## Engineering notes

The **Docs** button opens a separate tab at `./docs/`. Try moving the camera past the buffer threshold, walking behind a tree or changing the street layout. The illustrated [introduction](docs/src/content/docs/index.mdx) and articles use Astro Starlight.

Run `npm run dev` for both sites. Vite serves a fresh static build at `/docs/` on startup. For live editing, use `npm run docs:dev` on port 4321. Run `npm run docs:build` to refresh the copy served by Vite. Run `npm run build` then `npm run preview` to check the static site and its search index. Only the pages in `docs/src/content/docs/` enter the public collection. Project notes in `docs/*.md` stay outside it.

To add a note, write one MDX article on an implemented technique, register its slug and sidebar label in `docs/src/notes.mjs`, and add its illustration in `Cover.astro`. The cards take their titles and descriptions from the articles. Use a small working example and explain the trade-off. Include a way to reproduce any measurements.

## Run locally

Use **Node.js 24** and npm:

```sh
npm ci
npm run dev
```

Open the localhost URL printed by Vite. Check and build with:

```sh
npm run check
npm run build
npm run preview
```

For browser tests:

```sh
npx playwright install chromium
npm run test:e2e
```

`npm run test:live` additionally requires SpacetimeDB CLI/server 2.13.0 and creates isolated test databases. See [setup](docs/spacetimedb.md).

## Inside the project

React 19, strict TypeScript, Vite, Tailwind 4, shadcn/ui, Zustand and Zod support the Canvas 2D renderer. The renderer shares four local sprite sheets across city and preview canvases. Static terrain is cached. Animated systems respect visibility and reduced motion.

| Area                                | Location                                         |
| ----------------------------------- | ------------------------------------------------ |
| Rules and shared content            | `src/domain/city/`, `shared/city/`               |
| Commands and state                  | `src/application/`                               |
| Contribution and inspection UI      | `src/features/city/`                             |
| Building kit and rendering          | `src/rendering/assets/`, `src/rendering/canvas/` |
| Live gateway and generated bindings | `src/infrastructure/spacetimedb/`                |
| Authoritative live module           | `spacetimedb/src/`                               |

See [architecture](docs/architecture.md), [persistent actions](docs/persistent-actions.md), [asset sources and rebuilding](docs/kenney.md) and [streets](docs/streets.md).

## Saves and deployment

Existing `onecity-v2` saves migrate to `induskorve:city:v3` on the next saved action. Invalid saves are preserved. A different hostname has separate storage; your localhost city does not automatically transfer to the hosted prototype.

GitHub Actions checks and builds the app, then publishes `dist/` to GitHub Pages on pushes to `main`. Release output excludes source art and the archived development pages. See [deployment](docs/deployment.md).
