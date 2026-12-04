// @ts-check
import { defineConfig } from 'astro/config';
// https://astro.build/config
export default defineConfig({
  site: 'https://haekelei.pages.dev',
  vite: {
    server: {
      watch: {
        // Full-size originals are not served. Watching them made the dev
        // server lock the files on Windows while they were being copied.
        ignored: ['**/originals/**'],
      },
    },
  },
});
