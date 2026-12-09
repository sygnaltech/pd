/**
 * SHIPPED AS-IS. Copy to `web/src/lib/project.ts`.
 *
 * The site's typed view of project.jsonc. Import THIS from pages and
 * components — never a filesystem reader.
 *
 * The value arrives through Vite `define` in `astro.config.mjs`. Nothing here
 * touches the filesystem, so nothing here can break a prerender.
 */

/**
 * TRAP 1 — THIS MUST BE `declare global`, NOT A LOCAL `declare const`.
 *
 * With a local `declare const __PROJECT_CONFIG__: ProjectConfig` at module
 * scope, esbuild treats the binding as TYPE-ONLY and strips it — AND strips the
 * `export default` that references it. The build then fails with
 *
 *     [MISSING_EXPORT] "default" is not exported by "src/lib/project.ts"
 *
 * which says nothing whatsoever about the actual cause and sends you looking at
 * the import site. A `declare global { var … }` is an ambient global rather than
 * a module binding, so there is nothing for esbuild to elide.
 */
declare global {
  var __PROJECT_CONFIG__: ProjectConfig;
}

export interface ProjectConfig {
  webflow: { source: string };
  sanity: {
    projectId: string;
    dataset: string;
    studioHost: string;
    apiVersion?: string;
  };
  studio?: { origin?: string; popupsKey?: string };
  cloudflare?: {
    accountId?: string;
    zone?: string;
    routes?: string[];
    worker?: { name?: string };
  };
}

/**
 * TRAP 2 — REFERENCE IT BARE.
 *
 * `__PROJECT_CONFIG__`, never `globalThis.__PROJECT_CONFIG__`. Vite `define`
 * performs a textual replacement of the bare identifier only; a member
 * expression is not matched, so the second form compiles cleanly, raises no
 * warning, and is `undefined` in the browser and at render time.
 */
const project: ProjectConfig = __PROJECT_CONFIG__;

export default project;

export const SITE_ORIGIN = project.webflow.source;
export const SANITY_PROJECT_ID = project.sanity.projectId;
export const SANITY_STUDIO_HOST = project.sanity.studioHost;

// `||`, NOT `??`, FOR EVERY ENV DEFAULT.
//
// `.env.example` ships keys with no value, which load as an EMPTY STRING — and
// `??` substitutes only for null/undefined. `SANITY_DATASET=` therefore resolved
// to `''` and every query in the build failed with "`dataset` must be provided".
// This happens on every site that copies the wrong operator.
export const SANITY_DATASET =
  import.meta.env.SANITY_DATASET || project.sanity.dataset;

export const SANITY_API_VERSION = String(project.sanity.apiVersion || 'vX').replace(/^v/, '');
