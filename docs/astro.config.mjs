import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import { notes } from './src/notes.mjs';

export default defineConfig({
  site: 'https://hgosansn.github.io',
  base: process.env.DOCS_BASE || '/docs/',
  outDir: '../dist/docs',
  trailingSlash: 'always',
  devToolbar: { enabled: false },
  integrations: [
    starlight({
      title: 'Induskorve Engineering',
      favicon: '/city.svg',
      credits: false,
      components: {
        Header: './src/components/Header.astro',
        Hero: './src/components/Hero.astro',
        ThemeProvider: './src/components/ThemeProvider.astro',
        MobileMenuFooter: './src/components/MobileMenuFooter.astro',
      },
      customCss: ['./src/styles/site.css'],
      sidebar: [
        { label: 'Introduction', link: '/' },
        { label: 'Engineering notes', items: notes },
      ],
    }),
  ],
});
