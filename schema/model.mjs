/**
 * The content model, as data.
 *
 * ONE SOURCE, THREE READERS. `schema/index.mjs` turns this into the Sanity
 * schema the Studio renders; `migration-scripts/sanity/convert.mjs` turns the
 * same rows into the document loops; `migration-scripts/webflow/collections.mjs`
 * derives FIELD_MAP and RICH_TEXT_FIELDS from it. A field that exists in the
 * converter and not in the Studio (or the reverse) is therefore not a mistake
 * that can be made by editing one file.
 *
 * Read from the LIVE Webflow CMS on 2026-12-06: all 16 collections, 310 items,
 * 282 of them live. Keys in the first column are Webflow's own slugified field
 * keys, read off the raw dump — several are not what the field is called in
 * the Designer (`category-2`, `link-2`, `final-content`, and `full-name`, which
 * the Clinics collection labels "Short Name").
 *
 * This module is imported by the Studio's BROWSER bundle. Keep it pure data:
 * no node: imports, no filesystem, no environment.
 *
 * Row shape:  [webflowKey, sanityField, kind, title, extra?]
 *
 *   string | text      single-line / multi-line plain text
 *   rich               Webflow rich text -> Portable Text (`richText`)
 *   image | images     Image / MultiImage
 *   number | boolean | datetime
 *   link               Webflow Link, Email or Phone. Stored as a STRING, not a
 *                      Sanity `url`: the site's own values include root-relative
 *                      paths and `#fragment` targets, which `url` rejects.
 *   color              a hex string
 *   video              Webflow VideoLink -> the URL plus the embed details Webflow
 *                      resolved for it (player markup, size, poster). The
 *                      lightbox on the service page is built from all of them.
 *   option             `extra.options` maps Webflow option id -> stored value
 *   ref | refs         `extra.to` names the target collection
 *
 * Every document additionally gets `name`, `slug`, `language` and `legacy`;
 * those four are added by both readers and are not repeated per type.
 */

export const DEFAULT_LANGUAGE = 'en';

/** Phase 2 locales. Present in the schema's language list; nothing is seeded. */
export const LANGUAGES = [
  { value: 'en', title: 'English' },
  { value: 'zh', title: 'Chinese' },
  { value: 'ko', title: 'Korean' },
];

export const MODEL = {
  doctor: {
    title: 'Doctor',
    path: '/doctor',
    orderBy: 'order',
    fields: [
      ['photo', 'photo', 'image', 'Photo'],
      ['profile-picture', 'profilePicture', 'image', 'Profile picture'],
      ['job-title', 'department', 'string', 'Department'],
      ['specialty', 'specialty', 'string', 'Specialty'],
      ['bio-summary', 'bioSummary', 'text', 'Bio summary'],
      ['info', 'info', 'rich', 'Info'],
      ['degree', 'degree', 'string', 'Degree'],
      ['training', 'training', 'text', 'Training'],
      ['languages', 'languages', 'string', 'Languages'],
      ['working-days', 'workingDays', 'string', 'Working days'],
      ['email', 'email', 'link', 'Email'],
      ['registration-date', 'registrationDate', 'datetime', 'Registration date'],
      ['seq', 'order', 'number', 'Order'],
    ],
  },

  category: {
    title: 'Category',
    path: '/category',
    orderBy: 'order',
    fields: [
      ['short-name', 'shortName', 'string', 'Short name'],
      ['clinic', 'clinic', 'ref', 'Clinic', { to: 'clinic' }],
      ['brief', 'brief', 'text', 'Brief'],
      ['info', 'info', 'rich', 'Info'],
      ['hero', 'hero', 'image', 'Hero'],
      ['icon', 'icon', 'image', 'Icon'],
      ['svg-icon', 'svgIcon', 'text', 'SVG icon'],
      ['seq', 'order', 'number', 'Order'],
    ],
  },

  article: {
    title: 'Article',
    path: '/article',
    fields: [
      ['date', 'date', 'datetime', 'Date'],
      ['author', 'author', 'string', 'Author'],
      ['category-2', 'category', 'ref', 'Category', { to: 'category' }],
      ['brief', 'brief', 'text', 'Brief'],
      ['post-body', 'body', 'rich', 'Body'],
      ['main-image', 'mainImage', 'image', 'Main image'],
      ['thumbnail-image', 'thumbnailImage', 'image', 'Thumbnail image'],
      ['readmore', 'readMoreLink', 'link', 'Read-more link'],
      ['related-services', 'relatedServices', 'refs', 'Related services', { to: 'service' }],
      ['related-clinics', 'relatedClinics', 'refs', 'Related clinics', { to: 'clinic' }],
      ['alert-bar-text', 'alertBarText', 'string', 'Alert bar text'],
      ['alert-start-date', 'alertStartDate', 'datetime', 'Alert start date'],
      ['alert-end-date', 'alertEndDate', 'datetime', 'Alert end date'],
      ['alert-link', 'alertLink', 'link', 'Alert link'],
    ],
  },

  service: {
    title: 'Service',
    path: '/services',
    orderBy: 'order',
    fields: [
      ['full-name', 'fullName', 'string', 'Full name'],
      ['meta-description', 'metaDescription', 'text', 'Meta description'],
      ['keywords', 'keywords', 'text', 'Keywords'],
      ['featured', 'featured', 'boolean', 'Featured?'],
      ['clinic', 'clinic', 'ref', 'Clinic', { to: 'clinic' }],
      ['category', 'category', 'ref', 'Category', { to: 'category' }],
      ['seq', 'order', 'number', 'Order'],
      ['hero', 'hero', 'image', 'Hero'],
      ['text', 'text', 'rich', 'Text'],
      ['pricing', 'pricing', 'rich', 'Pricing'],
      ['faqs', 'faqs', 'rich', 'FAQs'],
      ['photos', 'photos', 'images', 'Photos'],
      ['video', 'video', 'video', 'Video'],
      ['post-treatment-care', 'postTreatmentCare', 'rich', 'Post-treatment care'],
      ['disclaimer', 'disclaimer', 'rich', 'Disclaimer'],
      ['mandatory-statement', 'mandatoryStatement', 'rich', 'Mandatory statement'],
      ['related-services', 'relatedServices', 'refs', 'Related services', { to: 'service' }],
      [
        'booking-type',
        'bookingType',
        'option',
        'Booking type',
        {
          options: {
            '38b844480ab7cdc359b71936b6a203c9': 'Timely',
            cce401d8f767ddbe07b0f1c318927921: 'Special',
            bd1d2b7dccafa3badadc39f4155e22cc: 'None',
            '7f7d61d1a8ce1bd90764610d9e3d2103': 'SimplyBookMe',
          },
        },
      ],
      ['timelycategoryid', 'timelyCategoryId', 'string', 'Timely / category ID'],
      ['book-specific-service', 'timelyBookSpecificService', 'boolean', 'Timely / book specific service?'],
      ['timely-service-id', 'timelyServiceId', 'string', 'Timely / service ID'],
      ['sbm-booking', 'simplyBookMeCategoryId', 'string', 'SimplyBookMe / category ID'],
      ['external-booking-link', 'externalBookingLink', 'link', 'Special / external booking link'],
      ['final-content', 'specialBookingForm', 'rich', 'Special / booking form'],
      ['special-booking-note', 'specialBookingNote', 'rich', 'Special booking note'],
      ['jotform', 'jotform', 'link', 'JotForm'],
      ['jotform-popup-class', 'jotformPopupClass', 'string', 'JotForm popup class'],
      ['service-item-template', 'serviceItemTemplate', 'rich', 'Service item template'],
    ],
  },

  review: {
    title: 'Review',
    path: null,
    fields: [
      ['from', 'from', 'string', 'From'],
      ['where', 'where', 'string', 'Where'],
      ['date', 'date', 'datetime', 'Date'],
      ['rating', 'rating', 'number', 'Rating'],
      ['brief', 'brief', 'text', 'Brief'],
      ['text', 'text', 'rich', 'Full text'],
      ['link-2', 'link', 'link', 'Link'],
      ['reviewer-photo', 'reviewerPhoto', 'image', 'Reviewer photo'],
      ['reviewer-image-url', 'reviewerImageUrl', 'link', 'Reviewer image URL'],
      ['doctors', 'doctors', 'refs', 'Doctors', { to: 'doctor' }],
      ['clinic', 'clinic', 'ref', 'Clinic', { to: 'clinic' }],
      ['category', 'category', 'ref', 'Category', { to: 'category' }],
    ],
  },

  location: {
    title: 'Location',
    path: null,
    orderBy: 'order',
    fields: [
      ['address', 'address', 'string', 'Address'],
      ['city-zip', 'cityZip', 'string', 'City and postcode'],
      ['phone', 'phone', 'link', 'Phone'],
      ['email', 'email', 'link', 'Email'],
      ['hours', 'hours', 'text', 'Hours'],
      ['text', 'text', 'rich', 'Text'],
      ['parking', 'parking', 'rich', 'Parking'],
      ['parking-map', 'parkingMap', 'image', 'Parking map'],
      ['important-message-red', 'importantMessage', 'rich', 'Important message (red)'],
      ['google-map-url-part', 'googleMapEmbedUrl', 'link', 'Google Map embed URL'],
      ['photos', 'photos', 'images', 'Photos'],
      ['featured', 'featured', 'boolean', 'Featured?'],
      ['seq', 'order', 'number', 'Order'],
    ],
  },

  photo: {
    title: 'Photo',
    path: null,
    fields: [
      ['photo', 'photo', 'image', 'Photo'],
      ['featured', 'featured', 'boolean', 'Featured?'],
    ],
  },

  alert: {
    title: 'Alert',
    path: null,
    fields: [
      ['alert-message', 'message', 'string', 'Alert message'],
      ['text', 'text', 'rich', 'Text'],
      ['button-1-text', 'buttonText', 'string', 'Button text'],
      ['button-1-link', 'buttonLink', 'link', 'Button link'],
      ['image', 'image', 'image', 'Image'],
      ['start-date', 'startDate', 'datetime', 'Start date'],
      ['end-date', 'endDate', 'datetime', 'End date'],
    ],
  },

  clinic: {
    title: 'Clinic',
    // The collection's own detail route is retired: every /clinic/<slug> 301s
    // to the static /clinics/<slug> page (redirects.config.mjs).
    path: null,
    orderBy: 'order',
    fields: [
      ['full-name', 'shortName', 'string', 'Short name'],
      ['clinic-page-path', 'pagePath', 'link', 'Page path'],
      ['featured', 'featured', 'boolean', 'Featured?'],
      ['seq', 'order', 'number', 'Order'],
      ['color', 'color', 'color', 'Color'],
      ['icon', 'icon', 'image', 'Icon'],
      ['image', 'image', 'image', 'Image'],
      ['photos', 'photos', 'images', 'Photos'],
      ['credentials', 'credentials', 'images', 'Credentials'],
      ['info', 'info', 'rich', 'Info'],
      ['related-clinics', 'relatedClinics', 'refs', 'Related clinics', { to: 'clinic' }],
      ['reviews-permitted', 'reviewsPermitted', 'boolean', 'Reviews permitted?'],
    ],
  },

  partner: {
    title: 'Partner',
    path: '/partners',
    fields: [
      ['cta-image', 'ctaImage', 'image', 'CTA image'],
      ['banner-image', 'bannerImage', 'image', 'Banner image'],
      ['text', 'text', 'rich', 'Text'],
    ],
  },

  serviceItem: {
    title: 'Service item',
    path: null,
    orderBy: 'order',
    fields: [
      ['service', 'service', 'ref', 'Service', { to: 'service' }],
      ['seq', 'order', 'number', 'Order'],
      ['text', 'text', 'rich', 'Text'],
      ['price', 'price', 'string', 'Price'],
      ['price-note', 'priceNote', 'rich', 'Price note'],
      ['age-min', 'ageMin', 'number', 'Age min'],
      ['age-max', 'ageMax', 'number', 'Age max'],
      ['timely-categoryid', 'timelyCategoryId', 'string', 'Timely / category ID'],
      ['timely-serviceid', 'timelyServiceId', 'string', 'Timely / service ID'],
      ['layout-group', 'layoutGroup', 'string', 'Layout group'],
      ['sub-item-display-text', 'subItemDisplayText', 'string', 'Sub-item display text'],
      ['parent-service-item', 'parent', 'ref', 'Parent service item', { to: 'serviceItem' }],
      ['sub-items', 'subItems', 'refs', 'Sub-items', { to: 'serviceItem' }],
    ],
  },

  eligibility: {
    title: 'Eligibility',
    path: null,
    orderBy: 'order',
    fields: [
      ['info', 'info', 'rich', 'Info'],
      ['proof', 'proof', 'rich', 'Proof'],
      ['seq', 'order', 'number', 'Order'],
    ],
  },

  modal: {
    title: 'Modal',
    path: null,
    fields: [
      ['enabled', 'enabled', 'boolean', 'Enabled?'],
      ['show-from-date', 'startDate', 'datetime', 'Start date'],
      ['show-to-date', 'endDate', 'datetime', 'End date'],
      ['image', 'image', 'image', 'Image'],
      ['content', 'content', 'rich', 'Content'],
      ['button', 'button1Text', 'string', 'Button 1'],
      ['button-1-service', 'button1Service', 'ref', 'Button 1 service', { to: 'service' }],
      ['link', 'button1Link', 'link', 'Link 1'],
      ['button-2', 'button2Text', 'string', 'Button 2'],
      ['link-2', 'button2Link', 'link', 'Link 2'],
      ['artwork', 'artwork', 'images', 'Artwork'],
    ],
  },

  concern: {
    title: 'Concern',
    path: '/concern',
    fields: [
      ['text', 'text', 'rich', 'Text'],
      ['services', 'services', 'refs', 'Services', { to: 'service' }],
      ['clinics', 'clinics', 'refs', 'Clinics', { to: 'clinic' }],
    ],
  },

  treatment: {
    title: 'Treatment',
    path: null,
    fields: [
      ['text', 'text', 'rich', 'Text'],
      ['image', 'image', 'image', 'Image'],
      ['images', 'images', 'images', 'Images'],
      ['services', 'services', 'refs', 'Services', { to: 'service' }],
    ],
  },

  faq: {
    title: 'FAQ',
    path: null,
    fields: [
      ['service', 'service', 'ref', 'Service', { to: 'service' }],
      ['question', 'question', 'string', 'Question'],
      ['answer', 'answer', 'rich', 'Answer'],
      ['detailed-answer', 'detailedAnswer', 'rich', 'Detailed answer'],
    ],
  },
};

/** Document type names, in desk order. */
export const TYPES = Object.keys(MODEL);

/**
 * ── WHAT WAS NEVER IN WEBFLOW ─────────────────────────────────────────────
 *
 * `MODEL` is the Webflow CMS, row for row, and the converter and the verifier
 * hold Sanity to it: a type or field added there is one they expect to find in
 * the Webflow dump. Anything this site gained AFTER the migration is declared
 * here instead, so those two keep describing the migration and nothing else.
 *
 * Read by `schema/index.mjs` (the Studio) and `web/src/lib/cms.ts` (the site).
 * Not read by anything under `migration-scripts/`.
 *
 * Row shape is the model's, with `null` where the Webflow key would be.
 *
 * SERVICE TAGS. A clinic page lists its services, and a row of tabs filters
 * that list. A tag is one tab:
 *
 *   - it belongs to exactly ONE clinic (`clinic`, required), so two clinics
 *     can each have their own tag of the same name without sharing it
 *   - a service carries any number of them (`service.tags`), and may only
 *     carry tags of its own clinic
 *
 * Categories are deliberately not reused for this. A service has one category,
 * four categories are shared between clinics, and `/category/<slug>` pages and
 * the service template's lists are built on them as they stand.
 *
 * `scopeBy` names the field BOTH documents share: the Studio's picker offers
 * only the tags whose `clinic` is the service's own `clinic`.
 */
export const NATIVE = {
  serviceTag: {
    title: 'Service tag',
    path: null,
    orderBy: 'order',
    fields: [
      [null, 'clinic', 'ref', 'Clinic', { to: 'clinic', required: true }],
      [null, 'order', 'number', 'Order'],
    ],
  },

  /**
   * SITE SETTINGS. Switches for the site as a whole, which belong to no
   * collection. ONE document of this type is expected; the build refuses two,
   * because nothing could say which of them is in force.
   *
   * `enrolmentOpen` decides whether /enrol/start shows the enrolment form or a
   * message in its place; see web/src/cms/enrolment.ts. It is ON for a document
   * that has never set it, and with no settings document at all, so nothing
   * about the site changes until somebody switches it off.
   */
  siteSettings: {
    title: 'Site settings',
    path: null,
    fields: [
      [null, 'enrolmentOpen', 'boolean', 'Online enrolment open?', { initial: true }],
      [null, 'enrolmentClosedMessage', 'rich', 'Message shown while enrolment is closed'],
    ],
  },
};

/** Fields added to a Webflow-born type. Keyed by that type's name. */
export const NATIVE_FIELDS = {
  service: [[null, 'tags', 'refs', 'Tags', { to: 'serviceTag', scopeBy: 'clinic' }]],
};

/** Native document type names. */
export const NATIVE_TYPES = Object.keys(NATIVE);
