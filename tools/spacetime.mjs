import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

export const portable = resolve(
  '.local-tools/spacetime-2.13.0/spacetimedb-cli.exe',
);
export function cli(args, options = {}) {
  const { configPath, ...spawnOptions } = options;
  const binary =
    process.env.SPACETIME_CLI ||
    (existsSync(portable) ? portable : 'spacetime');
  const prefix =
    binary === portable
      ? ['--root-dir', resolve('.local-tools/spacetime-data')]
      : [];
  if (configPath || binary === portable)
    prefix.push(
      '--config-path',
      configPath || resolve('.local-tools/cli.toml'),
    );
  const result = spawnSync(binary, [...prefix, ...args], {
    stdio: 'inherit',
    windowsHide: true,
    ...spawnOptions,
  });
  if (result.error)
    throw new Error(
      'Install SpacetimeDB CLI 2.13.0 or set SPACETIME_CLI to its executable.',
      { cause: result.error },
    );
  if (result.status !== 0)
    throw new Error(`SpacetimeDB CLI exited with ${result.status}.`);
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === resolve('tools/spacetime.mjs')
) {
  const action = process.argv[2];
  if (action === 'build') cli(['build', '--module-path', 'spacetimedb']);
  else if (action === 'generate')
    cli([
      'generate',
      '--lang',
      'typescript',
      '--module-path',
      'spacetimedb',
      '--out-dir',
      'src/infrastructure/spacetimedb/module-bindings',
      '-y',
    ]);
  else if (action === 'publish' || action === 'publish-live') {
    const live = action === 'publish-live';
    const database = live
      ? process.env.VITE_SPACETIMEDB_DATABASE
      : process.env.SPACETIMEDB_DATABASE;
    const server = live
      ? process.env.VITE_SPACETIMEDB_URI
      : process.env.SPACETIMEDB_URI;
    const auth =
      (live ? process.env.VITE_CITY_AUTH : process.env.INDUSKORVE_AUTH_MODE) ||
      'oidc';
    if (
      !database ||
      !server ||
      !['oidc', 'name'].includes(auth) ||
      (auth === 'oidc' && !process.env.SPACETIMEAUTH_CLIENT_ID)
    )
      throw new Error(
        'Set the database, server and an explicit name mode or SpacetimeAuth client ID.',
      );
    if (process.env.INDUSKORVE_DEV_AUTH || process.env.INDUSKORVE_TEST_TICK_MS)
      throw new Error(
        'Remove local-test overrides before publishing a live database.',
      );
    const args = [
      'publish',
      database,
      '--delete-data=never',
      '--module-path',
      'spacetimedb',
      '--server',
      server,
    ];
    const { SPACETIMETOKEN, ...environment } = process.env;
    const env = { ...environment, INDUSKORVE_AUTH_MODE: auth };
    if (live && SPACETIMETOKEN) {
      // Cloud supplies a placeholder. Only its HTTPS proxy sees the credential.
      if (server !== 'https://maincloud.spacetimedb.com')
        throw Error('The Cloud publishing secret is only for Maincloud.');
      const directory = mkdtempSync(resolve(tmpdir(), 'induskorve-publish-'));
      try {
        const configPath = resolve(directory, 'cli.toml');
        writeFileSync(
          configPath,
          `spacetimedb_token = ${JSON.stringify(SPACETIMETOKEN)}\n`,
          { mode: 0o600 },
        );
        cli(args, { env, configPath });
      } finally {
        rmSync(directory, { recursive: true, force: true });
      }
    } else cli(args, { env });
  } else throw new Error('Use build, generate or publish.');
}
