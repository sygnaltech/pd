/**
 * SHIPPED AS-IS. Copy to `config/read-project.mjs` and do not edit per site.
 *
 * Read project.jsonc from disk, for NODE CONTEXTS ONLY — build scripts, the
 * deploy guard, `astro.config.mjs`.
 *
 * > [!CAUTION]
 * > **NEVER import this from site code — not a page, not a component, not
 * > anything under `web/src/` that a route reaches.** Astro bundles imported
 * > modules into hashed prerender chunks, `import.meta.url` becomes `undefined`
 * > inside one, and the prerender dies with
 * >
 * >     TypeError: The "path" argument must be of type string or an instance of
 * >     URL. Received undefined
 * >         at fileURLToPath (node-internal:internal_url)
 * >         at web/dist/server/.prerender/chunks/index_DoNnIZDQ.mjs:776
 * >
 * > whose stack frame points into the generated chunk rather than at the cause.
 * > Site code gets the config through Vite `define` instead — see
 * > `web/astro.config.mjs` and `web/src/lib/project.ts`. The point of that
 * > arrangement is that no filesystem code is ever bundled, so this failure is
 * > structurally impossible rather than merely fixed.
 *
 * ANCHORED TO THIS FILE, NOT TO cwd. `config/` sits beside `project.jsonc` at
 * the repository root, so the path is known relative to this module. Resolving
 * from `process.cwd()` would read `web/project.jsonc` whenever a command runs
 * with `--prefix web`, find nothing, and report a missing file that is right
 * there.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import parseProject from './parse-project.mjs';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const PROJECT_PATH = join(ROOT, 'project.jsonc');

let cached;

/** The parsed project.jsonc. Read once per process. */
export default function readProject() {
  if (!cached) cached = parseProject(readFileSync(PROJECT_PATH, 'utf8'), PROJECT_PATH);
  return cached;
}
