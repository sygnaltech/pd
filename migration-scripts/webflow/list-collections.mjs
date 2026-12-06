/**
 * Discover the site's Webflow collections — ids, slugs, item counts, and
 * optionally every field's schema.
 *
 *   node migration-scripts/webflow/list-collections.mjs
 *   node migration-scripts/webflow/list-collections.mjs --fields
 *   node migration-scripts/webflow/list-collections.mjs --fields --json > migration/raw/_collections.json
 *
 * THIS RUNS BEFORE THERE IS ANY CONFIGURATION, AND THAT IS THE POINT.
 *
 * `wf:pull` imports COLLECTIONS from webflow/collections.mjs — a map of name to
 * Webflow collection id — so the pull CANNOT RUN until those ids are known, and
 * §4 of the skill opens with `npm run wf:pull` as though it were the first step.
 * Nothing else in the engine produces them. So this script takes no
 * configuration of its own: the site comes from `webflow.source` in
 * project.jsonc (which is filled in at scaffold time anyway) and the token from
 * .env through lib/env.mjs.
 *
 * WHY NOT READ WEBFLOW'S OWN manifest.json
 *
 * Because it names only the collections that have a DETAIL TEMPLATE. On one site
 * that was 6 of 13. The other seven appeared only inside a list on another
 * page — and those are exactly the ones a migration misses, because nothing
 * renders them at their own URL for anyone to notice.
 *
 * `--fields` dumps each collection's field schema, which is what FIELD_MAP in
 * collections.mjs is authored from. Read it before writing the converter: a
 * content model inferred from rendered pages is substantially wrong, every time.
 *
 * Needs WEBFLOW_API_TOKEN in .env — a Site API token with CMS read scope, from
 * the site's Integrations tab. Never printed.
 */
import { loadEnv, requireEnv } from '../lib/env.mjs';
import { WEBFLOW_SOURCE } from '../lib/project.mjs';
import { userAgent } from '../lib/ua.mjs';

loadEnv();
const TOKEN = requireEnv('WEBFLOW_API_TOKEN', {
  why: 'discovering the Webflow collections (one-off, not needed by the build)',
});

const API = 'https://api.webflow.com/v2';
const withFields = process.argv.includes('--fields');
const asJson = process.argv.includes('--json');

const log = (...a) => { if (!asJson) console.log(...a); };

async function api(path) {
  const res = await fetch(`${API}${path}`, {
    headers: { authorization: `Bearer ${TOKEN}`, 'accept-version': '2.0.0' },
  });
  if (!res.ok) {
    // Deliberately does not echo the body: a 401 from Webflow can include the
    // token prefix.
    throw new Error(`Webflow API ${res.status} ${res.statusText} for ${path}`);
  }
  return res.json();
}

/**
 * The site id, read off the live page rather than asked for.
 *
 * `data-wf-site` is in every published page's <html>. Taking it from there means
 * this script needs nothing that does not already exist at scaffold time —
 * which is what lets it be the FIRST thing run against the CMS.
 */
async function siteId() {
  const res = await fetch(WEBFLOW_SOURCE, {
    headers: { 'user-agent': userAgent('list-collections') },
  });
  if (!res.ok) throw new Error(`${res.status} fetching ${WEBFLOW_SOURCE}`);
  const html = await res.text();
  const id = /data-wf-site="([^"]+)"/.exec(html)?.[1];
  if (!id) {
    throw new Error(
      `No data-wf-site in ${WEBFLOW_SOURCE} — is webflow.source in project.jsonc the live Webflow site?`,
    );
  }
  return id;
}

const SITE_ID = await siteId();
log(`\nsite  ${SITE_ID}  (${WEBFLOW_SOURCE})\n`);

const { collections = [] } = await api(`/sites/${SITE_ID}/collections`);
if (collections.length === 0) {
  console.error('No collections returned. Does the token have CMS read scope?\n');
  process.exit(1);
}

// Item counts come from a 1-item page's pagination total — one cheap request per
// collection rather than pulling everything, since the pull is the next step.
const rows = [];
for (const c of collections) {
  let total = null;
  try {
    const page = await api(`/collections/${c.id}/items?limit=1`);
    total = page.pagination?.total ?? null;
  } catch {
    total = null; // a count is nice to have; a failure here must not stop discovery
  }

  const detail = withFields ? await api(`/collections/${c.id}`) : undefined;
  rows.push({
    name: c.displayName,
    slug: c.slug,
    id: c.id,
    items: total,
    fields: detail?.fields?.map((f) => ({
      slug: f.slug,
      name: f.displayName,
      type: f.type,
      required: f.isRequired ?? false,
      // The reference target is what tells a reference field from a multi-ref
      // and names the collection it points into — both needed by FIELD_MAP.
      collectionId: f.validations?.collectionId,
      options: f.validations?.options?.map((o) => o.name),
    })),
  });
}

if (asJson) {
  console.log(JSON.stringify({ siteId: SITE_ID, source: WEBFLOW_SOURCE, collections: rows }, null, 2));
  process.exit(0);
}

const pad = Math.max(...rows.map((r) => r.name.length));
console.log(`${'collection'.padEnd(pad)}  ${'slug'.padEnd(24)}  items  id`);
console.log(`${'-'.repeat(pad)}  ${'-'.repeat(24)}  -----  ${'-'.repeat(24)}`);
for (const r of rows.sort((a, b) => a.name.localeCompare(b.name))) {
  const n = r.items === null ? '  ?' : String(r.items).padStart(3);
  console.log(`${r.name.padEnd(pad)}  ${r.slug.padEnd(24)}  ${n}    ${r.id}`);
}

if (withFields) {
  for (const r of rows) {
    console.log(`\n${r.name}  (${r.slug})`);
    for (const f of r.fields ?? []) {
      const extra = [
        f.required ? 'required' : '',
        f.collectionId ? `-> ${f.collectionId}` : '',
        f.options?.length ? `[${f.options.join(' | ')}]` : '',
      ].filter(Boolean).join('  ');
      console.log(`  ${f.slug.padEnd(32)} ${f.type.padEnd(16)} ${extra}`);
    }
  }
}

console.log(`\n${rows.length} collection(s).`);
console.log('      Paste the name -> id pairs into migration-scripts/webflow/collections.mjs');
console.log('      as COLLECTIONS, then run `npm run wf:pull`.');
console.log('      Re-run with --fields to author FIELD_MAP from the real schema.\n');
