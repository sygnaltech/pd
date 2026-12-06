import { createClient, type SanityClient } from '@sanity/client';

import { SANITY_PROJECT_ID, SANITY_DATASET, SANITY_API_VERSION } from './project';

/**
 * The site's Sanity read client.
 *
 * Configuration comes from `./project` — which is project.jsonc arriving
 * through Vite `define` — and NOT from a filesystem reader. Importing
 * `config/read-project.mjs` from anything under `web/src/` kills the prerender
 * with `fileURLToPath` receiving undefined; see the caution at the top of that
 * file.
 *
 * ── TWO CLIENTS, BECAUSE THIS SITE HAS TWO KINDS OF ROUTE ──────────────────
 *
 * Almost every route on this site prerenders, so its queries run once at build
 * time and the answer is baked into HTML. `/search` does NOT: it is the single
 * on-demand route, because search is a GROQ query against the live dataset
 * rather than a static index.
 *
 * Those two cases want opposite caching, which is the whole reason this module
 * exists rather than one exported client:
 *
 *   `client`      CDN-backed, for build-time queries. The CDN is cheaper and
 *                 faster, and staleness is irrelevant because a build is a
 *                 point in time anyway.
 *
 *   `liveClient`  bypasses the CDN, for request-time queries. /search must
 *                 reflect what an editor published a minute ago; served from
 *                 the CDN it would answer from a cache the editor cannot see
 *                 and has no way to clear, which presents as "the Studio is
 *                 broken".
 *
 * NO TOKEN IN EITHER. Both read published documents from a public dataset, so
 * the bundle carries no credential. A token here would ship to the browser via
 * the Worker and, worse, would make drafts readable — so the only Sanity token
 * in this repo stays in the root `.env`, used by `sanity:import` alone.
 */
const base = {
  projectId: SANITY_PROJECT_ID,
  dataset: SANITY_DATASET,
  apiVersion: SANITY_API_VERSION,
  perspective: 'published' as const,
};

/** Build-time queries. CDN-backed. */
export const client: SanityClient = createClient({ ...base, useCdn: true });

/** Request-time queries (/search). Bypasses the CDN so editors see their work. */
export const liveClient: SanityClient = createClient({ ...base, useCdn: false });

/**
 * Sanity image URL for an asset reference.
 *
 * Deliberately NOT `@sanity/image-url`: that package's builder is a chainable
 * API whose output is easy to get subtly wrong, and this site needs exactly one
 * thing from it — a URL, optionally width-constrained.
 *
 * ALWAYS STRIP `srcset` AND `sizes` WHEN REBINDING A WEBFLOW `<img>` TO ONE OF
 * THESE. Webflow emits a responsive set of its own CDN derivatives; those URLs
 * do not exist for a Sanity asset, and a stale `srcset` BEATS the `src` beside
 * it — so the image silently keeps loading from Webflow, or 404s, while the
 * `src` looks correct in the markup.
 */
export function imageUrl(
  ref: string | undefined | null,
  opts: { width?: number; quality?: number } = {},
): string | undefined {
  if (!ref) return undefined;

  // image-<id>-<width>x<height>-<ext>
  const m = /^image-([0-9a-f]+)-(\d+x\d+)-(\w+)$/.exec(ref);
  if (!m) return undefined;
  const [, id, dimensions, ext] = m;

  const params = new URLSearchParams();
  if (opts.width) params.set('w', String(opts.width));
  params.set('q', String(opts.quality ?? 80));
  params.set('auto', 'format');

  return (
    `https://cdn.sanity.io/images/${SANITY_PROJECT_ID}/${SANITY_DATASET}` +
    `/${id}-${dimensions}.${ext}?${params}`
  );
}
