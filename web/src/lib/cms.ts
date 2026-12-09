/**
 * The CMS, as the templates see it.
 *
 * ONE QUERY, THEN EVERYTHING IN MEMORY. The dataset is 282 documents, and a
 * Webflow template is a web of small joins — "the services of this category,
 * in Seq order", "the partners", "the items of this service and their
 * sub-items". Expressing each as its own GROQ query would put the filter and
 * sort rules in strings scattered across six templates. Loading every document
 * once and joining in TypeScript keeps each rule next to the markup it feeds,
 * and makes a build do one request instead of several hundred.
 *
 * Build-time only. `/search` is the one request-time route and queries Sanity
 * directly through `liveClient`.
 */
import { imageUrl, liveClient } from './sanity';
import { renderPortableText, type Block } from './portable';
import { NATIVE_TYPES, TYPES } from '../../../schema/model.mjs';

export interface Ref {
  _ref: string;
}

export interface Image {
  asset?: Ref;
  alt?: string;
}

/** A document. Field names are those in schema/model.mjs. */
export interface Doc {
  _id: string;
  _type: string;
  _updatedAt: string;
  name: string;
  slug: { current: string };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [field: string]: any;
}

export interface Store {
  all: Doc[];
  /** Every document of a type, in Webflow's default order. */
  of(type: string): Doc[];
  /** Resolve a reference. Undefined for an empty field. */
  get(ref: Ref | undefined | null): Doc | undefined;
  /** Resolve a reference array, dropping anything unresolved. */
  list(refs: Ref[] | undefined | null): Doc[];
}

let cached: Promise<Store> | undefined;

export function store(): Promise<Store> {
  cached ??= load();
  return cached;
}

async function load(): Promise<Store> {
  // NOT the CDN-backed client, although this is a build-time query. The API
  // CDN lags a write by minutes, and a build is most often run straight after
  // one — an import, or an editor publishing and then deploying. A build made
  // in that window baked the PREVIOUS content into every page with nothing to
  // show for it. This is one request per build; the CDN saves nothing here.
  const all = await liveClient.fetch<Doc[]>(
    `*[_type in $types] | order(_type asc, name asc)`,
    // The Webflow-born types, plus the ones this site gained afterwards.
    { types: [...TYPES, ...NATIVE_TYPES] },
  );
  const byId = new Map(all.map((d) => [d._id, d]));
  const byType = new Map<string, Doc[]>();
  for (const d of all) {
    const list = byType.get(d._type) ?? [];
    list.push(d);
    byType.set(d._type, list);
  }
  return {
    all,
    of: (type) => byType.get(type) ?? [],
    get: (ref) => (ref?._ref ? byId.get(ref._ref) : undefined),
    list: (refs) => (refs ?? []).map((r) => byId.get(r._ref)).filter((d): d is Doc => Boolean(d)),
  };
}

/** The URL of an image field, or undefined when the field is empty. */
export const img = (image: Image | undefined | null, width?: number): string | undefined =>
  imageUrl(image?.asset?._ref, width ? { width } : {});

/** A rich-text field as the HTML that goes INSIDE a `.w-richtext` wrapper. */
export const rich = (blocks: Block[] | undefined | null): string =>
  renderPortableText(blocks, { imageUrl: (ref) => imageUrl(ref) });

/** When the item was created in Webflow — the tie-break in most of its sorts. */
export const created = (doc: Doc): string => doc.legacy?.createdOn ?? '';

const seq = (doc: Doc): number => doc.order ?? Number.NEGATIVE_INFINITY;

/**
 * Sort by the `order` field ("Seq" in Webflow), ascending.
 *
 * AN EMPTY SEQ SORTS FIRST, not last. That is Webflow's behaviour for an
 * ascending sort on an unset number, and it is visible on the live site: the
 * newest services, added without a Seq, lead their category's list.
 *
 * TIES ARE BROKEN BY WEBFLOW ITEM ID, as a string — not by creation date. The
 * two usually agree, because an id begins with a timestamp, but the items
 * cloned in with the original site share one timestamp prefix and differ only
 * in the bytes after it, so their id order is unrelated to when they were
 * made. Both rules were read off the live pages and are held there by
 * `npm run verify:cms`.
 */
const wfId = (doc: Doc): string => doc.legacy?.webflowId ?? doc._id;

export const bySeq = (docs: Doc[]): Doc[] =>
  [...docs].sort((a, b) => seq(a) - seq(b) || (wfId(a) < wfId(b) ? -1 : wfId(a) > wfId(b) ? 1 : 0));

/** Featured items first, then `bySeq`. */
export const byFeaturedThenSeq = (docs: Doc[]): Doc[] =>
  bySeq(docs).sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));

/**
 * UTC, NOT the clinic's timezone. Webflow renders these dates from the stored
 * UTC instant without shifting it, so an article dated late on 11 January UTC
 * reads "January 11" on the live site although it was already the 12th in
 * Auckland. Matching the live site means formatting in UTC.
 */
const DATE_ZONE = 'UTC';

/** A date as Webflow renders it: "October 17, 2024". */
export function longDate(iso: string | undefined): string {
  if (!iso) return '';
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: DATE_ZONE,
  }).format(new Date(iso));
}

/** "Feb 23, 2009" / "Oct 07, 2004" — the form one template writes into a script. */
export function shortDate(iso: string | undefined): string {
  if (!iso) return '';
  const parts = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
    timeZone: DATE_ZONE,
  }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('month')} ${get('day')}, ${get('year')}`;
}

/** The site path of a document that has a detail route. */
export const pathOf = (base: string, doc: Doc): string => `${base}/${doc.slug.current}`;
