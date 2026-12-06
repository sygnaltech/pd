/**
 * PER-SITE. migration/raw/*.json  ->  migration/sanity/content.ndjson
 *
 *   node migration-scripts/sanity/convert.mjs            # convert
 *   node migration-scripts/sanity/convert.mjs --report   # convert and print what happened
 *
 * Pure function of the raw dump: no network, no writes to Sanity. Run it as
 * often as you like and diff the output. The import is a separate step
 * (`npm run sanity:import`).
 *
 * THE LOOP IS GENERIC BECAUSE THE DECISIONS ARE NOT HERE. Which fields are
 * carried, and where each lands, is `schema/model.mjs` — the same rows the
 * Studio's schema is generated from. Which items and fields are dropped, and
 * why, is `migration-scripts/webflow/collections.mjs`. This file applies both
 * and refuses to guess: a populated field on a live item that neither file
 * accounts for stops the conversion by name.
 *
 * THE ONE ASSERTION THAT MATTERS: no visible character of the client's
 * published wording is lost. `npm test` and `npm run sanity:verify` both check
 * it; this file's job is to give them nothing to find.
 */
import { load, idFor, image, rich, clean, finish, drop } from './convert-lib.mjs';
import { DEAD_FIELDS, EXCLUDED, EXPECTED } from '../webflow/collections.mjs';
import { DEFAULT_LANGUAGE, MODEL, TYPES } from '../../schema/model.mjs';

const report = process.argv.includes('--report');

const problems = [];
const pruned = [];

// ---------------------------------------------------------------------------
// Load, then exclude
// ---------------------------------------------------------------------------
// Applied HERE, not at pull time. The raw dump keeps everything; this is the
// one place that decides what the site gets, and --report says so out loud.

const live = {};
for (const type of TYPES) {
  const items = await load(type);
  live[type] = items.filter((item) => {
    if (!EXCLUDED.itemRule(item)) return true;
    drop(`${type}/${item.fieldData.slug} (${item.isArchived ? 'archived' : 'draft'})`);
    return false;
  });
}

// ---------------------------------------------------------------------------
// The live id set, per collection — references are pruned against it
// ---------------------------------------------------------------------------
// Webflow does not clean up a reference when its target is archived or set to
// draft. Converted as-is those become dangling references, which import
// without complaint and surface later as a blank card or a link to a 404.

const liveIds = Object.fromEntries(
  TYPES.map((type) => [type, new Set(live[type].map((item) => item.id))]),
);

const isEmpty = (v) => v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length);

function reference(to, id, where) {
  if (liveIds[to].has(id)) return { _type: 'reference', _ref: idFor(to, id) };
  pruned.push(`${where} -> ${to} ${id} (not live)`);
  return undefined;
}

function convertField(type, item, [key, field, kind, , extra = {}]) {
  const value = item.fieldData[key];
  if (isEmpty(value)) return undefined;
  const where = `${type}/${item.fieldData.slug}.${field}`;

  switch (kind) {
    case 'string':
    case 'text':
    case 'link':
    case 'color':
    case 'number':
    case 'boolean':
    case 'datetime':
      return value;
    case 'video':
      return clean({
        _type: 'videoEmbed',
        url: value.url,
        html: value.metadata?.html,
        width: value.metadata?.width,
        height: value.metadata?.height,
        thumbnailUrl: value.metadata?.thumbnail_url,
      });
    case 'rich':
      return rich(value, where);
    case 'image':
      return image(value);
    case 'images': {
      const out = value
        .map((v) => {
          const img = image(v);
          return img ? { _key: v.fileId, ...img } : undefined;
        })
        .filter(Boolean);
      return out.length ? out : undefined;
    }
    case 'option': {
      const name = extra.options[value];
      if (!name) problems.push(`${where}: unknown option id ${value}`);
      return name;
    }
    case 'ref':
      return reference(extra.to, value, where);
    case 'refs': {
      const out = value
        .map((id) => {
          const r = reference(extra.to, id, where);
          return r ? { _key: id, ...r } : undefined;
        })
        .filter(Boolean);
      return out.length ? out : undefined;
    }
    default:
      problems.push(`${where}: unknown field kind "${kind}"`);
      return undefined;
  }
}

// ---------------------------------------------------------------------------
// Documents
// ---------------------------------------------------------------------------
// Ids derive from Webflow item ids, so a re-import UPDATES rather than
// duplicating and references resolve with no lookup table.
//
// Slugs are carried VERBATIM, including on the items whose own detail route is
// redirected away (all eight clinics, and one category). Rewriting those to the
// redirect target would give two documents the same slug; instead §6 simply
// generates no route for a path that redirects.config.mjs names as a source.

const docs = [];

for (const type of TYPES) {
  const def = MODEL[type];
  const known = new Set(['name', 'slug', ...def.fields.map(([key]) => key)]);

  for (const item of live[type]) {
    const f = item.fieldData;

    for (const [key, value] of Object.entries(f)) {
      if (known.has(key) || isEmpty(value)) continue;
      const dead = DEAD_FIELDS[`${type}.${key}`];
      problems.push(
        dead
          ? `${type}/${f.slug}: "${key}" is listed in DEAD_FIELDS as empty but is populated`
          : `${type}/${f.slug}: "${key}" is populated but is in neither schema/model.mjs nor DEAD_FIELDS`,
      );
    }

    if (!f.name?.trim() || !f.slug) problems.push(`${type}/${item.id}: missing name or slug`);

    docs.push(
      clean({
        _id: idFor(type, item.id),
        _type: type,
        name: f.name?.trim(),
        slug: { _type: 'slug', current: f.slug },
        language: DEFAULT_LANGUAGE,
        ...Object.fromEntries(def.fields.map((row) => [row[1], convertField(type, item, row)])),
        legacy: clean({
          _type: 'legacyRef',
          webflowId: item.id,
          webflowSlug: f.slug,
          createdOn: item.createdOn,
          lastPublished: item.lastPublished,
        }),
      }),
    );
  }
}

// A slug collision inside one type would make two documents fight for one URL.
for (const type of TYPES) {
  const seen = new Set();
  for (const d of docs.filter((x) => x._type === type)) {
    if (seen.has(d.slug.current)) problems.push(`${type}: duplicate slug "${d.slug.current}"`);
    seen.add(d.slug.current);
  }
}

// ---------------------------------------------------------------------------
// Checks, then write
// ---------------------------------------------------------------------------

if (report) {
  console.log(`\npruned references (${pruned.length})`);
  for (const p of pruned) console.log(`  ${p}`);
}

await finish(docs, { expected: EXPECTED, report });

if (!report && pruned.length) {
  console.log(`      ${pruned.length} reference(s) to non-live items pruned — see --report\n`);
}

if (problems.length) {
  console.error(`\nUNACCOUNTED CONTENT (${problems.length}):`);
  for (const p of problems.slice(0, 40)) console.error(`  ${p}`);
  process.exitCode = 1;
}
