/**
 * The site-agnostic half of the dataset verifier.
 *
 * `migration-scripts/sanity/verify.mjs` is PER-SITE: which counts, references and
 * orderings are correct depends entirely on this site's content model. What is
 * the same everywhere — querying the dataset, the pass/fail reporter, and the
 * character-level text comparison — lives here.
 *
 * The verifier reads the dataset over the public query API and compares it to
 * migration/raw/, which is the input the converter saw. Separate from the
 * converter's own self-checks on purpose: those prove the NDJSON is internally
 * consistent, this proves the import landed.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { ROOT } from '../lib/env.mjs';
import { SANITY_PROJECT_ID, SANITY_API_VERSION, SANITY_DATASET } from '../lib/project.mjs';
import { portableTextToPlain } from './html-to-portable-text.mjs';
import { decodeEntities } from '../lib/html.mjs';

const API =
  `https://${SANITY_PROJECT_ID}.api.sanity.io/v${SANITY_API_VERSION}` +
  `/data/query/${SANITY_DATASET}`;

/** Run a GROQ query against the dataset. Anonymous — the dataset is public. */
export const query = async (groq) => {
  refusePlaceholder(groq, 'a GROQ query');
  const res = await fetch(`${API}?query=${encodeURIComponent(groq)}`);
  if (!res.ok) throw new Error(`Sanity query failed: ${res.status}`);
  return (await res.json()).result;
};

/**
 * Refuse an unauthored template placeholder, by name.
 *
 * templates/verify.mjs ships with `<parentCollection>`-style placeholders, as it
 * must — it is a template. But an unedited copy used to die with
 * `ENOENT: migration/raw/<parentCollection>.json`, which reads as a broken
 * pipeline rather than as "you have not written this file yet". The fixtures
 * check already gets this right; this makes the rest match.
 */
const refusePlaceholder = (value, what) => {
  if (/<[a-zA-Z][\w-]*>/.test(String(value))) {
    console.error(
      `\nmigration-scripts/sanity/verify.mjs is still the TEMPLATE.\n` +
        `  ${what} is the placeholder ${String(value).match(/<[a-zA-Z][\w-]*>/)[0]}.\n\n` +
        `Author it for this site from §4 of the skill: replace every <placeholder>\n` +
        `with this site's collection names, document types and field names.\n`,
    );
    process.exit(1);
  }
};

/** Load one raw collection dump — the source of truth to compare against. */
export const raw = async (name) => {
  refusePlaceholder(name, 'a raw() collection name');
  return JSON.parse(await readFile(join(ROOT, `migration/raw/${name}.json`), 'utf8')).items;
};

let failures = 0;

export const check = (name, ok, detail = '') => {
  if (ok) console.log(`ok    ${name}`);
  else {
    console.error(`FAIL  ${name}`);
    if (detail) console.error(`      ${detail}`);
    failures++;
  }
};

/**
 * Normalise already-decoded TEXT to its visible characters.
 *
 * All whitespace and invisible spacers go, so the comparison is about the
 * author's characters and nothing else. Anything looser would pass while losing
 * a word; anything stricter fails on every field forever because the converter
 * legitimately normalises Webflow's spacing.
 */
export const sigText = (s) =>
  String(s ?? '')
    .replace(/[‌‍﻿]/g, '')
    .replace(/\s+/g, '')
    .trim();

/**
 * The same signature, for a string that is still HTML.
 *
 * TAGS ARE STRIPPED BEFORE ENTITIES ARE DECODED, AND THE ORDER IS THE WHOLE
 * POINT. `sig` used to be the only function here and was applied to BOTH sides
 * of `compareBody` — but only one side is HTML. On the HTML side a copy
 * containing `&lt; Option 1 : Halfday Rotorua sightseeing Tour &gt;` survives
 * tag-stripping as entities and then decodes to `<Option 1…>`; on the converted
 * side it arrives ALREADY DECODED, so the tag-stripper deletes it as markup.
 *
 * The verifier therefore reported a divergence in a field the converter had
 * handled perfectly, and the "fix" it pointed at would have been to break the
 * converter. Two functions, so the destructive step only ever runs on HTML.
 */
export const sigHtml = (s) => sigText(decodeEntities(String(s ?? '').replace(/<[^>]+>/g, '')));

/** @deprecated Use `sigHtml` for HTML and `sigText` for decoded text. */
export const sig = sigHtml;

/**
 * Compare one source HTML field against its converted Portable Text, recording
 * the first point of divergence rather than two walls of text.
 *
 * Push into a `problems` array so the caller can report them as one check.
 */
export function compareBody(problems, label, sourceHtml, blocks) {
  const want = sigHtml(sourceHtml);
  const got = sigText(portableTextToPlain(blocks));
  if (want === got) return;
  let i = 0;
  while (i < want.length && want[i] === got[i]) i++;
  problems.push(
    `${label} diverges at ${i}: …${want.slice(Math.max(0, i - 30), i + 30)} | …${got.slice(Math.max(0, i - 30), i + 30)}`,
  );
}

/** Exit with the right code. Call once, at the end of verify.mjs. */
export function done(summary = '') {
  console.log();
  if (failures) {
    console.error(`${failures} check(s) failed\n`);
    process.exit(1);
  }
  console.log(`dataset ok${summary ? ` — ${summary}` : ''}\n`);
}
