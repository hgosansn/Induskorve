# Kenney city art

The game uses four [Kenney](https://kenney.nl/) collections supplied with this project. The original model files and colormaps are under `art/kenney/`. Each folder includes the original [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) notice. The game links to Kenney at the lower right.

| Source                                                           | GLBs retained | In the game                                                                                                    |
| ---------------------------------------------------------------- | ------------: | -------------------------------------------------------------------------------------------------------------- |
| [City Kit Roads 2.2](../art/kenney/roads/License.txt)            |            95 | Street tiles for all 16 connection patterns, streetlights, signs, cones, dumpsters and electrical poles        |
| [City Kit Industrial 2.0](../art/kenney/industrial/License.txt)  |            37 | 20 buildings for power, ironworks and storage, plus stacks, tanks, containers, solar panels and a wind turbine |
| [City Kit Commercial 2.1](../art/kenney/commercial/License.txt)  |            41 | 19 buildings for homes, shops and skyscrapers, plus an optional canopy                                         |
| [Mini Characters 2.0](../art/kenney/mini-characters/License.txt) |            43 | 14 civilian and worker models, each with a standing pose and eight frames from its walk clip                   |

All 216 GLBs are available for future changes. Alternate exports, preview images and web shortcuts from the ZIPs are omitted. Bridges, sloped roads, low-detail duplicates, fantasy characters and most accessories remain source material.

## Changing the artwork

1. Edit a model or its colormap under `art/kenney/`. Keep its texture path relative to the GLB. To add a model, include it in the selection in `tools/bake-kenney.mjs`.
2. Run `npm ci` and install Playwright Chromium with `npx playwright install chromium` if needed. Run `npm run assets:kenney` from the project root. With system Chromium, set `CHROMIUM_PATH` to the browser executable. The bake reads local files through Playwright and uses Three.js in a headless browser. No Kenney requests are made.
3. Review the four WebP sheets and `frames.json` under `src/rendering/assets/kenney/`. Commit these generated files with source changes. Regular builds use the checked-in sheets. Neither Three.js nor the GLBs are shipped to players.
4. Check **City → Building collection** and **Add building**, then verify a placement, a reload and the network layer. Run `npm run check`, `npm run build` and `npm run test:e2e`.

## How the city maps to models

`canvas/building-layout.ts` maps each saved role, shape and seed to a stable model. The size slider scales its footprint and height together. The former balcony flag controls the canopy. The catalog order and shape group boundaries matter for saved cities. Keep them stable when extending the collection or version the mapping first. The same renderer draws the workshop, collection, ghost and placed building. Model choice leaves capacity, permissions, ownership and production rules unchanged.

The camera projects one tile to a 54 × 27 diamond. The bake centers each model on its ground contact. Equipment artwork represents module state. These anchors are visual approximations. They do not validate mechanical clearances or structural loads. The electrical endpoint and pole use a shared position and height. Animated network traffic, smoke and city signs stay on Canvas. The camera, streets, project rules and persistence remain independent of model files.

### Solar roofs

Each of the eight warehouse models has four mount points in the export tool. A downward ray at each point locates the roof and its normal. Sloping roofs use flush panels aligned to that normal. The curved warehouse uses a single narrow strip of its barrel roof. Flat decks use tilted racks facing the camera. The exporter checks nine points under each mount and stops if the surface no longer supports it.

The exporter draws the building into the depth buffer to hide panel pixels behind parapets. It packs four transparent crops per warehouse into the industrial sheet, one for each panel count. The game draws one crop using the building's scale and origin, so the preview and placed building stay aligned at every size. No roof geometry is queried during play.

### Display frames

Only Skyscraper E (model 3 of 5) has a recessed display frame. The bake measures the inner insert on that mesh after rotation and validates its dimensions. The renderer projects artwork into the opening, preserving the raised frame and ledge. Adding another display requires a verified opening on that model. Glass towers and unframed walls omit display controls. Previously saved artwork stays in the save, hidden on incompatible models.

Mini Characters use an identity-based column and a shared idle or walk row. The UI also uses this sheet for portraits. The CSS portrait crop assumes 14 columns and 9 rows. Update it if that layout changes. The stock models keep their original textures.

## Previous project

[The pre-Kenney archive](../archive/pre-kenney.zip) is a Git snapshot of `ee1ecf7af0bfdd73f1a737de5221d0a3597736f2`. It includes the earlier artwork, assembly renderer, WFC tools, design atlas, mesh pilot, parts and asset studies, daily playtest, matching tests and documentation. Extract into a separate directory to inspect or run the old project. The archive contains tracked files only. Browser saves are independent of this archive.
