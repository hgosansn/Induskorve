# SpacetimeDB live integration

The GitHub Pages build uses the public settings in [`.env.live`](../.env.live) for [induskorve-v493s](https://spacetimedb.com/@hgosansn/induskorve-v493s) on Maincloud. The database identity is `c2000b86863fad9a276739452486c3b7d4500689cd17e2edf7f27b8f8c87a77e`. Local development and the ordinary test build keep their separate browser saves.

## Join and observe

Every open game connection contributes one active session, including spectators. Two tabs with one citizen count twice. The server updates a single public total from the private session table on connect and disconnect. The client subscribes to this row separately from world changes and hides the count during disconnection. After an abrupt network loss, the count can lag until the server detects the disconnect.

Choose **Join city** and enter a public name. Returning visitors can open **Continue as …** and pick a saved citizen, **Create a new citizen**, or **Keep watching**. Each tab starts in spectator mode and remembers its own selection on refresh. To switch, open **City**, choose **Leave edit mode** and open the citizen picker again. The pencil next to a citizen explicitly renames that citizen in every tab.

Each saved guest has a separate server-issued SpacetimeDB credential in local storage scoped to the endpoint, database and identity. The active credential also lives in the tab's session storage. The first visit after upgrading moves the previous shared credential to its owner's entry once the server confirms the profile. Names can coincide. Only the server-issued identity grants creator controls. Anyone using the same browser profile can choose its saved citizens. Clearing site data loses access and there is no guest account recovery.

## Deploy the shared city

Use Node 24, `npm ci` and the SpacetimeDB 2.13.0 CLI. Sign in as a database publisher with `spacetime login` or use the Cloud HTTP secret below. Keep credentials out of source, chat and Vite settings.

In Codex Cloud, bind the publisher token as an HTTP secret named `SPACETIMETOKEN` with `maincloud.spacetimedb.com` as its allowed domain. Supply the token without a Bearer prefix. Check that the binding is active in the running environment. The live publish command puts the proxy placeholder in a private temporary CLI configuration and removes it when the command exits. The Cloud proxy supplies the credential on the outgoing HTTPS request. With no binding, the command uses the existing CLI login. Publishing remains manual.

1. Run `npm run test:live` to test an isolated starter-module upgrade, the SDK and two real browser contexts.
2. Run `npm run db:publish:live` from the repository root. This selects the database and name mode from `.env.live`, passes `INDUSKORVE_AUTH_MODE=name` to the server and forbids data deletion. Check the target when the CLI prompts. The first connection initializes an empty upgraded starter database. Existing worlds are preserved.
3. Run `npm run build:live` and `npm run preview` to check the shared client. This connects to the real database. Open two tabs and check that the count updates when one closes. Use the isolated tests for creating test citizens.
4. The Pages workflow builds with the repository docs path and verifies the hosted schema before uploading. If the check reports a missing city module, publish the module before retrying Pages.

## Optional account sign-in

For an OIDC deployment set `VITE_CITY_AUTH=oidc`, `VITE_SPACETIMEAUTH_CLIENT_ID` and the corresponding server `SPACETIMEAUTH_CLIENT_ID`. Register the exact Pages callback URL, including its trailing slash. The server checks the issuer and audience by default. Name mode requires an explicit server setting. Switching modes does not transfer guest ownership to an account.

## SDK and module tools

Install SpacetimeDB CLI 2.13.0, or set `SPACETIME_CLI` to its executable. The Windows wrapper also recognizes the ignored portable installation under `.local-tools/spacetime-2.13.0/`. Set `SPACETIME_STANDALONE` for a standalone server executable elsewhere when running integration tests.

```sh
npm run db:build
npm run db:generate
npm run test:live
```

Generated TypeScript bindings under `src/infrastructure/spacetimedb/module-bindings/` are actual CLI output and ship with the client. Regenerate after changing exported module schema/reducers. They are excluded from authored formatting/linting, but frontend typechecking checks their use.

`test:live` creates fresh loopback-only, in-memory databases and temporary signing keys under ignored `.local-tools/live-tests/`. It checks two-client conflicts, receipt replay/privacy, foreign permissions, exact funding, technology grants, conservation, reconnect/multi-tab presence, production-auth rejection and the real live store. It then checks separate browser profiles and two tabs in the same profile against the SDK-backed UI, including guest creation, selection, refresh, explicit renaming and preserved local saves. Screenshots are saved in that run directory. The guest test uses the same name mode as Pages. Only isolated tests enable accelerated ticks. Test artifacts are not deployment credentials.

## Shared source and persistence

`shared/city` owns browser/server catalogs, stable building/module/resource/project/technology IDs, exchanges, network allocation, action lifetimes and strict live command validation. Browser local save v3 and live protocol v1 are separate. Nothing automatically imports or overwrites a browser city.

The gateway sends validated intent to `executeCommand`, stores uncertain requests in a session-scoped per-database/per-identity journal, and settles UI actions only through owner-filtered terminal receipts. The server derives actors from `ctx.sender`, validates source stock/building/project revisions, plans business changes before writes, and commits effects, attribution, events and receipts together. Replay never performs a second transfer. Unexpected exceptions escape for transaction rollback.

The renderer uses reversible session-only numeric handles for actual bigint IDs; commands reverse those handles without numeric coercion. Quantities are range-checked before display. Live snapshots are read-only projections, never browser saves. Connection failure preserves the last snapshot and blocks mutations. Local production timers are disabled in live mode.

## Tables

| Table                       | Visibility | Meaning                                                                                           |
| --------------------------- | ---------- | ------------------------------------------------------------------------------------------------- |
| world                       | Public     | Schema/content versions, revision, tick, bootstrap/produced/dispatched metal totals               |
| citizen                     | Public     | Identity, display name, avatar, creation time and profile revision                                |
| building                    | Public     | u64 ID, unique cell, chunk, kind/definition version, enabled state, optional creator and revision |
| buildingAppearance          | Public     | Stable seed, height, shape, balcony, display, approved media reference and revision               |
| buildingModule              | Public     | Canonical building/module key and chunk                                                           |
| warehouseStockpile          | Public     | Authoritative metal per warehouse and stock revision                                              |
| terrainTile                 | Public     | Union of local reveal disks; canonical cell/chunk keys                                            |
| cityProject                 | Public     | Frozen definition/requirement, delivered amount, completion time and revision                     |
| projectContribution         | Public     | Project/identity aggregate, amount and last update                                                |
| technologyUnlock            | Public     | Stable grant, definition version, project, event and time                                         |
| worldEvent                  | Public     | Accepted action, actor/name snapshot, structure/project/resource/amount, summary and revision     |
| billboardAsset              | Public     | Approved media metadata; no unreviewed upload bytes                                               |
| network / networkMembership | Public     | Rebuildable topology projections, not independent resource balances                               |
| activeSessions              | Public     | One total of active database connections                                                          |
| presence                    | Public     | Temporary location/online status; expired through session/lifecycle logic                         |
| playerState                 | Private    | Own last-seen event marker                                                                        |
| commandCursor               | Private    | Last settled sequence per Identity; never reset during receipt pruning                            |
| commandReceipt              | Private    | Actor/request key, unique actor/sequence, canonical payload and terminal result                   |
| session                     | Private    | Connection ID → Identity, for multi-tab presence                                                  |
| actionAllowance             | Private    | Reserved, inactive balancing state                                                                |
| simulationState             | Private    | Scheduler/topology bookkeeping                                                                    |

The old schema-only network `inventory` placeholder was removed. Metal has one stockpile representation; network totals are projections. Multi-resource recipes require an explicit migration, not a second balance beside warehouse metal.

Reducers must validate foreign references and compound keys; these are not automatic foreign-key constraints. Unique cell keys protect occupancy. `shared/city/keys.ts` handles canonical keys and floor division for negative chunks. Chunk keys prepare future subscription partitioning; this first live client subscribes to the complete bounded city. Absent creators identify system-owned founding infrastructure; no guessed user owns it.

## Reducers and simulation

`schema.ts` owns table definitions; `reducers.ts` owns initialization, connection lifecycle, command execution, presence, private production scheduling and owner-filtered views. `index.ts` exports only the actual module endpoints and default schema. `authority.ts` holds pure planners; `reducer-foundation.ts` adapts receipt planning to SDK tables.

Fresh databases start with public power, warehouse and foundry buildings and catalog-backed city projects. Each placement persists a union of local reveal disks. Road occupancy and duplicate cells are rejected. Construction, raw feedstock and machinery remain free in this pilot. Cooperative module additions and public stock contributions are allowed; module removal, shutdown/restart and facade changes require the creator. There is no demolition reducer.

One private scheduled reducer advances production every 10 seconds, independently of connected browsers. Its caller must be the database Identity; client invocation is rejected. It deduplicates ticks, counts only output fitting warehouse capacity and schedules one next step. There is no unbounded downtime catch-up. Disconnected players remain credited for their buildings and contributions.

The live UI routes profiles, placement, machinery, explicit operating state, single/batch dispatch, project funding, approved media IDs, last-seen markers and transient pedestrian presence through the actual SDK. Arbitrary local image uploads are not exposed in live mode. The asset registry is present, but no upload/moderation service or assets are provisioned automatically.

## Scope and remaining operations

The first live client uses a complete bounded-city subscription (maximum 2,500 structures), global summary/projects/technology and owner-filtered receipt/cursor/player-state views. Topology is derived from subscribed authoritative building/module/stock rows using the shared allocator. Network projection tables are reserved and not populated. Chunk keys exist; spatial subscription/eviction is not implemented or claimed.

External SpacetimeAuth success, callback and logout require a configured account provider. Backup/restore, schema migration drills, moderation, durable action rate limits, retention/pruning and production load acceptance remain work before a public release.

## Official references

[SpacetimeAuth React integration](https://spacetimedb.com/docs/core-concepts/authentication/spacetimeauth/react-integration/), [atomic reducers](https://spacetimedb.com/docs/intro/key-architecture/), [caller context](https://spacetimedb.com/docs/functions/reducers/reducer-context/), [lifecycle](https://spacetimedb.com/docs/functions/reducers/lifecycle/) and the installed 2.13.0 SDK declarations informed this implementation.
