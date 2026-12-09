import { defineCliConfig } from 'sanity/cli';

/**
 * The Sanity CLI's configuration — `sanity dev`, `sanity build`,
 * `sanity deploy`, and `sanity dataset import/export`.
 *
 * THIS FILE USES `require`, AND THAT IS NOT AN OVERSIGHT.
 *
 * The CLI transpiles this module to CommonJS and `require`s its imports. An
 * ESM-only import therefore fails with "require is not defined" and then —
 * far more confusingly — "sanity.cli.ts does not contain a project
 * identifier", which sends you looking for a missing field rather than a
 * module-format mismatch. `config/read-project.cjs` exists purely to give this
 * context a `require`-able door onto project.jsonc.
 *
 * Note this does NOT import `./project-config` even though that reads the same
 * file: that module uses a Vite `?raw` import, which has no meaning outside a
 * Vite build. Three runtimes, three ways of reading, one parser — see
 * references/scaffold.md in the migration skill.
 */
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { readProject } = require('../config/read-project.cjs');

const project = readProject();

/**
 * `||`, NOT `??`. An unset key in an `.env.example`-derived `.env` loads as an
 * EMPTY STRING, and `??` substitutes only for null/undefined — so `??` would
 * let `SANITY_STUDIO_DATASET=` through as `''` and every CLI command would
 * operate on a dataset called nothing.
 */
const dataset: string = process.env.SANITY_STUDIO_DATASET || project.sanity.dataset;
const projectId: string = process.env.SANITY_STUDIO_PROJECT_ID || project.sanity.projectId;

export default defineCliConfig({
  api: { projectId, dataset },

  /**
   * The hostname the Studio deploys to: https://<studioHost>.sanity.studio
   *
   * AVAILABILITY CANNOT BE CONFIRMED WITHOUT DEPLOYING. `sanity deploy
   * --dry-run` says only that "name availability is checked on deploy", and a
   * hostname already taken by a studio under a different organisation answers
   * with a 302 rather than anything that reads as a conflict. So check it early
   * and cheaply with
   *
   *     curl -sI https://<studioHost>.sanity.studio
   *
   * treating ANY 2xx or 3xx as "already in use by someone else".
   *
   * Checked 2026-11-16: `pd` returns 404 — free. (`ponsonbydoctors`, the
   * commented alternative in project.jsonc, also returns 404.)
   */
  studioHost: project.sanity.studioHost,

  /**
   * Keep the deployed Studio on the version this repo pins, rather than
   * silently moving to the newest release. An auto-updating Studio changes
   * under a schema it was not built against, and the symptom arrives as a
   * runtime error in someone else's browser.
   *
   * Nested under `deployment` as required from @sanity/cli 8.x — a top-level
   * `autoUpdates` still builds but warns, and a setting that is merely warned
   * about is one that stops being honoured at some later version.
   *
   * `appId` names the deployed Studio application, so `sanity deploy` goes to
   * it without prompting. It is the id the CLI printed on the first deploy
   * that asked, and is an identifier, not a credential.
   */
  deployment: { autoUpdates: false, appId: 'e68jr31y0bhxn1pdv97gegvb' },
});
