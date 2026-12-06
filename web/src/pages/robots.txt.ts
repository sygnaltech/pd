/**
 * /robots.txt — the same single line the live site serves.
 *
 * Webflow's robots.txt for this site is only a pointer to the sitemap, with no
 * rules, and that is reproduced rather than "improved": a Disallow added here
 * would be a change to how the site is crawled that nobody asked for.
 *
 * It names the PRODUCTION origin whatever host serves it. A staging hostname
 * therefore advertises the production sitemap, which is harmless, but a
 * staging host is not told to stay out of the index by this file — that is
 * for the staging deployment to arrange.
 */
import type { APIRoute } from 'astro';

import { SITE_ORIGIN } from '../lib/project';

export const prerender = true;

export const GET: APIRoute = () =>
  new Response(`Sitemap: ${SITE_ORIGIN}/sitemap.xml\n`, {
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  });
