import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://thepoor.dev',
  output: 'static',
  trailingSlash: 'always',
  integrations: [sitemap()],
});
