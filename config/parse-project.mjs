/**
 * SHIPPED AS-IS. Copy to `config/parse-project.mjs` and do not edit per site.
 *
 * Parse project.jsonc text. PURE — no filesystem, no `import.meta`, no
 * `__dirname` — so the same function is usable from Node, from the Sanity CLI's
 * CommonJS context, and from browser Studio code via a Vite `?raw` import.
 *
 * That purity is the whole design. The three runtimes disagree about how to READ
 * a file and agree about how to parse a string, so the reading is what varies
 * (read-project.mjs, read-project.cjs, a `?raw` import) and this never does.
 *
 * A `.jsonc` extension does not make anything parse comments. `JSON.parse`
 * throws on the first `//`, and regex comment-stripping breaks on a `//` inside
 * a string value — a URL, for instance, which this file is full of. So: a real
 * parser, with its errors checked.
 */
import { parse, printParseErrorCode } from 'jsonc-parser';

/** Fields without which nothing downstream can work. Fail by NAME, not shape. */
const REQUIRED = [
  'webflow.source',
  'sanity.projectId',
  'sanity.dataset',
  'sanity.studioHost',
];

const at = (obj, path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);

/** Template placeholders, which must never reach a build. */
const PLACEHOLDER = /^(?:<.*>|PROJECTID|SITENAME|https:\/\/www\.host\.extension)$/;

export default function parseProject(source, label = 'project.jsonc') {
  const errors = [];
  const config = parse(source, errors, { allowTrailingComma: true });

  if (errors.length) {
    const first = errors[0];
    throw new Error(
      `${label} is not valid JSONC: ${printParseErrorCode(first.error)} at offset ${first.offset}`,
    );
  }

  const missing = REQUIRED.filter((p) => {
    const v = at(config, p);
    return v === undefined || v === null || v === '';
  });
  if (missing.length) {
    throw new Error(`${label} is missing: ${missing.join(', ')}`);
  }

  // REFUSE THE UNFILLED TEMPLATE, BY NAME. An unfilled field that parses is the
  // dangerous case: the build succeeds and points at the wrong project.
  const unfilled = REQUIRED.filter((p) => PLACEHOLDER.test(String(at(config, p))));
  if (unfilled.length) {
    throw new Error(
      `${label} still holds template placeholders: ${unfilled.join(', ')}\n` +
        `Fill them in before running anything.`,
    );
  }

  return config;
}
