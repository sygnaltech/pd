/**
 * EVERY LOCAL ASSET PATH USED FROM `.astro` SOURCE, IN ONE PLACE.
 *
 * ── WHY THIS MODULE EXISTS ─────────────────────────────────────────────────
 *
 * `npm run localise:assets` rewrites Webflow URLs in two places: the extracted
 * page fragments under `src/html/` and the ported stylesheet under
 * `public/wf/css/`. IT DOES NOT TOUCH YOUR OWN COMPONENT SOURCE.
 *
 * That gap bit the reference migration immediately and in the worst possible
 * way. The ported pages came out clean, every check passed — and 105 arrow
 * icons in the CMS card components were still being served by Webflow, because
 * those URLs had been transcribed into `.astro` files by hand while building
 * the components. Nothing failed. The site simply had a live dependency on the
 * account being cancelled.
 *
 * So: a component must never contain a literal asset URL. It imports a name
 * from here, and `npm run assets:check` has one module to point at when it
 * finds a Webflow host in the built output.
 *
 * ── THE CONVENTION ─────────────────────────────────────────────────────────
 *
 * `localise:assets` writes downloaded files to `web/public/wf/assets/` and
 * names each one after the LAST SEGMENT of its Webflow URL — that segment is
 * `<24-hex-id>_<original name>.<ext>`, the hex id is unique per asset, so the
 * name is both collision-proof and traceable back to the original. Spaces
 * become hyphens; percent-escapes are decoded.
 *
 * Therefore the path for a Webflow asset is ALWAYS, mechanically:
 *
 *     https://cdn.prod.website-files.com/<siteId>/<hex>_<name>.<ext>
 *     ->  /wf/assets/<hex>_<name>.<ext>
 *
 * Derive the value; never retype it. `localName()` below is the same
 * transformation the localiser applies, so a path produced here and a path
 * produced there cannot disagree.
 *
 * ── STATE: EMPTY ───────────────────────────────────────────────────────────
 *
 * Nothing is listed yet because no components have been transcribed — that is
 * §6 work. Entries get added as each card and template component is built,
 * which is also when it is cheapest to notice an icon URL being pasted in.
 *
 * ── TWO THINGS THAT WILL COME UP ON THIS SITE ──────────────────────────────
 *
 * 1. 63% OF THE IMAGE REFERENCES ARE NOT IN THIS SITE'S ASSET BUCKET. Of 196
 *    distinct Webflow asset URLs found across 21 sampled pages, 123 are served
 *    from `cdn.prod.website-files.com/62296a1920ec6618234208fa/…` — a DIFFERENT
 *    Webflow site id, and one the API token for this account cannot see
 *    (`list_sites` returns exactly one site, 62296a1920ec667f814208e2). They
 *    resolve today and must be localised like any other; the difference is that
 *    nobody here controls when that bucket goes away, so there is no safe
 *    assumption that they will keep resolving.
 *
 * 2. PARENTHESES IN FILENAMES ARE REAL HERE, not hypothetical. This site has
 *    assets named `191016173 (Medium).jpg`, `online-marketing-…-unsplash
 *    (Medium).jpg`, `wilson car park (Medium).avif`. Every naive URL pattern
 *    that excludes `)` truncates them mid-name, and the symptom is a 403 from
 *    Webflow that is indistinguishable from a genuinely dead asset until
 *    someone reads the captured URL character by character.
 */

/**
 * The localiser's naming rule, so a path here and a file on disk agree.
 *
 * Pass the FULL original Webflow URL. Keep the original URL in the call so the
 * provenance of each asset stays readable in the diff.
 */
export function localName(webflowUrl: string): string {
  const last = decodeURIComponent(webflowUrl.split('?')[0].split('/').pop() ?? '');
  return last.replace(/\s+/g, '-');
}

/** `/wf/assets/<localName>` for a Webflow asset URL. */
export const wf = (webflowUrl: string): string => `/wf/assets/${localName(webflowUrl)}`;

/**
 * Named assets referenced from component source.
 *
 * Add an entry the moment a component needs an image, and reference it by
 * name. Example of the shape — derive, never retype:
 *
 *     export const ICONS = {
 *       cardArrow: wf('https://cdn.prod.website-files.com/<siteId>/<hex>_<name>.svg'),
 *     } as const;
 */
export const ASSETS = {} as const;

export default ASSETS;
