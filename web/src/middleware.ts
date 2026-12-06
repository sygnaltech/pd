import { defineMiddleware } from 'astro:middleware';

import { REDIRECTS, STATUS } from '../../migration-scripts/redirects.config.mjs';

/**
 * Worker-side redirect fallback.
 *
 * ── WHY THIS EXISTS WHEN `_redirects` ALREADY DOES ────────────────────────
 *
 * `migration-scripts/gen-redirects.mjs` writes `public/_redirects`, which
 * Cloudflare's ASSET layer handles before the Worker is ever invoked. That is
 * the fast path and it covers the ordinary case.
 *
 * But Cloudflare documents `_redirects` as NOT applying to Worker-served
 * requests, and this site has a Worker — `/search` renders on demand — so the
 * boundary between "handled by assets" and "reaches the Worker" is not
 * somewhere to place a bet. Both halves are derived from the same
 * `REDIRECTS` array, so they cannot disagree; a redirect that lives in one and
 * not the other is a redirect that works until it doesn't.
 *
 * Eleven of these are load-bearing for in-site navigation, not just for
 * inbound links: four `/clinic/*` sources and `/easy-claim` are linked from the
 * ported markup itself, and `/easy-claim` is in the SHARED FOOTER, so it is on
 * every page.
 */
const redirectMap = new Map<string, string>(REDIRECTS.map((r) => [r.from, r.to]));

/** Trailing slashes are stripped before lookup; `/` itself is left alone. */
const normalise = (pathname: string): string =>
  pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;

export const onRequest = defineMiddleware(async (context, next) => {
  const to = redirectMap.get(normalise(context.url.pathname));
  if (to) return context.redirect(to, STATUS);

  const response = await next();

  /**
   * ── THE GUARD THAT SAVES THE 404 PAGE ─────────────────────────────────
   *
   * `404.astro` prerenders WITH STATUS 404. Without the body check below, this
   * branch fires during that prerender, decides the response is a not-found,
   * and substitutes its own fallback — so `dist/client/404.html` gets written
   * as that fallback string instead of the ported page. The build succeeds, the
   * file exists, and the deployed 404 page is a fragment of this file.
   *
   * So: only substitute when the response does NOT already carry an HTML body
   * of its own. A 404 that arrives here with real HTML is the ported 404 page
   * doing its job and must be passed straight through.
   */
  if (response.status === 404) {
    const type = response.headers.get('content-type') ?? '';
    const hasHtmlBody = type.includes('text/html') && response.body !== null;
    if (hasHtmlBody) return response;
  }

  return response;
});
