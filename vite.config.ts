import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import sirv from 'sirv';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'engineering-notes',
      configureServer(server) {
        // Serve the same static pages and search index used on Pages.
        server.middlewares.use('/docs', sirv('dist/docs', { dev: true }));
      },
    },
    tailwindcss(),
    {
      name: 'exclude-development-files',
      apply: 'build',
      generateBundle(_options, bundle) {
        for (const output of Object.values(bundle)) {
          if (output.type !== 'chunk') continue;
          if (
            Object.keys(output.modules).some((id) =>
              /\/tests\/live\//.test(id.replaceAll('\\', '/')),
            )
          )
            this.error('Live test harness imported into the product.');
          const leaked = Object.keys(output.modules).find((id) =>
            /\/(archive|art\/kenney|node_modules\/three)\//.test(
              id.replaceAll('\\', '/'),
            ),
          );
          if (leaked)
            this.error(
              `Offline asset sources imported into the product: ${leaked}`,
            );
        }
      },
    },
  ],
  // Relative assets work at /Induskorve/ and custom domains, with no router fallback.
  base: './',
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: {
    target: 'es2022',
    rolldownOptions: {
      // Extra root HTML pages are development tools, never release entry points.
      input: fileURLToPath(new URL('./index.html', import.meta.url)),
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'react',
              test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
              priority: 20,
            },
            {
              name: 'validation',
              test: /node_modules[\\/]zod[\\/]/,
              priority: 15,
            },
          ],
        },
      },
    },
  },
});
