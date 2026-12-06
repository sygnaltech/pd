/**
 * PER-SITE. Check what is actually in the Sanity dataset against the Webflow
 * source in migration/raw/.
 *
 *   node migration-scripts/sanity/verify.mjs
 *
 * Driven by `schema/model.mjs`, the same rows the converter and the Studio
 * schema are generated from, so every carried field is checked and a field
 * added to the model is verified without anyone remembering to add it here.
 *
 * WHAT IS ASSERTED, per document type:
 *
 *   counts        one document per live Webflow item
 *   scalars       every plain field equals the raw value exactly
 *   bodies        every rich-text field still carries every visible character
 *                 of its source HTML
 *   assets        every Image, MultiImage and rich-text figure became a real
 *                 Sanity asset — counted against the raw dump, because an
 *                 image that silently failed leaves no broken reference to find
 *   references    every edge resolves to a document that exists, and the
 *                 number of edges matches the raw arrays
 *   slugs         unique within a type; every routed type has its documents
 *
 * The comparison runs in this process against whole documents rather than as
 * GROQ aggregates: the dataset is small, and "which field of which document"
 * is the only useful failure message.
 */
import { query, raw, check, compareBody, done } from './verify-lib.mjs';
import { EXCLUDED, EXPECTED } from '../webflow/collections.mjs';
import { REDIRECTS } from '../redirects.config.mjs';
import { DEFAULT_LANGUAGE, MODEL, TYPES } from '../../schema/model.mjs';

// ---------------------------------------------------------------------------
// Load both sides
// ---------------------------------------------------------------------------

const source = {};
const docs = {};
for (const type of TYPES) {
  source[type] = (await raw(type)).filter((item) => !EXCLUDED.itemRule(item));
  docs[type] = await query(`*[_type == "${type}" && !(_id in path("drafts.**"))]`);
}

const allIds = new Set(TYPES.flatMap((type) => docs[type].map((d) => d._id)));
const liveIds = Object.fromEntries(TYPES.map((t) => [t, new Set(source[t].map((i) => i.id))]));

const isEmpty = (v) => v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length);
const hasAsset = (img) => typeof img?.asset?._ref === 'string' && img.asset._ref.startsWith('image-');

// ---------------------------------------------------------------------------
// Counts
// ---------------------------------------------------------------------------

for (const type of TYPES) {
  check(
    `count ${type} = ${EXPECTED[type]}`,
    docs[type].length === EXPECTED[type] && source[type].length === EXPECTED[type],
    `dataset ${docs[type].length}, raw live ${source[type].length}`,
  );
}

const strays = await query(
  `count(*[!(_type in $types) && !(_type match "system.*") && !(_type match "sanity.*")])`
    .replace('$types', JSON.stringify(TYPES)),
);
check('no documents of an unexpected type', strays === 0, `${strays} found`);

// ---------------------------------------------------------------------------
// Field by field
// ---------------------------------------------------------------------------

const scalarProblems = [];
const bodyProblems = [];
const assetProblems = [];
const refProblems = [];
let scalars = 0;
let bodies = 0;
let assets = 0;
let refs = 0;

for (const type of TYPES) {
  const byId = new Map(docs[type].map((d) => [d._id, d]));

  for (const item of source[type]) {
    const doc = byId.get(`${type}-${item.id}`);
    const f = item.fieldData;
    const label = `${type}/${f.slug}`;
    if (!doc) {
      scalarProblems.push(`${label}: no document`);
      continue;
    }

    if (doc.name !== f.name.trim()) scalarProblems.push(`${label}.name differs`);
    if (doc.slug?.current !== f.slug) scalarProblems.push(`${label}.slug differs`);
    if (doc.language !== DEFAULT_LANGUAGE) scalarProblems.push(`${label}.language is ${doc.language}`);
    if (doc.legacy?.webflowId !== item.id) scalarProblems.push(`${label}.legacy.webflowId differs`);

    for (const [key, field, kind, , extra = {}] of MODEL[type].fields) {
      const want = f[key];
      const got = doc[field];
      const where = `${label}.${field}`;

      if (isEmpty(want)) {
        if (!isEmpty(got)) scalarProblems.push(`${where}: empty in Webflow, set in Sanity`);
        continue;
      }

      switch (kind) {
        case 'string':
        case 'text':
        case 'link':
        case 'color':
        case 'number':
        case 'boolean':
        case 'datetime':
          scalars++;
          if (got !== want) scalarProblems.push(`${where}: value differs`);
          break;
        case 'video':
          scalars++;
          if (got?.url !== want.url || got?.html !== want.metadata?.html) {
            scalarProblems.push(`${where}: value differs`);
          }
          break;
        case 'option':
          scalars++;
          if (got !== extra.options[want]) scalarProblems.push(`${where}: option differs`);
          break;
        case 'rich': {
          bodies++;
          compareBody(bodyProblems, where, want, got);
          const figures = (got ?? []).filter((b) => b._type === 'figure');
          const expected = (want.match(/<figure\b/g) ?? []).length;
          assets += expected;
          if (figures.length !== expected || !figures.every((b) => hasAsset(b.image))) {
            assetProblems.push(`${where}: ${figures.filter((b) => hasAsset(b.image)).length} of ${expected} inline images`);
          }
          break;
        }
        case 'image':
          assets++;
          if (!hasAsset(got)) assetProblems.push(`${where}: no asset`);
          break;
        case 'images':
          assets += want.length;
          if ((got ?? []).length !== want.length || !(got ?? []).every(hasAsset)) {
            assetProblems.push(`${where}: ${(got ?? []).filter(hasAsset).length} of ${want.length} images`);
          }
          break;
        case 'ref': {
          const expected = liveIds[extra.to].has(want);
          if (expected) refs++;
          if (expected !== Boolean(got?._ref) || (got && !allIds.has(got._ref))) {
            refProblems.push(`${where}: reference missing or dangling`);
          }
          break;
        }
        case 'refs': {
          const expected = want.filter((id) => liveIds[extra.to].has(id)).map((id) => `${extra.to}-${id}`);
          refs += expected.length;
          const actual = (got ?? []).map((r) => r._ref);
          // Order is asserted too: these arrays are the display order.
          if (expected.join('|') !== actual.join('|') || !actual.every((id) => allIds.has(id))) {
            refProblems.push(`${where}: ${actual.length} edges, expected ${expected.length} in source order`);
          }
          break;
        }
        default:
          scalarProblems.push(`${where}: unknown kind ${kind}`);
      }
    }
  }
}

const first = (list) => list.slice(0, 8).join('\n      ');

check(`plain fields identical across ${scalars} value(s)`, scalarProblems.length === 0, first(scalarProblems));
check(`rich text preserved across ${bodies} field(s)`, bodyProblems.length === 0, first(bodyProblems));
check(`all ${assets} image(s) are Sanity assets`, assetProblems.length === 0, first(assetProblems));
check(`all ${refs} reference(s) resolve, in source order`, refProblems.length === 0, first(refProblems));

const leftovers = await query(`count(*[_type in $types && string(@) match "*_sanityAsset*"])`
  .replace('$types', JSON.stringify(TYPES)));
check('no unresolved import directive survives', leftovers === 0, `${leftovers} document(s)`);

// ---------------------------------------------------------------------------
// Slugs and routes
// ---------------------------------------------------------------------------

for (const type of TYPES) {
  const slugs = docs[type].map((d) => d.slug?.current);
  check(`${type}: slugs unique`, new Set(slugs).size === slugs.length, 'duplicate slug');
}

// Every redirect that lands on a CMS detail route must land on a document.
for (const r of REDIRECTS) {
  const hit = Object.entries(MODEL).find(([, def]) => def.path && r.to.startsWith(`${def.path}/`));
  if (!hit) continue;
  const [type, def] = hit;
  const slug = r.to.slice(def.path.length + 1);
  check(
    `redirect target exists: ${r.to}`,
    docs[type].some((d) => d.slug?.current === slug),
    `no ${type} with slug "${slug}" — the 301 would land on a 404`,
  );
}

done('verified against migration/raw/');
