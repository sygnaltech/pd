/**
 * The Studio's view of project.jsonc.
 *
 * THE BROWSER BUNDLE MUST NEVER CONTAIN A FILESYSTEM READER, so this does not
 * import `config/read-project.mjs`. It imports the file's TEXT through Vite's
 * `?raw` and hands it to the pure parser — the same parser the CLI and the
 * build scripts use, so all three agree about what the file means and only the
 * way it is read differs.
 *
 * `?raw` returns a string at build time, which is why this works in a browser
 * context at all. The `*.jsonc?raw` module type is declared in
 * types/raw-modules.d.ts; without that declaration tsc fails on the import
 * rather than on anything that looks related.
 */
import projectJsonc from '../project.jsonc?raw';
import parseProject from '../config/parse-project.mjs';

const project = parseProject(projectJsonc, 'project.jsonc');

/**
 * `||`, NOT `??`, FOR BOTH OVERRIDES.
 *
 * `studio/.env.example` ships both keys with no value, and an unset Vite env
 * key is an EMPTY STRING rather than undefined. `??` passes `''` straight
 * through, so `SANITY_STUDIO_DATASET=` would resolve to `''` and the Studio
 * would start against a dataset called nothing — reporting a project-level
 * error that says nothing about this line.
 */
export const projectId: string =
  import.meta.env.SANITY_STUDIO_PROJECT_ID || project.sanity.projectId;

export const dataset: string =
  import.meta.env.SANITY_STUDIO_DATASET || project.sanity.dataset;

export const studioHost: string = project.sanity.studioHost;

/** Sanity versions its API by URL path segment, so this can never be empty. */
export const apiVersion: string = String(project.sanity.apiVersion || 'vX').replace(/^v/, '');

export default project;
