# GitHub Pages deployment

1. Use Node 24 and run `npm ci`, `npm run check` and `npm run build:live`. Publish the [SpacetimeDB module](spacetimedb.md#deploy-the-shared-city) before deploying Pages. The workflow checks the database schema before replacing the current site.
2. In **Settings → Pages**, select **GitHub Actions**. Initial activation needs repository admin access; the workflow token cannot always enable Pages.
3. Merge the reviewed branch into `main`. `pages.yml` builds and uploads `dist/`, then deploys through the `github-pages` environment.
4. Verify the returned deployment URL. Repository setup alone is not proof of publication.

Build and PR jobs have `contents: read`; the Pages build also has `pages: write` and requests `configure-pages` enablement for initial site configuration. The deploy job gets `pages: write` and `id-token: write`. Initial activation was completed by the repository owner; the public prototype is verified live at https://hgosansn.github.io/Induskorve/. Workflows do not change repository visibility, collaborators, branch/tag protections or releases.

Vite uses `base: './'`: hashed assets resolve under `/Induskorve/` and custom domains. Astro builds the engineering notes into `dist/docs/` after Vite builds the game. The Pages workflow sets `DOCS_BASE` to `/Induskorve/docs/` using the repository name. For root hosting, use the default `/docs/`. Check an article by loading its URL directly and using search. `.nojekyll` is copied from `public/`; generated `dist/` is excluded from Git.

`VITE_*` variables are public. Never put tokens or server credentials in them. Pages hosts static files; SpacetimeDB needs a separate endpoint with HTTPS/WSS and reducer-side authorization.

Saves are scoped to browser origin, not repository. Repositories under the same Pages owner share an origin, so the new save key is namespaced. Changing hosts does not transfer local storage automatically.

Rollback through a source revert and redeployment. Save-schema changes require compatible migrations; never clear browser storage to force a rollback.
