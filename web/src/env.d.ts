/// <reference types="astro/client" />

/**
 * SHIPPED AS-IS. Copy to `web/src/env.d.ts`.
 *
 * `__PROJECT_CONFIG__` itself is declared in `src/lib/project.ts`, as a
 * `declare global { var … }` — see the trap documented there. It is NOT declared
 * here, deliberately: keeping the declaration beside the only code that reads it
 * is what stops someone re-adding a local `declare const` at the use site.
 */

interface ImportMetaEnv {
  /**
   * Overrides `sanity.dataset` from project.jsonc. Loaded from the ROOT `.env`
   * via `vite.envDir: '..'` in astro.config.mjs.
   *
   * Read it with `||`, never `??` — an unset key in `.env.example` loads as an
   * empty string, which `??` passes straight through.
   */
  readonly SANITY_DATASET?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
