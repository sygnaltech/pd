/**
 * Compare the built sitemap against the live Webflow one, and against ./dist.
 *
 *   node migration-scripts/check-sitemap.mjs
 *
 * Run after `npm run build`. Three checks, in order of what they would catch:
 *
 * 1. EVERY LIVE URL IS STILL LISTED. A URL that silently leaves the sitemap
 *    stops being recrawled, and nothing on the site looks broken — this is the
 *    failure that would be found months later in Search Console.
 *
 * 2. EVERY LISTED URL IS ACTUALLY BUILT. A sitemap entry with no file behind it
 *    is a 404 handed to Google on a plate. This is the check that catches a
 *    renamed slug where the sitemap and the route disagree.
 *
 * 3. NOTHING EXTRA, except what we chose. Deliberate differences are declared
 *    in redirects.config.mjs rather than tolerated, so a NEW difference fails
 *    even though an expected one does not.
 *
 * LAYOUT: paths come from lib/paths.mjs, which probes for the built output
 * rather than naming it.
 */
import { readFile, access } from 'node:fs/promises';
import { join } from 'node:path';

import { REDIRECTS } from './redirects.config.mjs';
import { DEFERRED_LOCALES, ON_DEMAND } from './pages.config.mjs';
import { WEBFLOW_SOURCE } from './lib/project.mjs';
import { userAgent } from './lib/ua.mjs';
import { distDir } from './lib/paths.mjs';

const DIST = await distDir();
const ORIGIN = WEBFLOW_SOURCE;

if (!DIST) {
  console.error('\nNo built output under web/dist — run `npm run build` first.\n');
  process.exit(1);
}

const exists = (p) => access(p).then(() => true, () => false);

/** Pull the paths out of a sitemap XML string. */
const paths = (xml) =>
  [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map((m) => m[1].trim().replace(ORIGIN, '').replace(/\/$/, ''))
    .map((p) => p || '/');

let failures = 0;
const check = (name, ok, detail = '') => {
  if (ok) console.log(`ok    ${name}`);
  else {
    console.error(`FAIL  ${name}`);
    if (detail) console.error(`      ${detail}`);
    failures++;
  }
};

const builtXml = await readFile(join(DIST, 'sitemap.xml'), 'utf8').catch(() => null);
if (builtXml === null) {
  console.error('\nNo dist/sitemap.xml — run `npm run build` first.\n');
  process.exit(1);
}

const liveRes = await fetch(`${ORIGIN}/sitemap.xml`, {
  headers: { 'user-agent': userAgent('sitemap-check') },
});
if (!liveRes.ok) {
  console.error(`\nCould not fetch the live sitemap: HTTP ${liveRes.status}\n`);
  process.exit(1);
}

const built = paths(builtXml);

/**
 * Locale URLs the migration is scoped NOT to build yet (pages.config.mjs).
 * They are set aside with a count, stated out loud, rather than left to fail
 * "all live URLs still listed" on every run — a check that is always red for a
 * known reason stops being read.
 */
const deferred = new RegExp(`^/(${DEFERRED_LOCALES.join('|')})(/|$)`);
const liveAll = paths(await liveRes.text());
const live = DEFERRED_LOCALES.length ? liveAll.filter((p) => !deferred.test(p)) : liveAll;
if (liveAll.length !== live.length) {
  console.log(
    `note  ${liveAll.length - live.length} live URLs under /${DEFERRED_LOCALES.join(', /')} are deferred by scope and not compared`,
  );
}

/**
 * URLs the live sitemap has that ours deliberately does not, and why.
 *
 * Only the redirect sources: a 301'd URL must NOT be in the new sitemap, or
 * the canonical becomes ambiguous and Google is told to crawl a redirect.
 */
const intentionallyDropped = new Map(REDIRECTS.map((r) => [r.from, `301 -> ${r.to}`]));

/** URLs we add that the live sitemap does not have. */
const intentionallyAdded = new Map(REDIRECTS.map((r) => [r.to, `replaces ${r.from}`]));

// --- 1. nothing lost -------------------------------------------------------

const missing = live.filter((p) => !built.includes(p) && !intentionallyDropped.has(p));
check(
  `all ${live.length} live URLs still listed`,
  missing.length === 0,
  missing.map((p) => `missing: ${p}`).join('\n      '),
);

for (const [path, why] of intentionallyDropped) {
  if (!live.includes(path)) continue;
  check(`dropped on purpose: ${path} (${why})`, !built.includes(path), 'it is still in our sitemap');
}

// --- 2. nothing listed that is not built -----------------------------------

const unbuilt = [];
for (const path of built) {
  // Rendered by the Worker on request: correct, and has no file by design.
  if (ON_DEMAND.has(path)) continue;
  const file = path === '/' ? 'index.html' : `${path.replace(/^\//, '')}.html`;
  if (!(await exists(join(DIST, file)))) unbuilt.push(`${path} -> dist/${file}`);
}
check(
  `all ${built.length} listed URLs exist in ./dist`,
  unbuilt.length === 0,
  unbuilt.join('\n      '),
);

// --- 3. nothing unexpected added -------------------------------------------

const added = built.filter((p) => !live.includes(p) && !intentionallyAdded.has(p));
check(
  'no unexpected additions',
  added.length === 0,
  added.map((p) => `extra: ${p}`).join('\n      '),
);

for (const [path, why] of intentionallyAdded) {
  check(`added on purpose: ${path} (${why})`, built.includes(path), 'it is NOT in our sitemap');
}

// --- shape -----------------------------------------------------------------

check('/404 is not listed', !built.includes('/404'), '/404 answers 200 and must never be indexed');
check('no duplicate entries', new Set(built).size === built.length, 'a URL is listed twice');
check(
  'well-formed and namespaced',
  builtXml.startsWith('<?xml version="1.0" encoding="UTF-8"?>') &&
    builtXml.includes('xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"'),
);

// --- canonical tags --------------------------------------------------------

/**
 * EVERY PAGE MUST DECLARE ITSELF AS ITS OWN CANONICAL.
 *
 * A canonical tag is an instruction, not a hint: pointing twenty pages at three
 * siblings tells Google the other seventeen are duplicates and the correct
 * response is to drop them from the index. It is also completely invisible —
 * every page renders perfectly, and the only symptom arrives weeks later as
 * traffic.
 *
 * This happened. The CMS routes render from a template whose manifest entry
 * holds the extraction SAMPLE's metadata, so each collection published one
 * item's URL on all of its pages. BaseLayout now refuses to build a template
 * without an explicit canonical, which makes the structural mistake impossible;
 * this check covers the one it cannot, a canonical that is present and wrong.
 */
// Attribute order is not fixed: Webflow writes `href` before `rel`, and the
// head fragments are ported verbatim. Find the tag, then read its href.
const canonicalOf = (html) =>
  html.match(/<link\b(?=[^>]*\brel="canonical")[^>]*\bhref="([^"]*)"/)?.[1];

const wrongCanonical = [];
const missingCanonical = [];
for (const path of [...built, '/404']) {
  if (ON_DEMAND.has(path)) continue;
  const file = join(DIST, `${path === '/' ? '/index' : path}.html`);
  const html = await readFile(file, 'utf8').catch(() => null);
  if (html === null) continue;

  const href = canonicalOf(html);
  if (!href) {
    missingCanonical.push(path);
    continue;
  }
  const self = new URL(href).pathname.replace(/\/$/, '') || '/';
  if (self !== path) wrongCanonical.push(`${path} -> ${self}`);
}

check(
  'every page is its own canonical',
  wrongCanonical.length === 0,
  wrongCanonical.join('\n      '),
);
check(
  'every page has a canonical',
  missingCanonical.length === 0,
  missingCanonical.join(', '),
);

const robots = await readFile(join(DIST, 'robots.txt'), 'utf8').catch(() => null);
check('robots.txt is built', robots !== null);
check(
  'robots.txt points at the sitemap',
  Boolean(robots?.includes(`Sitemap: ${ORIGIN}/sitemap.xml`)),
  'a crawler has no other way to find it',
);

console.log(`\nlive ${live.length} URLs, built ${built.length}`);
if (failures) {
  console.error(`${failures} check(s) failed\n`);
  process.exit(1);
}
console.log('sitemap ok\n');
