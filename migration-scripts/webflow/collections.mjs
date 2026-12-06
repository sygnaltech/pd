/**
 * PER-SITE. The Webflow side of the content model, read from the LIVE CMS on
 * 2026-12-06 (all 16 collections, 310 items, 282 live).
 *
 * Read this alongside `schema/model.mjs`, which is the single field list: this
 * file says which items and fields do NOT come across and why; the model says
 * where every carried field lands. FIELD_MAP and RICH_TEXT_FIELDS below are
 * DERIVED from the model, so a field cannot appear in one and not the other.
 *
 * WHAT READING THE CMS FOUND
 *
 * This CMS is the client's own working content, not a purchased template with
 * demo data left in it, so the exclusions are narrower than on the skill's
 * reference site:
 *
 *   - 28 items are archived or draft, across five collections. They render at
 *     no URL and are excluded by Webflow's own flags.
 *   - Seven Doctors fields are a template's leftovers, empty on every live
 *     item. Three Services fields are a hand-rolled locale scheme that Webflow
 *     Localization replaced. One Categories field is labelled DONOTUSE.
 *   - No reference names an archived or draft item today (measured: 0). The
 *     converter still prunes against the live id set and reports, because
 *     Webflow does not clean references up when an item is later archived.
 *
 * EVERYTHING ELSE POPULATED ON A LIVE ITEM IS CARRIED, under its own name.
 * Whether a carried field is RENDERED is decided by the ported templates in
 * §6, which bind only what the live markup binds — so an unrendered field
 * reaches the dataset, where the client can see and edit it, and never reaches
 * a page. `sanity:convert` fails if a live item has a populated field that is
 * neither in the model nor listed in DEAD_FIELDS, so a field added in Webflow
 * after this was written cannot be dropped silently.
 */
import { MODEL } from '../../schema/model.mjs';

/**
 * The Webflow site, and the CDN bucket its assets live in.
 *
 * NOTE THE TWO IDS DIFFER, and it matters. `SITE_ID` is the `data-wf-site`
 * attribute. `ASSETS_ID` is the bucket the CMS images are actually served
 * from — a DIFFERENT Webflow site's bucket, which this account's token cannot
 * list. Every image field in the raw dump points there, so the import is what
 * ends that dependency for CMS content.
 */
export const SITE_ID = '62296a1920ec667f814208e2';
export const ASSETS_ID = '62296a1920ec6618234208fa';

/**
 * Collection name -> Webflow collection id.
 *
 * The name is what the pull writes to migration/raw/<name>.json, what the
 * converter loads, AND the Sanity document type.
 */
export const COLLECTIONS = {
  doctor: '62296a1920ec661497420911',
  category: '62296a1920ec66668342092f',
  article: '62296a1920ec661246420944',
  service: '62296a1920ec660a09420959',
  review: '62a2c67fc03c341187416c6d',
  location: '62e4b940db3599142c393c0c',
  photo: '633a46c761a7c3017d88b047',
  alert: '64a62e20b22dc2d1b5bb67eb',
  clinic: '65865c7b08d9c9ac6dff78e2',
  partner: '65b54e02a85bb35ad62a294e',
  serviceItem: '66405d0d5c868bdd6061320b',
  eligibility: '669dd6d9e7842fc0fa13c5e4',
  modal: '66ab2020cfc97e536f6c9812',
  concern: '66ebc56f75f3bb802093f9d5',
  treatment: '673e7be7e7bfd3e2ac7b4f6e',
  faq: '6854c425e12da36c8a57e68a',
};

/**
 * What does NOT come across, and why.
 */
export const EXCLUDED = {
  /** No collection is excluded wholesale: all sixteen render somewhere. */
  collections: [],

  /**
   * The one item rule, applied to every collection.
   *
   * `isArchived` and `isDraft` are Webflow's own flags and are the honest test
   * for "not live". The live counts they produce match the route counts taken
   * from the published site in §1 (56 services, 8 doctors, 29 concerns).
   */
  itemRule: (item) => item.isArchived || item.isDraft,
};

/**
 * Fields deliberately not carried, as `<collection>.<webflow-key>`.
 *
 * The converter reads this: a populated field on a live item must be in the
 * model or here, or the conversion fails by name.
 */
export const DEAD_FIELDS = {
  'doctor.full-bio': 'template leftover; empty on every live item (the bio is in `info`)',
  'doctor.phone-number': 'template leftover; empty on every live item',
  'doctor.readmore-link': 'template leftover; empty on every live item',
  'doctor.experience': 'template leftover; empty on every live item',
  'doctor.patients': 'template leftover; empty on every live item',
  'doctor.certification': 'template leftover; empty on every live item',
  'doctor.appointment-button': 'template leftover; empty on every live item',
  'category.services': 'labelled "DONOTUSE Services" in Webflow; empty on every live item',
  'service.hreflang': 'hand-rolled locale scheme replaced by Webflow Localization; empty on every live item',
  'service.lang-en': 'hand-rolled locale scheme replaced by Webflow Localization; empty on every live item',
  'service.lang-zh': 'hand-rolled locale scheme replaced by Webflow Localization; empty on every live item',
};

/** Webflow field key -> Sanity field, per collection. Derived from the model. */
export const FIELD_MAP = Object.fromEntries(
  Object.entries(MODEL).map(([name, def]) => [
    name,
    {
      name: 'name',
      slug: 'slug.current',
      ...Object.fromEntries(def.fields.map(([key, field]) => [key, field])),
    },
  ]),
);

/**
 * Expected LIVE document count per type, after exclusions.
 *
 * 282 in total. Both the converter and the dataset verifier assert against
 * this, which is what makes a silent half-import impossible.
 */
export const EXPECTED = {
  doctor: 8,
  category: 18,
  article: 12,
  service: 56,
  review: 83,
  location: 2,
  photo: 8,
  alert: 2,
  clinic: 8,
  partner: 4,
  serviceItem: 8,
  eligibility: 10,
  modal: 12,
  concern: 29,
  treatment: 7,
  faq: 15,
};

/** Rich-text fields, as `<collection>.<webflow-key>`. Derived from the model. */
export const RICH_TEXT_FIELDS = Object.entries(MODEL).flatMap(([name, def]) =>
  def.fields.filter(([, , kind]) => kind === 'rich').map(([key]) => `${name}.${key}`),
);
