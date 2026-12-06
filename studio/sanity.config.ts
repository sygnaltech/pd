import { defineConfig } from 'sanity';
import { structureTool } from 'sanity/structure';
import { visionTool } from '@sanity/vision';

import { types } from '../schema/index.mjs';
import { projectId, dataset, apiVersion } from './project-config';

/**
 * The Studio.
 *
 * `projectId` and `dataset` come from the repo-root project.jsonc via
 * project-config.ts — never hardcoded here, so the Studio and the site cannot
 * drift onto different datasets. See project-config.ts for how the browser
 * bundle reads a JSONC file without a filesystem reader in it.
 *
 * The schema is EMPTY until §4 (see schema/index.mjs for why that is
 * deliberate rather than unfinished), so this Studio currently starts with no
 * document types. It starts, which is the §2 bar; it is not yet useful.
 *
 * STRUCTURE IS LEFT AT THE DEFAULT ON PURPOSE. A custom desk with nested
 * callbacks is not exercised by `sanity build` — the skill's last checklist row
 * is "Studio desk clicked through by a human" precisely because nothing
 * automated covers a resolver that throws on a nested pane. Adding one before
 * there are any document types to arrange would be building the thing that most
 * needs manual testing, against a schema that does not exist.
 */
export default defineConfig({
  name: 'default',
  title: 'Ponsonby Doctors',

  projectId,
  dataset,

  plugins: [
    structureTool(),
    // Vision runs GROQ against the live dataset from inside the Studio. It is
    // the fastest way to check what `sanity:import` actually wrote, and the
    // query it answers is the same one the site's GROQ-backed /search will run.
    visionTool({ defaultApiVersion: `v${apiVersion}` }),
  ],

  schema: {
    types: types as never[],
  },
});
