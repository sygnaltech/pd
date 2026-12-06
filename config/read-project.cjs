/**
 * SHIPPED AS-IS. Copy to `config/read-project.cjs` and do not edit per site.
 *
 * CommonJS reader, for the SANITY CLI ONLY.
 *
 * `sanity.cli.ts` and `sanity.config.ts` are loaded by the CLI's own bundler,
 * which resolves `require` reliably and ESM top-level await less so. This file
 * exists purely so that context has a `require`-able door.
 *
 * It deliberately uses `jsonc-parser` DIRECTLY rather than requiring
 * `parse-project.mjs`. Importing an ESM module from CJS works on current Node
 * via `require(esm)`, but it is version-sensitive in exactly the layer we do not
 * control here, and a Studio that will not start is an expensive way to find
 * that out. The validation is therefore duplicated — knowingly, and this comment
 * is the record of why. Keep the two in step.
 */
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { parse } = require('jsonc-parser');

const ROOT = join(__dirname, '..');
const PROJECT_PATH = join(ROOT, 'project.jsonc');

let cached;

function readProject() {
  if (cached) return cached;

  const errors = [];
  const config = parse(readFileSync(PROJECT_PATH, 'utf8'), errors, { allowTrailingComma: true });
  if (errors.length) {
    throw new Error(`${PROJECT_PATH} is not valid JSONC (offset ${errors[0].offset})`);
  }
  for (const path of ['sanity.projectId', 'sanity.dataset', 'sanity.studioHost']) {
    const value = path.split('.').reduce((o, k) => (o == null ? o : o[k]), config);
    if (!value) throw new Error(`${PROJECT_PATH} is missing ${path}`);
  }

  cached = config;
  return cached;
}

module.exports = { readProject, ROOT, PROJECT_PATH };
