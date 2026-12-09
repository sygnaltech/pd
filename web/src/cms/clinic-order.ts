/**
 * The order of the clinics follows Sanity.
 *
 * THIS IS A DELIBERATE DEPARTURE FROM THE LIVE SITE.
 *
 * Every list of clinics on the site — the nav's "Our Clinics" list, the clinic
 * bar, the /services tiles, the search overlay's clinic list — is the
 * snapshot's, in the order Webflow rendered it, which was the order the clinics
 * were created in. Nothing an editor could change moved one.
 *
 * So each of those lists is re-sorted here by the Clinic documents' `order`
 * field, over the whole assembled page. Change a clinic's Order in the Studio
 * and the next build carries it in every list, with nothing to edit here.
 *
 * The sort is `bySeq`, the same rule the services use: ascending, a clinic with
 * no Order ahead of every numbered one, ties in the order they were created.
 * With no Order set anywhere the lists come out exactly as the snapshot had
 * them.
 *
 * ── ONLY WHOLE LISTS ARE SORTED ───────────────────────────────────────────
 *
 * A list is a run of clinic items with nothing between them. Each run is
 * sorted within itself and written back where it stood, so nothing else on the
 * page moves and two lists are never merged.
 *
 * THE RELATED-CLINICS TILES ARE LEFT ALONE. An article or a concern lists its
 * own related clinics in the order its editor put them (src/cms/lists.ts), and
 * that order is theirs. Those tiles are told apart by their link's class.
 */
import { bySeq, type Store } from '../lib/cms';

const LIST_ITEM =
  /<div role="listitem" class="[^"]*\bw-dyn-item"><a\b(?![^>]*\blink-block-3\b)[^>]*\bhref="(\/clinics\/[^"]+)"[^>]*>[\s\S]*?<\/a><\/div>/g;
const OVERLAY_ITEM =
  /<a href="(\/clinics\/[^"]+)" data-ms-match="[^"]*" class="msearch_clinic">[\s\S]*?<\/a>/g;

/** Sort each run of adjacent matches by `rank`, leaving everything else in place. */
function sortRuns(html: string, item: RegExp, rank: (href: string) => number): string {
  const matches = [...html.matchAll(item)];
  let out = '';
  let cursor = 0;

  for (let i = 0; i < matches.length; ) {
    const start = matches[i].index;
    let end = start + matches[i][0].length;
    let j = i + 1;
    while (j < matches.length && matches[j].index === end) {
      end += matches[j][0].length;
      j++;
    }

    // Array.prototype.sort is stable, so equal ranks keep the snapshot's order.
    const run = matches.slice(i, j).sort((a, b) => rank(a[1]) - rank(b[1]));
    out += html.slice(cursor, start) + run.map((m) => m[0]).join('');
    cursor = end;
    i = j;
  }

  return out + html.slice(cursor);
}

export function orderClinics(html: string, cms: Store): string {
  const position = new Map<string, number>(
    bySeq(cms.of('clinic')).map((clinic, i) => [clinic.pagePath as string, i]),
  );
  // A link to no Clinic document sorts after the clinics, in the order found.
  const rank = (href: string): number => position.get(href) ?? Number.MAX_SAFE_INTEGER;

  return sortRuns(sortRuns(html, LIST_ITEM, rank), OVERLAY_ITEM, rank);
}
