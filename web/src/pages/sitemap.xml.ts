/**
 * /sitemap.xml — generated from the same sources the routes are.
 *
 * Static pages come from the extraction manifest; CMS pages from the dataset.
 * The clinic pages are CMS pages: one per Clinic that has services.
 * Adding a document therefore adds its URL, and a slug that changes cannot
 * leave a stale entry behind, because nothing here is a list anyone maintains.
 *
 * THREE THINGS ARE DELIBERATELY NOT LISTED:
 *
 *   redirect sources   A 301'd URL in the sitemap makes the canonical
 *                      ambiguous and tells Google to crawl a redirect.
 *   UNLISTED pages     The ones Webflow's own sitemap leaves out — success
 *                      pages, internal reports, /404. Note
 *                      /404 answers HTTP 200 on Webflow, so it is excluded by
 *                      name here; no status check would have caught it.
 *   zh and ko          Phase 1 builds English only.
 *
 * `lastmod` IS EMITTED ONLY WHERE IT IS TRUE. A CMS document has a real
 * `_updatedAt`. A ported static page does not — stamping it with the build
 * time would tell Google every page changed on every deploy, which trains the
 * crawler to ignore the field.
 *
 * `npm run sitemap` compares the result with the live sitemap and with the
 * built output.
 */
import type { APIRoute } from 'astro';

import { clinicsWithPages } from '../cms/clinic-page';
import { store } from '../lib/cms';
import { SITE_ORIGIN } from '../lib/project';
import { pages } from '../data/pages.json';
import { MODEL } from '../../../schema/model.mjs';
import { UNLISTED } from '../../../migration-scripts/pages.config.mjs';
import { REDIRECTS } from '../../../migration-scripts/redirects.config.mjs';

export const prerender = true;

const escapeXml = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const GET: APIRoute = async () => {
  const redirected = new Set(REDIRECTS.map((r: { from: string }) => r.from));
  const entries: { path: string; lastmod?: string }[] = [];

  for (const [key, page] of Object.entries(pages as Record<string, { path: string; template: boolean }>)) {
    // The clinic pages are built from Sanity, below.
    if (key.startsWith('clinics__')) continue;
    if (page.template || UNLISTED.has(key) || redirected.has(page.path)) continue;
    entries.push({ path: page.path });
  }

  const cms = await store();
  for (const clinic of clinicsWithPages(cms)) {
    if (redirected.has(clinic.pagePath)) continue;
    entries.push({ path: clinic.pagePath, lastmod: clinic._updatedAt });
  }
  for (const [type, def] of Object.entries(MODEL as Record<string, { path: string | null }>)) {
    if (!def.path) continue;
    for (const doc of cms.of(type)) {
      const path = `${def.path}/${doc.slug.current}`;
      if (redirected.has(path)) continue;
      entries.push({ path, lastmod: doc._updatedAt });
    }
  }

  entries.sort((a, b) => a.path.localeCompare(b.path));

  const urls = entries
    .map(({ path, lastmod }) => {
      const loc = `${SITE_ORIGIN}${path === '/' ? '' : path}`;
      return (
        `  <url>\n    <loc>${escapeXml(loc)}</loc>\n` +
        (lastmod ? `    <lastmod>${lastmod}</lastmod>\n` : '') +
        `  </url>`
      );
    })
    .join('\n');

  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;

  return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8' } });
};
