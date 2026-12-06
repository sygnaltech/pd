/**
 * PER-SITE: Ponsonby Doctors. The §1 inventory, in code.
 *
 * Every published Webflow page being ported, as `slug: path`.
 *
 * The slug becomes the Astro route (and the name of its extracted HTML
 * fragment), so it must match the published path exactly — Webflow serves
 * extensionless URLs and we keep them byte-identical. No redirects, no
 * trailing-slash change, nothing for Google to re-crawl.
 *
 * ── THE ARITHMETIC ─────────────────────────────────────────────────────────
 *
 * The live sitemap holds 501 <loc> entries. It is NOT the page surface, for
 * three separate reasons, and all three had to be reconciled before this file
 * could be written:
 *
 *   501  sitemap entries
 *  -329  the zh (167) and ko (162) locale subtrees        — phase 2, see below
 *  ----
 *   172  en entries, which decompose as:
 *
 *     1  home
 *    36  static pages            20 top-level + 8 /clinics/* + 5 /fees/*
 *                                + 2 /enrol/* + 1 /welcome/samoa
 *   126  CMS detail pages        services 56, concern 29, category 17,
 *                                article 12, doctor 8, partners 4
 *     9  REDIRECT SOURCES        8 x /clinic/* + /category/birth-control,
 *                                which Webflow lists in its own sitemap even
 *                                though every one answers 301. See
 *                                redirects.config.mjs.
 *   ---
 *   172
 *
 * Then two corrections the sitemap cannot tell you about:
 *
 *   +11  live pages ABSENT from the sitemap. Webflow omits a page marked
 *        "exclude from sitemap", so counting the sitemap alone drops them —
 *        including form success pages that are the live targets of `redirect=`
 *        attributes on the contact and enrolment forms.
 *    +1  /404
 *   ----
 *    49  static pages in PAGES below (home + 48), and 126 CMS detail pages
 *        generated from the dataset = 175 routes.
 *
 * Starting from the 172 en sitemap entries: 172 - 9 redirect sources - 126 CMS
 * detail = 37 static, + 11 unlisted + /404 = 49. That is the number PAGES must
 * hold, and `Object.keys(PAGES).length` is the assertion.
 *
 * A TWELFTH unlisted page, /staff, is excluded on purpose: it is an
 * application rather than a page. See STAFF_APP at the foot of this file.
 *
 * Authoritative source: the Webflow API page list (91 pages), not the sitemap.
 * Of those 91: 16 are collection templates (TEMPLATES below / no live route),
 * 13 are drafts, 11 are password-gated, 1 is /401, and 1 is /staff. See
 * DROPPED and STAFF_APP.
 *
 * ── SCOPE DECISIONS (PM, 2026-11-16) ───────────────────────────────────────
 *
 *  1. EN ONLY for now. The site runs Webflow Localization with zh (/zh) and
 *     ko (/ko) secondary locales — 329 live, indexed URLs. The chrome is
 *     translated; most CMS field content is still English. Those locales are
 *     phase 2: the Sanity model is to be shaped locale-ready, but only the
 *     primary locale is seeded. NOTHING HERE CARRIES zh/ko, so cut-over drops
 *     329 indexed URLs until phase 2 lands — that is a known, accepted cost.
 *
 *  2. /search is replaced by a Sanity GROQ query, NOT a static index. That
 *     makes /search the one on-demand route on an otherwise fully-prerendered
 *     site, which has two consequences in the Wrangler config and both are
 *     silent when wrong: wrangler.prod.jsonc needs a real `main` pointing at
 *     the adapter's server entry, and `not_found_handling` must be OMITTED —
 *     "404-page" is answered by the asset layer before the Worker runs and
 *     would intercept exactly the route the Worker exists to serve.
 *
 *  3. The 11 password-gated pages and 14 drafts are NOT carried across.
 */
export const PAGES = {
  // Home is handled by its own src/pages/index.astro rather than a generated
  // route: it carries JSON-LD and several CMS lists.
  home: '/',

  // ── Top-level static pages (20) ──────────────────────────────────────────
  '365': '/365',
  about: '/about',
  care: '/care',
  consult: '/consult',
  contact: '/contact',
  doctors: '/doctors',
  enrol: '/enrol',
  faqs: '/faqs',
  fees: '/fees',
  heidi: '/heidi',
  hours: '/hours',
  'our-story': '/our-story',
  parking: '/parking',
  photos: '/photos',
  reviews: '/reviews',
  terms: '/terms',
  'test-results': '/test-results',

  // The two collection LANDING pages. These are static Webflow pages that
  // happen to share a base path with a collection template — `/article` is a
  // page, `/article/<slug>` is a template. Keys here are unprefixed; the
  // templates below are `tpl-` prefixed precisely so the two cannot collide.
  article: '/article',
  services: '/services',

  // /search is a static shell; its results come from a GROQ query at request
  // time (decision 2 above), so this route alone sets `prerender = false`.
  search: '/search',

  // ── /clinics/* (8) ───────────────────────────────────────────────────────
  // These are STATIC pages in a Webflow folder, not CMS detail pages. The
  // Clinics collection still exists and still feeds cards elsewhere, but its
  // own detail route (/clinic/<slug>) answers 301 to these. Do not model these
  // eight as CMS documents on the strength of the collection existing.
  'clinics__corporate-health-clinic': '/clinics/corporate-health-clinic',
  'clinics__cosmetic-clinic': '/clinics/cosmetic-clinic',
  'clinics__general': '/clinics/general',
  'clinics__immigration': '/clinics/immigration',
  'clinics__sexual-health': '/clinics/sexual-health',
  'clinics__skin': '/clinics/skin',
  'clinics__urgent-care': '/clinics/urgent-care',
  'clinics__wellness': '/clinics/wellness',

  // ── /fees/* (5) ──────────────────────────────────────────────────────────
  'fees__cosmetic': '/fees/cosmetic',
  'fees__general': '/fees/general',
  'fees__infusions': '/fees/infusions',
  'fees__skin-health': '/fees/skin-health',
  'fees__women': '/fees/women',

  // ── /enrol/* (2 in sitemap + 2 unlisted) ─────────────────────────────────
  'enrol__eligibility': '/enrol/eligibility',
  'enrol__start': '/enrol/start',

  // ── /welcome/* (1 in sitemap + 1 unlisted) ───────────────────────────────
  'welcome__samoa': '/welcome/samoa',

  // ── Live but ABSENT from the sitemap (12) ────────────────────────────────
  // Found via the Webflow API page list, not by crawling. The success pages
  // matter disproportionately: they are the live `redirect=` targets of the
  // contact and enrolment forms, so losing them breaks form submission with
  // no broken link anywhere to notice.
  equity: '/equity',
  casual: '/casual',
  'casual__thank-you': '/casual/thank-you',
  'contact__success': '/contact/success',
  'enrol__medical': '/enrol/medical',
  'enrol__thank-you': '/enrol/thank-you',
  success: '/success',
  'success__corporate': '/success/corporate',
  'welcome__samoa__success': '/welcome/samoa/success',

  // Internal staff tooling: shell-less pages (no nav, no footer) that dump
  // every Service's description and fee for content review. Unlinked from
  // anywhere on the site. Carried across by decision 3.
  'reports__fees': '/reports/fees',
  'reports__services': '/reports/services',

  // /staff is NOT here. It is not a page — see STAFF_APP below.

  // ── System ───────────────────────────────────────────────────────────────
  // /404 answers HTTP **200** on Webflow, so no status check will tell you it
  // exists or that it is the 404 page. It is excluded from the sitemap check
  // explicitly rather than by status.
  '404': '/404',
};

/**
 * Pages that are BUILT but deliberately absent from the sitemap, by manifest
 * key. Webflow omits a page marked "exclude from sitemap", and these are the
 * ones the live sitemap leaves out: form success pages, the internal reports
 * and /404. (`/search` IS in the live sitemap.) The sitemap route reads this, and
 * `npm run sitemap` fails if the result differs from the live sitemap in
 * either direction — so a page added here by mistake is caught, as is one
 * left out.
 */
export const UNLISTED = new Set([
  'equity',
  'casual',
  'casual__thank-you',
  'contact__success',
  'enrol__medical',
  'enrol__thank-you',
  'success',
  'success__corporate',
  'welcome__samoa__success',
  'reports__fees',
  'reports__services',
  '404',
]);

/**
 * Routes rendered by the Worker at request time, so there is no file for them
 * in the built output. `/search` is the only one: it is a Sanity query, not a
 * static index. Checks that assert "this URL was built" read this rather than
 * failing on a route that is correct precisely because it has no file.
 */
export const ON_DEMAND = new Set(['/search']);

/**
 * Locale prefixes the live site serves that phase 1 does not build. Their URLs
 * are in the live sitemap and not in ours, on purpose — see the scope decision
 * at the top of this file.
 */
export const DEFERRED_LOCALES = ['zh', 'ko'];

/**
 * Pages whose content comes from Sanity rather than the port, so the structural
 * verifier skips them by default.
 *
 * Their lists now come from the dataset while the live page lists whatever
 * Webflow had — so comparing them measures how much the CONTENT changed, not
 * the port's fidelity. `npm run verify -- --cms` includes them for a
 * deliberate look.
 */
export const CMS_PAGES = new Set([
  'home',      // clinics, articles and testimonial lists
  'article',   // the Articles listing
  'services',  // the Services listing
  'doctors',   // the Doctors listing
  'reviews',   // 89 Review documents
  'photos',    // 8 Photo documents
  'faqs',      // 15 FAQ documents, rendered as anchored sections
  'consult',   // a Reviews list — it moved on live within days of extraction
  'search',    // GROQ results at request time; nothing to compare
  // The internal reports enumerate every Service and every fee, so they move
  // with the dataset too.
  'reports__fees',
  'reports__services',
]);

/**
 * Webflow collection TEMPLATES, extracted from one sample item each.
 *
 * EVERY SAMPLE BELOW WAS PICKED BY COUNTING `.w-dyn-list` OCCURRENCES across
 * ALL live items of its collection, not by judgement — Webflow omits an empty
 * collection list from the rendered HTML entirely, so a thin item silently
 * hides whole regions of its own template.
 *
 * `services` is the case that proves it. Counts across all 56 live items:
 *
 *   immigration-medicals        15 lists   124,536 bytes   <-- chosen
 *   dermal-filler                9 lists   129,473 bytes
 *   general-medical-conditions   9 lists   126,412 bytes
 *
 * The LARGEST page by bytes renders SIX FEWER regions than the one chosen.
 * Picking by size, or by picking a service that felt representative, would
 * have dropped six template regions with nothing failing.
 *
 * Keys are `tpl-` prefixed because a collection's template and its landing
 * page share a base path — `/article` is a page, `/article/<slug>` is a
 * template — and an unprefixed key makes them collide, silently overwriting
 * one page's extracted HTML with the other's.
 */
export const TEMPLATES = {
  'tpl-services': '/services/immigration-medicals',                        // 15 lists
  'tpl-concern': '/concern/depression',                                    //  9 lists
  'tpl-article': '/article/enroll-at-ponsonby-doctors',                    //  7 lists
  'tpl-category': '/category/covid',                                       //  7 lists
  'tpl-partners': '/partners/new-zealand-society-of-cosmetic-medicine',    //  5 lists
  'tpl-doctor': '/doctor/dr-rachel-lee',                                   //  4 lists
};

/**
 * The shared shell, by CSS class. The extractor punches these subtrees out of
 * each page body and leaves a marker in their place, so one nav and one footer
 * serve every page.
 *
 * Verified across 21 fetched pages spanning home, static, /clinics/*, both
 * collection landing pages, all six templates and both secondary locales:
 * exactly one `header.section_header` and exactly one `div.footer` per page,
 * both DIRECT children of <body>. The nav is NOT nested inside the hero on
 * this site — but it is punched out in place regardless, never sliced at an
 * offset, so that stays true if a redesign moves it.
 *
 * CLASS MATCHING IS A LIVE HAZARD HERE. The home page carries 18 other class
 * tokens that begin with "footer" — footer_column, footer-contact-area,
 * footer_grid, footer-widgets, footer-link-area and so on. A `\b`-based regex
 * treats "-" and "_" as word boundaries and matches every one of them, which
 * is how a previous migration produced a 184-byte "shared footer" containing
 * only a logo while the real footer stayed duplicated in every page fragment —
 * and it RENDERED CORRECTLY, so nothing failed. migration-scripts/lib/html.mjs
 * splits the class attribute on whitespace and compares tokens exactly, which
 * is the only form that is safe. Do not "simplify" it to a regex.
 *
 * Three pages legitimately have NO shell at all — /staff, /reports/fees and
 * /reports/services render standalone, with no nav and no footer. The
 * extractor must tolerate a slot that matches nothing on those pages rather
 * than treating it as a failed extraction.
 */
export const SHELL = {
  nav: { tag: 'header', cls: 'section_header' },
  footer: { tag: 'div', cls: 'footer' },
};

/**
 * Deliberately NOT carried across, with the evidence for each. Kept in code
 * because "we decided not to port that" is exactly the knowledge that
 * evaporates, and the next person's instinct on finding /test/local missing is
 * that the migration lost it.
 *
 * Nothing reads this; it is the record. Anything here that was PUBLIC and
 * indexed would need an entry in redirects.config.mjs instead — none of these
 * were: every one is either gated, a draft, or a collection template.
 */
export const DROPPED = {
  // Password-gated (HTTP 401). Internal build-time scaffolding.
  gated: [
    '/admin/modals',        // 🔵 Admin Modals
    '/style-guide/home',
    '/style-guide/zh-only',
    '/test/auto',
    '/test/book',
    '/test/book2',
    '/test/clinics',
    '/test/depthmap',
    '/test/en-only',
    '/test/ko-only',
    '/test/local',
  ],
  // Webflow's own password prompt for the above. Nothing to gate once they go.
  passwordPage: ['/401'],
  // draft: true in the Webflow page list, so never published.
  drafts: [
    '/about-copy',
    '/care1',
    '/change-log',
    '/contact-us-copy',
    '/easy-claim',       // also 301s on the live site
    '/enrol-test',
    '/fees2',
    '/home-copy',
    '/licenses',
    '/pricing-plan',
    '/script',
    '/services-2',
    '/style-guide',
  ],
  // Collection templates with no live detail route — their collections render
  // only inside lists on other pages. These are NOT missing content: the
  // documents still migrate, they just have no URL of their own.
  // Webflow's manifest.json names only templates that HAVE a detail route, so
  // these are precisely the ones a migration driven off the manifest loses.
  templatesWithNoRoute: [
    '/alerts',   // Alerts         2 items
    '/faqs',     // FAQs          15 items  (the /faqs PAGE is ported above)
    '/loc',      // Locations      2 items  (/loc/ponsonby 301s to /parking)
    '/modals',   // Modals        12 items
    '/photos',   // Photos         8 items  (the /photos PAGE is ported above)
    '/reviews',  // Reviews       89 items  (the /reviews PAGE is ported above)
    // Publishable templates that nonetheless render no detail URL anywhere in
    // the sitemap and are linked from nowhere on the site.
    '/eligibility',    // Eligibilities 10 items
    '/service-items',  // Service Items  8 items
    '/treatments',     // Treatments     7 items
  ],
  // A category of exactly one: the Clinics template's detail route IS
  // published, and every one of its eight URLs answers 301 onto the static
  // /clinics/* pages. So it is neither a live template nor an unrouted one,
  // and it is the single page in the API list that no other bucket here fits.
  // Its eight redirects are in redirects.config.mjs; its 8 documents still
  // migrate, because they feed clinic cards across the site.
  templateRoutedButRedirected: ['/clinic'],
  // /staff is NOT dropped — it is a separate workstream. See STAFF_APP.

  // The zh and ko locale subtrees — 329 live, indexed URLs. Phase 2, by
  // decision 1 above. This is the one entry in DROPPED that WAS public and
  // indexed, and it is deliberately not in redirects.config.mjs: a 301 from
  // every /zh/* and /ko/* URL to its en equivalent is a phase-2 decision, not
  // a migration default.
  locales: ['/zh/*', '/ko/*'],
};

/**
 * `/staff` IS AN APPLICATION, NOT A PAGE. SEPARATE WORKSTREAM.
 *
 * It is absent from PAGES and absent from DROPPED, because it is neither
 * ported nor abandoned: it has to be reverse-engineered and then given a
 * hosting decision of its own. Recorded here so it cannot fall between the two
 * lists, which is exactly what would have happened — it reads as just another
 * unlisted static page, and it was in the port until this was looked at.
 *
 * WHAT IT ACTUALLY IS (read off the live page, 2026-11-16):
 *
 *   - A username + password form POSTing to an **n8n webhook** at
 *     `sygnal-n8n-clone-u1282.vm.elestio.app/webhook/<uuid>`. So authentication
 *     is a self-hosted n8n workflow on an Elestio VM, not Webflow and not
 *     anything in this repo. The webhook id is in the live markup, i.e. public.
 *   - An IP check via `api.ipify.org`. The page's own copy says "It can only be
 *     accessed from our private network", so there is network-level gating
 *     logic somewhere beyond the form.
 *   - **Application logic loaded from CodePen** —
 *     `codepen.io/memetican/pen/KwPGpbj/<hash>.js`. That is the part most
 *     likely to be lost: it is not in this repo, not in Webflow, and not in
 *     version control anywhere. Capture it before anything is decommissioned.
 *   - MailerLite (`static.mailerlite.com`) and the Timely booking widget.
 *   - Copy reading "LOG IN AGAIN to change your status", implying a staff
 *     status/roster toggle rather than a plain gate.
 *
 * It renders with NO nav and NO footer, which is consistent with it being an
 * app shell that happens to live on the marketing site's domain.
 *
 * OPEN QUESTIONS, none of which this migration should answer unilaterally:
 *
 *   1. Where does it get hosted? It does not have to stay on this domain, and
 *      an on-demand route in the ported Worker is only one of the options.
 *   2. Does the n8n workflow survive as-is, and who owns that VM?
 *   3. The CodePen script must be pulled into source control regardless of the
 *      hosting answer. It is the single point of unrecoverable loss here.
 *   4. What is the actual security model? A public webhook id plus a
 *      client-side IP lookup is not one, so "it can only be accessed from our
 *      private network" needs verifying rather than inheriting.
 *
 * Until (1) is answered, /staff is simply not part of the ported surface: no
 * route, no entry in the sitemap, no redirect.
 */
export const STAFF_APP = {
  path: '/staff',
  webflowPageTitle: 'Staff Login',
  authEndpoint: 'https://sygnal-n8n-clone-u1282.vm.elestio.app/webhook/',
  logicHostedAt: 'https://codepen.io/memetican/pen/KwPGpbj',
  status: 'needs reverse-engineering and a hosting decision',
};
