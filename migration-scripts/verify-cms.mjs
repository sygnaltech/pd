/**
 * Diff every Sanity-rendered CMS detail page against the live Webflow page.
 *
 *   node migration-scripts/verify-cms.mjs                    # all 126
 *   node migration-scripts/verify-cms.mjs service            # one type
 *   node migration-scripts/verify-cms.mjs service botox      # one page, full diff
 *   node migration-scripts/verify-cms.mjs --refresh          # re-fetch the live pages
 *
 * Run after `npm run build`.
 *
 * WHY THIS IS NOT `npm run verify --cms`
 *
 * `verify-port.mjs` compares visible text and a tag count, which is right for a
 * page ported verbatim and too weak for one REBUILT from a template: a block
 * shown for an item that should hide it, a hero bound to the sample item's
 * picture, and a booking id in a script that still names the sample all leave
 * the count unchanged. This compares the canonical element list instead — every
 * tag, class and attribute, and every text node — so a CMS page passes only if
 * it is the page Webflow serves. See lib/canon.mjs for what is normalised.
 *
 * IT STOPS BEING MEANINGFUL THE MOMENT CONTENT IS EDITED IN SANITY. Until
 * cut-over the dataset is a copy of Webflow and a difference is a template bug.
 * Afterwards a difference is somebody doing their job. This is a migration
 * gate, not a permanent test.
 *
 * The live pages are cached under migration/.cache/live/ (gitignored) so a
 * template can be iterated on without re-fetching 126 pages each time.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { REDIRECTS } from './redirects.config.mjs';
import { canonPage, diffLines, fileKey } from './lib/canon.mjs';
import { ROOT } from './lib/env.mjs';
import { distDir } from './lib/paths.mjs';
import { WEBFLOW_DOMAINS, WEBFLOW_SOURCE } from './lib/project.mjs';
import { userAgent } from './lib/ua.mjs';
import { query, raw } from './sanity/verify-lib.mjs';
import { MODEL } from '../schema/model.mjs';

const DIST = await distDir();
const CACHE = join(ROOT, 'migration/.cache/live');

const args = process.argv.slice(2);
const refresh = args.includes('--refresh');
const [onlyType, onlySlug] = args.filter((a) => !a.startsWith('--'));

const redirected = new Set(REDIRECTS.map((r) => r.from));
const redirectTargets = new Map(REDIRECTS.map((r) => [r.from, r.to]));

async function live(type, slug, path) {
  const file = join(CACHE, type, `${slug}.html`);
  if (!refresh && existsSync(file)) return readFile(file, 'utf8');
  const res = await fetch(WEBFLOW_SOURCE + path, {
    headers: { 'user-agent': userAgent('verify-cms') },
    redirect: 'manual',
  });
  if (res.status !== 200) throw new Error(`live ${path} answered ${res.status}`);
  const html = await res.text();
  await mkdir(join(CACHE, type), { recursive: true });
  await writeFile(file, html, 'utf8');
  return html;
}

/**
 * Webflow file -> the Sanity asset the import made of it.
 *
 * Built by pairing every image field in the raw dump with the same field in
 * the dataset, so it is the import's own record of which picture became which
 * asset. That is what lets a Sanity image URL on our page be recognised as the
 * Webflow URL on the live one — including where Sanity merged two identically
 * pictured uploads into one asset under the first file's name.
 */
const assetNames = new Map();
const hashOf = (ref) => /^image-([0-9a-f]+)-/.exec(ref ?? '')?.[1];
const pair = (url, ref) => {
  if (url && hashOf(ref)) assetNames.set(fileKey(url), hashOf(ref));
};
for (const [type, def] of Object.entries(MODEL)) {
  const docs = new Map((await query(`*[_type == "${type}"]`)).map((d) => [d._id, d]));
  for (const item of await raw(type)) {
    const doc = docs.get(`${type}-${item.id}`);
    if (!doc) continue;
    for (const [key, field, kind] of def.fields) {
      const want = item.fieldData[key];
      const got = doc[field];
      if (!want || !got) continue;
      if (kind === 'image') pair(want.url, got.asset?._ref);
      if (kind === 'images') want.forEach((w, i) => pair(w.url, got[i]?.asset?._ref));
      if (kind === 'rich') {
        const srcs = [...want.matchAll(/<figure\b[\s\S]*?<img[^>]*\bsrc="([^"]+)"/g)].map((m) => m[1]);
        const figures = got.filter((b) => b._type === 'figure');
        srcs.forEach((src, i) => pair(src, figures[i]?.image?.asset?._ref));
      }
    }
  }
}

/**
 * Lists whose live order is not stable, compared as sets. Each is a list
 * Webflow sorts on a key every item shares, so the order differs between two
 * renders of the SAME template.
 */
const UNORDERED = [
  // The two featured photos: both were last published in the same instant.
  '.feature-images .w-dyn-items',
  // The partner logos: two of the four share a publish time, and the live
  // order differs between the concern and service templates.
  '.section_cta .w-dyn-items',
];

let pages = 0;
let failed = 0;
const summary = [];

for (const [type, def] of Object.entries(MODEL)) {
  if (!def.path || (onlyType && onlyType !== type)) continue;
  const slugs = (await query(`*[_type == "${type}"].slug.current`)).sort();

  let typeFailed = 0;
  let typePages = 0;
  for (const slug of slugs) {
    const path = `${def.path}/${slug}`;
    if (redirected.has(path) || (onlySlug && onlySlug !== slug)) continue;
    pages++;
    typePages++;

    const built = join(DIST, `${path}.html`);
    if (!existsSync(built)) {
      console.error(`FAIL  ${path} — not built`);
      failed++;
      typeFailed++;
      continue;
    }

    const opts = {
      assetNames,
      unordered: UNORDERED,
      redirects: redirectTargets,
      origins: WEBFLOW_DOMAINS.flatMap((d) => [`https://${d}`, `http://${d}`]),
    };
    const want = canonPage(await live(type, slug, path), opts);
    const got = canonPage(await readFile(built, 'utf8'), opts);

    const hunks = diffLines(want.body, got.body, { maxHunks: onlySlug ? 40 : 3 });
    const missingHead = want.head.filter((l) => !got.head.includes(l));
    const extraHead = got.head.filter((l) => !want.head.includes(l));

    if (!hunks.length && !missingHead.length && !extraHead.length) {
      if (onlySlug) console.log(`ok    ${path}  ${want.body.length} lines`);
      continue;
    }
    failed++;
    typeFailed++;
    console.error(`FAIL  ${path}  body ${want.body.length} vs ${got.body.length} lines`);
    for (const h of hunks) {
      console.error(`      @${h.at}  after: ${(h.before.at(-1) ?? '').trim().slice(0, 100)}`);
      for (const l of h.want.slice(0, onlySlug ? 12 : 4)) console.error(`        live  ${l.trim().slice(0, 170)}`);
      for (const l of h.got.slice(0, onlySlug ? 12 : 4)) console.error(`        ours  ${l.trim().slice(0, 170)}`);
    }
    for (const l of missingHead.slice(0, onlySlug ? 20 : 3)) console.error(`      head live  ${l.slice(0, 190)}`);
    for (const l of extraHead.slice(0, onlySlug ? 20 : 3)) console.error(`      head ours  ${l.slice(0, 190)}`);
  }
  summary.push(`${type} ${typePages - typeFailed}/${typePages}`);
}

console.log(`\n${pages - failed}/${pages} CMS pages identical to live  (${summary.join(', ')})\n`);
if (failed) process.exit(1);
