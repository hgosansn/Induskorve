// Block publishing a broken Pages build if the database still has its starter module.
export async function checkLiveSchema(uri, database) {
  const response = await fetch(
    new URL(`/v1/database/${database}/schema?version=10`, uri),
    {
      signal: AbortSignal.timeout(15000),
    },
  );
  if (!response.ok)
    throw Error(`SpacetimeDB schema request failed (HTTP ${response.status}).`);
  const { sections } = await response.json();
  const schema = Object.assign({}, ...sections);
  const missing = [
    ...['world', 'building', 'citizen', 'activeSessions'].filter(
      (name) =>
        !schema.Tables?.some(
          (table) => table.source_name === name && table.table_access.Public,
        ),
    ),
    ...['executeCommand', 'updatePresence'].filter(
      (name) =>
        !schema.Reducers?.some((reducer) => reducer.source_name === name),
    ),
    ...['myCursor', 'myReceipts', 'myPlayerState'].filter(
      (name) => !schema.Views?.some((view) => view.source_name === name),
    ),
  ];
  if (missing.length)
    throw Error(
      `Missing city schema (${missing.join(', ')}). Publish the database module with npm run db:publish:live before deploying Pages.`,
    );
}
if (import.meta.main) {
  await checkLiveSchema(
    process.env.VITE_SPACETIMEDB_URI,
    process.env.VITE_SPACETIMEDB_DATABASE,
  );
  console.log('The shared city module is installed.');
}
