/**
 * PER-SITE. Cut the converter's test fixtures out of the raw dump.
 *
 *   node migration-scripts/sanity/make-fixtures.mjs
 *
 * migration/raw/*.json  ->  migration/fixtures/<case>.html
 *
 * WHY A SCRIPT RATHER THAN HAND-PICKED FILES
 *
 * A fixture has to be a VERBATIM excerpt of a real Webflow field, chosen
 * because it contains something the naive conversion breaks. Picking them by
 * hand means copying the client's published wording through an editor, which is
 * both a transcription risk and the wrong place for that content to be typed.
 * So each fixture is selected by a STRUCTURAL test — "the shortest live field
 * containing a list nested in a list item" — and written byte for byte from the
 * dump. Nothing here names an item, a slug or a phrase.
 *
 * Choosing the SHORTEST match keeps the suite fast and each failure readable,
 * and makes the choice deterministic: the same dump always yields the same
 * fixtures, so a re-run produces no diff.
 *
 * Each case below is a construct this site's rich text actually contains,
 * measured across all 299 populated rich-text fields. Add a case when the
 * converter gains a rule; a case that matches nothing fails loudly, because a
 * rule with no fixture is a rule nobody is testing.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { ROOT } from '../lib/env.mjs';
import { EXCLUDED, RICH_TEXT_FIELDS } from '../webflow/collections.mjs';

const RAW = join(ROOT, 'migration/raw');
const OUT = join(ROOT, 'migration/fixtures');

/** case name -> a test on the field's HTML. */
const CASES = {
  'nested-list': (h) => /<li[^>]*>(?:(?!<\/li>)[\s\S])*?<(ul|ol)\b/i.test(h),
  'ordered-list': (h) => /<ol\b/i.test(h),
  blockquote: (h) => /<blockquote/i.test(h),
  'line-breaks': (h) => /<br\b/i.test(h),
  'non-breaking-space': (h) => /&nbsp;| /.test(h),
  'spacer-paragraph': (h) => /<p[^>]*>[​-‍﻿]<\/p>/.test(h),
  'heading-one': (h) => /<h1\b/i.test(h),
  'inline-code': (h) => /<code\b/i.test(h),
  superscript: (h) => /<sup\b/i.test(h),
  'figure-with-caption': (h) => /<figcaption/i.test(h),
  'figure-floated': (h) => /data-rt-align="float/i.test(h),
  'markdown-embed': (h) => /data-rt-embed-type[^>]*>\s*<markdown/i.test(h),
  'table-embed': (h) => /data-rt-embed-type[^>]*>\s*<table/i.test(h),
  'layout-embed': (h) => /data-rt-embed-type[^>]*>\s*<div/i.test(h),
  'mailto-link': (h) => /href="mailto:/i.test(h),
  'internal-absolute-link': (h) => /href="https?:\/\/(www\.)?ponsonbydoctors\.co\.nz/i.test(h),
  'fragment-link': (h) => /href="#/i.test(h),
  'new-tab-link': (h) => /target="_blank"/i.test(h),
  'bare-text': (h) => !/<[a-z]/i.test(h) && h.trim().length > 0,
};

const fields = [];
for (const entry of RICH_TEXT_FIELDS) {
  const [collection, key] = entry.split('.');
  const { items } = JSON.parse(await readFile(join(RAW, `${collection}.json`), 'utf8'));
  for (const item of items) {
    if (EXCLUDED.itemRule(item)) continue;
    const html = item.fieldData[key];
    if (typeof html === 'string' && html.trim()) fields.push(html);
  }
}

// Shortest first, with the text itself as the tie-break, so selection does not
// depend on the order Webflow happened to return items in.
fields.sort((a, b) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0));

await mkdir(OUT, { recursive: true });

let missing = 0;
for (const [name, test] of Object.entries(CASES)) {
  const hit = fields.find(test);
  if (!hit) {
    console.error(`FAIL  ${name}: no live rich-text field contains this construct`);
    missing++;
    continue;
  }
  await writeFile(join(OUT, `${name}.html`), hit, 'utf8');
  console.log(`ok    ${name.padEnd(24)} ${String(hit.length).padStart(6)} chars`);
}

if (missing) {
  console.error(`\n${missing} case(s) matched nothing — remove the case or fix its test.\n`);
  process.exit(1);
}
console.log(`\nok    ${Object.keys(CASES).length} fixtures from ${fields.length} fields -> migration/fixtures/\n`);
