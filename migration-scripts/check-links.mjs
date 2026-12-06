/**
 * Every internal link in the built site must land somewhere.
 *
 *   node migration-scripts/check-links.mjs           # report
 *   node migration-scripts/check-links.mjs --live    # also ask the live site about each miss
 *
 * Run after `npm run build`.
 *
 * WHY THIS EXISTS
 *
 * The redirect list was first built by status-checking the links on the ported
 * STATIC pages. CMS rich text is a second, separate source of internal links,
 * written by editors over years, and it points at URLs no static page mentions
 * — including ones that only ever worked because Webflow had a redirect rule
 * for them. Those rules do not come across with the content. After cut-over
 * such a link is a 404, and nothing else in the pipeline looks.
 *
 * A link passes if its path is a built page, a redirect source in
 * redirects.config.mjs, or a file under the built output. `--live` asks the
 * live site what each failing path does TODAY, which tells a link that was
 * always dead from one that needs a redirect carried across.
 */
import { readdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, relative } from 'node:path';

import { ON_DEMAND } from './pages.config.mjs';
import { REDIRECTS } from './redirects.config.mjs';
import { distDir } from './lib/paths.mjs';
import { WEBFLOW_SOURCE } from './lib/project.mjs';
import { userAgent } from './lib/ua.mjs';

const DIST = await distDir();
if (!DIST) {
  console.error('\nNo build output — run `npm run build` first.\n');
  process.exit(1);
}
const askLive = process.argv.includes('--live');

async function* htmlFiles(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) yield* htmlFiles(p);
    else if (entry.name.endsWith('.html')) yield p;
  }
}

const redirects = new Set(REDIRECTS.map((r) => r.from));

/** Phase 1 is EN-only: the locale switcher's zh/ko targets are a known gap. */
const DEFERRED = /^\/(zh|ko)(\/|$)/;

function resolves(path) {
  if (path === '/') return true;
  if (redirects.has(path) || ON_DEMAND.has(path)) return true;
  return existsSync(join(DIST, `${path}.html`)) || existsSync(join(DIST, path));
}

const misses = new Map(); // path -> Set(pages linking to it)
let links = 0;
let pages = 0;

for await (const file of htmlFiles(DIST)) {
  pages++;
  const html = await readFile(file, 'utf8');
  const from = `/${relative(DIST, file).replace(/\\/g, '/').replace(/\.html$/, '')}`;
  for (const m of html.matchAll(/<a\b[^>]*\bhref="([^"]*)"/g)) {
    const href = m[1].replace(/&amp;/g, '&');
    if (!href.startsWith('/') || href.startsWith('//')) continue;
    let path = href.split(/[?#]/)[0];
    if (path.length > 1) path = path.replace(/\/+$/, '');
    if (DEFERRED.test(path)) continue;
    links++;
    if (resolves(decodeURI(path))) continue;
    if (!misses.has(path)) misses.set(path, new Set());
    misses.get(path).add(from);
  }
}

console.log(`${links} internal links across ${pages} pages`);

if (misses.size === 0) {
  console.log('ok    every internal link resolves to a page or a redirect\n');
  process.exit(0);
}

for (const [path, from] of [...misses].sort()) {
  let live = '';
  if (askLive) {
    try {
      const res = await fetch(WEBFLOW_SOURCE + path, {
        headers: { 'user-agent': userAgent('check-links') },
        redirect: 'manual',
      });
      const to = res.headers.get('location');
      live = `  live: ${res.status}${to ? ` -> ${to.replace(WEBFLOW_SOURCE, '')}` : ''}`;
    } catch (err) {
      live = `  live: ${err.message}`;
    }
  }
  const sample = [...from].slice(0, 3).join(', ');
  console.error(`FAIL  ${path}${live}\n      linked from ${from.size} page(s): ${sample}`);
}
console.error(`\n${misses.size} internal link target(s) do not resolve\n`);
process.exit(1);
