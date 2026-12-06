/**
 * What every CMS detail template shares: loading its fragments, and rebinding
 * the head.
 */
import { SITE_ORIGIN } from '../lib/project';
import { escapeAttr } from '../lib/portable';
import manifest from '../data/pages.json';

/** What a template hands to BaseLayout as `bound`. */
export interface Bound {
  path: string;
  main: string;
  headExtra: string;
  title?: string;
  description?: string;
  social?: boolean;
}

const fragments = import.meta.glob<string>('../html/*.tpl-*.html', {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** A template's body and head fragments, and the path of its sample item. */
export function template(slug: string): { main: string; head: string; samplePath: string } {
  const main = fragments[`../html/main.${slug}.html`];
  const head = fragments[`../html/head-extra.${slug}.html`];
  const entry = (manifest.pages as Record<string, { path: string }>)[slug];
  if (main === undefined || head === undefined || !entry) {
    throw new Error(`cms: template "${slug}" is not extracted — re-run npm run extract`);
  }
  return { main, head, samplePath: entry.path };
}

/**
 * The head fragment for one document.
 *
 * It carries three things that belong to the SAMPLE item: its URL, in the
 * canonical link and every hreflang alternate; its share image; and, on some
 * templates, data in an inline script. The first two are the same on every
 * template and are handled here. With no image the share-image tags stay, with
 * an EMPTY content — which is what Webflow emits for an item with no picture.
 */
export function head(
  fragment: string,
  samplePath: string,
  path: string,
  /** `null` for a template whose head carries no share image at all. */
  image: string | undefined | null,
): string {
  if (!fragment.includes(`${SITE_ORIGIN}${samplePath}"`)) {
    throw new Error(`cms: head fragment does not mention the sample path ${samplePath}`);
  }
  let out = fragment
    .split(`${SITE_ORIGIN}${samplePath}"`)
    .join(`${SITE_ORIGIN}${path}"`)
    // Locale alternates: /zh/<path> and /ko/<path>.
    .replace(
      new RegExp(`(${SITE_ORIGIN.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/[a-z]{2})${samplePath}"`, 'g'),
      `$1${path}"`,
    );

  const share = /<meta content="[^"]*" (property="og:image"|name="twitter:image")\/>\s*/g;
  if (image === null) {
    if (share.test(out)) throw new Error('cms: head fragment has share-image tags left unbound');
    return out;
  }
  if (!share.test(out)) throw new Error('cms: head fragment has no share-image tags to rebind');
  share.lastIndex = 0;
  return out.replace(
    share,
    (_m, which: string) => `<meta content="${escapeAttr(image ?? '')}" ${which}/>\n`,
  );
}
