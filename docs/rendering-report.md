# Induskorve rendering report

At 3× zoom in a 2,500-building city, median time spent submitting Canvas draws during a pan fell from **31.1 ms to 1.6–1.8 ms**. The renderer now prepares nearby buildings, uses the tower's existing display recess and sorts trees with the street objects around them.

![Panned view of the 2,500-building test city](images/large-city.jpg)

## Visual changes

| Detail           | First view                                                  | Second view                                                |
| ---------------- | ----------------------------------------------------------- | ---------------------------------------------------------- |
| Waterfront trees | [Lamp base through foliage](images/previous-waterfront.jpg) | [Foreground canopy covers the pole](images/waterfront.jpg) |
| Pedestrians      | [Original scale](images/previous-pedestrians.jpg)           | [Adjusted scale against doorways](images/pedestrians.jpg)  |
| Towers           | [Framed display on model 3](images/framed-tower.png)        | [Windows preserved on model 4](images/glass-tower.png)     |

**Street depth.** Trees now enter the same depth order as buildings, pedestrians, posts, lamps and props. The trunk's ground contact determines when the tree is drawn. Tree shadows stay on the ground. Three waterfront overlaps were checked at maximum zoom.

**Pedestrian proportions.** New projected heights range from 4.225 to 4.775 units, about half the previous 8.5 to 9.6. Shadows, hover targeting and selection rings follow the new scale. Minimum hit areas remain generous for selecting and dragging. The camera defaults, movement speeds and portrait sizes are unchanged.

**LED panels.** Open **City → Building collection → Skyscraper** to see model 3 of 5. This is Kenney's Skyscraper E, the only supplied model with a suitable recessed sign. The [asset tool](../tools/bake-kenney.mjs) measures its inner mesh and checks the opening dimensions. The screen uses the existing raised frame and ledge with a thin inner seal. City adverts and uploaded images share the same 1:3 display surface.

The four glass towers and other unframed buildings have no LED or artwork controls. Previously saved artwork remains stored and hidden on incompatible models. Selecting Skyscraper in the workshop starts with model 3. New cities use it for the central tower at (2, 2). Existing cities keep their models and may have no visible LED until a framed tower is added.

## Loading and drawing

The [render window](../src/rendering/canvas/render-window.ts) spans **1.5× the screen width and 1.5× its height**, or 2.25 times the viewport area. Each side starts with a quarter-screen margin. The window recenters when movement consumes 80% of either margin, before the screen reaches the edge. Zoom, resize and world changes also refresh it.

- The renderer looks up projected tile rows in the existing maps. Extra bounds keep roofs, smoke, shoreline edges and crossing network lines visible.
- Small pans reuse a cropped ground image. The renderer sorts stationary objects once per window and merges moving pedestrians on each draw. Pointer targeting queries the nearby columns.
- Shared sprite sheets decode once when needed. Framed towers start loading custom artwork in the buffer. The renderer releases private image references and display canvases when they leave. Lightweight layout metadata can stay cached while the building record exists.
- The city simulation, street graph, saves and live state still cover the whole world. This is a client rendering optimization. It does not stream city records from a server.

### Working set after the benchmark pan

| Zoom           | Buildings prepared | Ground tiles | Network links retained |
| -------------- | -----------------: | -----------: | ---------------------: |
| 1×             |              1,485 |        2,730 |                  1,486 |
| 1.5×           |                899 |        1,580 |                    967 |
| 3×             |                287 |          442 |                    327 |
| Complete world |              2,500 |        5,037 |                  2,499 |

At 3×, only 11.5% of the buildings entered the buffer in this sample. Actual drawing also checks the viewport. The working set grows as the camera zooms out.

## Measurements

One baseline and three final runs used the same deterministic city in headless Chromium 156 at 1280 × 800, device pixel ratio 1 and 3× zoom. Each scenario had ten warm-up draws and 60 timed draws. The table shows the range across the three final runs. Lower values are faster.

| Scenario                 | Baseline median | Final median | Baseline 95th percentile | Final 95th percentile | Slowest final sample |
| ------------------------ | --------------: | -----------: | -----------------------: | --------------------: | -------------------: |
| Stationary camera        |          2.7 ms |   1.8–1.9 ms |                   3.3 ms |            2.0–4.9 ms |              21.9 ms |
| Continuous pan           |         31.1 ms |   1.6–1.8 ms |                  43.9 ms |            1.9–5.7 ms |              30.4 ms |
| Stationary with networks |          5.0 ms |   2.0–2.8 ms |                   7.4 ms |            2.2–3.7 ms |              20.5 ms |

The benchmark times synchronous work inside the Canvas renderer. It excludes initial loading, world projection, simulation, pathfinding, UI and browser compositing. These figures cannot establish a device frame rate. Occasional slower draws remain, including a 30.4 ms pan sample. Dense views at low zoom and high-resolution displays need separate testing on target hardware. The larger terrain cache also costs memory. At 1280 × 800 and pixel ratio 1, its raw RGBA storage is about 8.8 MiB.

To repeat the measurement, run `npm run dev` and then `node tools/benchmark-renderer.mjs` in a second terminal. The [benchmark](../tools/benchmark-renderer.mjs) uses Playwright Chromium and defaults to the local Vite server on port 5173. Set `BENCH_URL` or `CHROMIUM_PATH` when needed. It constructs its city in memory.

## Verification

- Production build, lint, client and server type checks, formatting and **78 unit tests** passed.
- **24 browser tests** passed, covering waterfront depth, all five tower variants, loading and releasing offscreen artwork, placement, save reloads, pedestrian controls, mobile layouts and reduced motion.
- Regenerated the display metadata using the four supplied Kenney packs. The four sprite sheets remained byte-identical. The [pre-Kenney archive](../archive/pre-kenney.zip) passed its integrity check.
- The work is local to this workspace. Hosted multiplayer, physical devices and deployment were outside the verification run.
