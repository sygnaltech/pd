/// <reference types="vite/client" />

/**
 * Declares the `?raw` import used by project-config.ts.
 *
 * Without this, `import projectJsonc from '../project.jsonc?raw'` fails type
 * checking with "Cannot find module" — which reads as a missing FILE when the
 * file is plainly there, and sends you looking at paths instead of at module
 * types. Vite resolves `?raw` to the file's text at build time; TypeScript just
 * needs telling that it is a string.
 */
declare module '*.jsonc?raw' {
  const content: string;
  export default content;
}

/**
 * `config/parse-project.mjs` is plain JavaScript with no accompanying types.
 * Declaring its shape here keeps the Studio's `tsc --noEmit` honest without
 * putting a `.d.ts` beside a file the skill ships as-is.
 */
declare module '*/parse-project.mjs' {
  export interface ProjectConfig {
    webflow: { source: string; siteId?: string };
    sanity: {
      projectId: string;
      dataset: string;
      studioHost: string;
      apiVersion?: string;
    };
    cloudflare?: {
      accountId?: string;
      zone?: string;
      routes?: string[];
      worker?: { name?: string };
    };
  }
  export default function parseProject(source: string, label?: string): ProjectConfig;
}

interface ImportMetaEnv {
  /** Overrides `sanity.projectId`. Normally blank — read with `||`. */
  readonly SANITY_STUDIO_PROJECT_ID?: string;
  /** Overrides `sanity.dataset`. Normally blank — read with `||`. */
  readonly SANITY_STUDIO_DATASET?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
