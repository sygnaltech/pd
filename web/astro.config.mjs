/**
 * SHIPPED AS-IS, except for `site`. Copy to `web/astro.config.mjs`.
 *
 * THIS FILE IS THE ONLY PLACE project.jsonc IS READ FOR THE SITE.
 *
 * It runs in plain Node and is never bundled, so a filesystem read is safe here
 * and nowhere else under `web/`. The parsed config is injected into the bundle
 * as a literal via Vite `define`, which means no page ever imports a reader and
 * the prerender cannot fail on `import.meta.url` being undefined. See
 * `config/read-project.mjs` for what that failure looks like.
 *
 * Read `src/lib/project.ts` next — it is the typed door onto what is defined
 * here, and it carries the two traps this pattern has.
 */
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';

import readProject from '../config/read-project.mjs';

const project = readProject();

export default defineConfig({
  // The canonical origin. Webflow's own URLs are byte-identical across the
  // cut-over, so this is `webflow.source` and stays correct afterwards.
  site: project.webflow.source,

  output: 'static',
  adapter: cloudflare(),

  build: {
    // Extensionless URLs, matching Webflow. `format: 'directory'` would turn
    // /about into /about/ and every ported link into a redirect.
    format: 'file',
  },

  vite: {
    // `.env` STAYS AT THE REPOSITORY ROOT, and this is what makes that work.
    //
    // It is load-bearing and silent when wrong: without it Vite looks in `web/`,
    // finds nothing, every variable is undefined, and — because the dataset
    // falls back to its default — THE BUILD SUCCEEDS while every query reads the
    // wrong dataset. Keep this aligned with the deploy guard's `--env-dir`.
    envDir: '..',

    define: {
      // DEFINE REPLACES THE BARE IDENTIFIER, AND ONLY THE BARE IDENTIFIER.
      // `globalThis.__PROJECT_CONFIG__` is a member expression, is never
      // matched, and evaluates to `undefined` at render time WITH NO BUILD ERROR
      // — the worst available failure mode. Always reference it bare; see
      // src/lib/project.ts.
      __PROJECT_CONFIG__: JSON.stringify(project),
    },
  },
});
