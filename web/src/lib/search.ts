/**
 * Site search, as a Sanity query.
 *
 * Webflow's `/search` was its own server-side index, which does not survive
 * leaving Webflow. This replaces it with a GROQ query against the live
 * dataset, run by the Worker on each request, and renders the results into the
 * same markup Webflow's results used, so the ported stylesheet styles them.
 *
 * WHAT IT SEARCHES, AND THE ONE THING IT DOES NOT. Every CMS document that has
 * a page of its own: services, concerns, articles, categories, doctors and
 * partners. It does NOT search the static pages (About, Fees, the clinic
 * pages…): their text lives in ported HTML, not in the dataset, so there is
 * nothing for a dataset query to find. Webflow's index covered both. That is a
 * real narrowing, stated here rather than discovered by a user.
 */
import { liveClient } from './sanity';
import { escapeAttr, escapeHtml } from './portable';
import { SITE_ORIGIN } from './project';
import { MODEL } from '../../../schema/model.mjs';
import { REDIRECTS } from '../../../migration-scripts/redirects.config.mjs';

interface Hit {
  _type: string;
  name: string;
  fullName?: string;
  slug: string;
  summary?: string;
  plain?: string;
}

const ROUTED = Object.entries(MODEL as Record<string, { path: string | null }>)
  .filter(([, def]) => def.path)
  .map(([type]) => type);

const QUERY = `*[_type in $types && (
    name match $q || fullName match $q || keywords match $q ||
    metaDescription match $q || brief match $q || bioSummary match $q ||
    pt::text(text) match $q || pt::text(body) match $q || pt::text(info) match $q
  )]
  | score(
      boost(name match $q, 5), boost(fullName match $q, 5), boost(keywords match $q, 3),
      boost(metaDescription match $q, 2), boost(brief match $q, 2),
      pt::text(text) match $q, pt::text(body) match $q, pt::text(info) match $q
    )
  | order(_score desc, name asc)[0...25]{
    _type, name, fullName, "slug": slug.current,
    "summary": coalesce(metaDescription, brief, bioSummary),
    "plain": pt::text(coalesce(text, body, info))
  }`;

/** The page title each template gives its documents, as the results show it. */
function titleOf(hit: Hit): string {
  if (hit._type === 'concern') return 'Ponsonby Doctors';
  if (hit._type === 'service') return `${hit.fullName ?? hit.name} | Ponsonby Doctors`;
  return `${hit.name} | Ponsonby Doctors`;
}

/** Words of the query, for matching and for highlighting. */
const termsOf = (query: string): string[] =>
  query
    .split(/\s+/)
    .map((t) => t.replace(/[^\p{L}\p{N}'-]/gu, ''))
    .filter((t) => t.length > 1)
    .slice(0, 8);

/** A short excerpt around the first match, with the matches in bold. */
function excerpt(hit: Hit, terms: string[]): string {
  const text = (hit.plain || hit.summary || '').replace(/\s+/g, ' ').trim();
  if (!text) return '';
  const pattern = new RegExp(
    `(${terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`,
    'gi',
  );
  const first = text.search(pattern);
  let start = Math.max(0, (first < 0 ? 0 : first) - 80);
  // Start on a word, not in the middle of one.
  if (start > 0) start = text.indexOf(' ', start) + 1;
  const slice = text.slice(start, start + 220);
  const parts = slice.split(pattern).filter(Boolean);
  return (
    parts
      .map((p, i) => (i % 2 === 1 || pattern.test(p) ? `<strong>${escapeHtml(p)}</strong>` : `<span>${escapeHtml(p)}</span>`))
      .join('') + '<span>…</span>'
  );
}

/**
 * The search page body: the ported shell with the query echoed into the input
 * and the results block replaced.
 */
export async function renderSearch(shell: string, query: string): Promise<string> {
  const empty = '<div><div><div>No matching results.</div></div></div>';
  if (!shell.includes(empty) || !shell.includes('id="search" required=""')) {
    throw new Error('search: the ported shell no longer has the results block or the input');
  }

  const terms = termsOf(query);
  let results = empty;

  if (terms.length) {
    const redirected = new Set(REDIRECTS.map((r: { from: string }) => r.from));
    const hits = (
      await liveClient.fetch<Hit[]>(QUERY, {
        types: ROUTED,
        q: terms.map((t) => `${t}*`).join(' '),
      })
    ).filter((h) => !redirected.has(`${(MODEL as Record<string, { path: string }>)[h._type].path}/${h.slug}`));

    if (hits.length) {
      const host = SITE_ORIGIN.replace(/^https?:\/\//, '');
      results =
        '<div><div class="search-result-items">' +
        hits
          .map((h) => {
            const path = `${(MODEL as Record<string, { path: string }>)[h._type].path}/${h.slug}`;
            return (
              `<div><a href="${escapeAttr(path)}">${escapeHtml(titleOf(h))}</a>` +
              `<div>${escapeHtml(host + path)}</div><p>${excerpt(h, terms)}</p></div>`
            );
          })
          .join('') +
        '</div></div>';
    }
  }

  return shell
    .replace('id="search" required=""', `id="search" required="" value="${escapeAttr(query)}"`)
    .replace(empty, results);
}
