/**
 * PER-SITE: Ponsonby Doctors.
 *
 * Permanent redirects, as `from -> to`.
 *
 * Every entry here is a URL that was live and indexed on the Webflow site and
 * is deliberately not being carried across as a page of its own.
 *
 * UNUSUALLY FOR THIS LIST, ALMOST NONE OF THESE ARE OUR DECISION. Every source
 * already answers 301 on the live Webflow site. They are reproduced here so the
 * behaviour survives the cut-over: drop them and URLs that work today start
 * answering 404 on the day the domain moves. The four whose TARGET differs from
 * Webflow's say so in their `why`.
 *
 * ONE ENTRY IS NEITHER: /enrol/start, the last in the array, is a page on
 * Webflow and goes to another site altogether. It is the only external target.
 *
 * A THIRD GROUP, added later, is linked from nowhere at all and came from
 * Webflow's own redirect table — see the last section of the array.
 *
 * THE FIRST ELEVEN WERE FOUND TWO DIFFERENT WAYS, AND NEITHER FINDS THE OTHER'S:
 *
 *   9  are listed in Webflow's own sitemap.xml — Webflow publishes redirect
 *      SOURCES as though they were pages, which is why the §1 arithmetic has
 *      to account for them separately.
 *
 *   2  are in neither the sitemap nor the page list, and were found only by
 *      status-checking all 164 distinct internal links in the fetched markup:
 *      /easy-claim and /loc/ponsonby. Both are linked FROM THE SHARED FOOTER
 *      or a ported page, so they arrive in the port verbatim and must keep
 *      working. Nothing about a sitemap diff or a page-list diff would have
 *      surfaced them.
 *
 * That second group is the reason this file cannot be derived from the sitemap.
 * Four of the eight /clinic/* sources are also linked from the live markup, so
 * these 301s are load-bearing for in-site navigation, not just for inbound
 * links and search results.
 *
 * Verified by reading the live `Location:` header on each, not by inferring
 * direction from a redirect-chasing crawl — the two /clinic vs /clinics and
 * birth-control vs sexual-health pairs are each other's mirror image and are
 * trivially easy to record backwards.
 *
 * ONE LIST, TWO CONSUMERS. `migration-scripts/gen-redirects.mjs` writes
 * `public/_redirects` from this (handled by Cloudflare's asset layer, so the
 * Worker is never invoked), and `src/middleware.ts` reads it directly as a
 * fallback for anything that does reach the Worker. This site HAS a Worker —
 * /search renders on demand — so the middleware half is live rather than
 * theoretical, and both halves must stay derived from this one array.
 *
 * `from` must be an absolute path with no query string and no trailing slash.
 * 301 is the only status used: these are permanent, and a 302 would tell
 * Google to keep the old URL in the index.
 */
/**
 * The practice's hosted enrolment form, on its patient-management system. The
 * /enrol/start redirect below and the "ENROL TODAY!" buttons on /enrol and
 * /casual (see web/src/cms/enrolment.ts) all read it from here.
 */
export const ENROL_FORM_URL =
  'https://akl001publicregistration.indici.nz/patientenrollmentform' +
  '?PracticeId=YdJokm4coZPP6UkAAbjbwQ%3D%3D&practiceID=YdJokm4coZPP6UkAAbjbwQ%3D%3D';

export const REDIRECTS = [
  // ── The Clinics collection's dead detail route (8) ───────────────────────
  // The eight clinics were re-built as static pages in a /clinics/ folder and
  // the Clinics collection's own detail route was 301'd onto them. The
  // collection still exists and still feeds cards elsewhere on the site; only
  // its detail URL is retired. Live Location: headers confirm /clinic/<slug>
  // is the SOURCE and /clinics/<slug> the TARGET.
  {
    from: '/clinic/corporate-health-clinic',
    to: '/clinics/general',
    why: 'Clinics collection detail route retired on Webflow; the Corporate Health clinic has since been folded into General Health.',
  },
  {
    from: '/clinics/corporate-health-clinic',
    to: '/clinics/general',
    why: 'Corporate Health clinic folded into General Health; it has no services, so it has no page.',
  },
  {
    from: '/clinic/cosmetic-clinic',
    to: '/clinics/cosmetic-clinic',
    why: 'Clinics collection detail route retired in favour of the static /clinics/ folder; already 301 on Webflow.',
  },
  {
    from: '/clinic/general',
    to: '/clinics/general',
    why: 'Clinics collection detail route retired in favour of the static /clinics/ folder; already 301 on Webflow.',
  },
  {
    from: '/clinic/immigration',
    to: '/clinics/general',
    why: 'Clinics collection detail route retired on Webflow; the Immigration clinic has since been folded into General Health.',
  },
  {
    from: '/clinics/immigration',
    to: '/clinics/general',
    why: 'Immigration clinic folded into General Health; it has no services, so it has no page.',
  },
  {
    from: '/clinic/sexual-health',
    to: '/clinics/general',
    why: 'Clinics collection detail route retired on Webflow; the Sexual Health clinic has since been folded into General Health.',
  },
  {
    from: '/clinics/sexual-health',
    to: '/clinics/general',
    why: 'Sexual Health clinic folded into General Health; it has no services, so it has no page.',
  },
  {
    from: '/clinic/skin',
    to: '/clinics/skin',
    why: 'Clinics collection detail route retired in favour of the static /clinics/ folder; already 301 on Webflow.',
  },
  {
    from: '/clinic/urgent-care',
    to: '/clinics/general',
    why: 'Clinics collection detail route retired on Webflow; the A&E Urgent Care clinic has since been folded into General Health.',
  },
  {
    from: '/clinics/urgent-care',
    to: '/clinics/general',
    why: 'A&E Urgent Care clinic folded into General Health; it has no services, so it has no page.',
  },
  {
    from: '/clinic/wellness',
    to: '/clinics/wellness',
    why: 'Clinics collection detail route retired in favour of the static /clinics/ folder; already 301 on Webflow.',
  },

  // ── A merged Category (1) ────────────────────────────────────────────────
  // Both slugs are in the live sitemap. /category/birth-control answers 301;
  // /category/sexual-health answers 200. So birth-control is the retired one,
  // and the Categories collection has 17 live detail pages, not 18.
  {
    from: '/category/birth-control',
    to: '/category/sexual-health',
    why: 'Birth Control category merged into Sexual Health; already 301 on Webflow. Only the target carries a document.',
  },

  // ── Linked from the port, absent from the sitemap (2) ────────────────────
  // Found by status-checking internal links, not by any page or sitemap diff.
  {
    from: '/easy-claim',
    to: '/partners/easy-claim',
    why:
      'Linked from the SHARED FOOTER, so it appears on every ported page. A /easy-claim ' +
      'draft page also exists in Webflow but is unpublished — the live behaviour is a ' +
      'redirect rule onto the Easy-Claim Partner document, which is a real page. The ' +
      'footer markup is ported verbatim and keeps pointing here, so this entry is what ' +
      'makes the footer link work.',
  },
  {
    from: '/loc/ponsonby',
    to: '/parking',
    why:
      'The Locations collection detail route, retired onto the static /parking page. ' +
      'The only surviving link to it is on a ported page. Locations still holds 2 ' +
      'documents feeding address blocks; only its detail URL is gone.',
  },
  {
    from: '/contact-us',
    to: '/contact',
    why:
      'A Webflow redirect rule that no static page links to, so the first link pass ' +
      'missed it. It is linked from CMS rich text (the Travel Vaccination service), ' +
      'which Webflow rewrites to /contact at render time and the CMS API does not. ' +
      'Found by `npm run links`; already a 301 on the live site.',
  },

  // ── Webflow redirect rules that nothing links to (18) ────────────────────
  // In neither the sitemap nor any ported markup, so no crawl could find them.
  // Taken from the site's own Webflow redirect table, and each source confirmed
  // as a live 301 by reading its `Location:` header.
  {
    from: '/review',
    to: '/reviews',
    why: 'Webflow redirect rule; already 301 on the live site.',
  },
  {
    from: '/login',
    to: '/365',
    why: 'Webflow redirect rule; already 301 on the live site.',
  },
  {
    from: '/casual.',
    to: '/casual',
    why: 'Webflow redirect rule catching a trailing-dot mistyping; already 301 on the live site.',
  },
  {
    from: '/contact/thank-you',
    to: '/contact/success',
    why: 'Webflow redirect rule; already 301 on the live site.',
  },
  {
    from: '/doctor/dr-foo',
    to: '/doctor/dr-jamie-foo',
    why: 'Doctor slug renamed; already 301 on the live site.',
  },
  {
    from: '/doctor/dr-lee',
    to: '/doctor/dr-rachel-lee',
    why: 'Doctor slug renamed; already 301 on the live site.',
  },
  {
    from: '/doctor/dr-hussin',
    to: '/doctor/dr-shafiq-hussin',
    why: 'Doctor slug renamed; already 301 on the live site.',
  },
  {
    from: '/services/laser-treatment-for-toenail-fungus',
    to: '/services/laser-nail-restoration',
    why: 'Service slug renamed; already 301 on the live site.',
  },
  {
    from: '/services/vaginal-rejuvination',
    to: '/services/vaginal-rejuvenation',
    why: 'Service slug spelling corrected; already 301 on the live site.',
  },
  {
    from: '/services/repeat-scripts',
    to: '/enrol',
    why: 'Service retired onto the enrol page; already 301 on the live site.',
  },
  {
    from: '/services/anti-wrinkle',
    to: '/services/dermal-filler',
    why: 'Service merged into Dermal Filler; already 301 on the live site.',
  },
  {
    from: '/services/botox',
    to: '/services/dermal-filler',
    why:
      'DIFFERS FROM WEBFLOW ON PURPOSE. Webflow sends this to /services/anti-wrinkle, ' +
      'which itself 301s to /services/dermal-filler. The two hops are collapsed into one.',
  },
  {
    from: '/services/massage',
    to: '/',
    why: 'Service retired; already 301 to the home page on the live site.',
  },
  {
    from: '/services/china-travel',
    to: '/',
    why: 'Service retired; already 301 to the home page on the live site.',
  },
  {
    from: '/services/covid-19-swabs',
    to: '/',
    why:
      'Service retired; already 301 to the home page on the live site. Webflow also ' +
      'lists this path with a booking query string as a separate rule; matching is ' +
      'on the path, so this one entry covers both.',
  },
  {
    from: '/services/zhong-guo-lu-xing-pcr-jian-ce',
    to: '/',
    why:
      'DIFFERS FROM WEBFLOW ON PURPOSE. Webflow sends this to the zh-locale China ' +
      'Travel service, which is outside phase-1 scope and will not exist. Sent to ' +
      'the home page, the same place the English China Travel service goes.',
  },
  {
    from: '/whooping-cough-test',
    to: '/article/whooping-cough',
    why:
      'DIFFERS FROM WEBFLOW ON PURPOSE. Webflow sends this to /whooping-cough, which ' +
      'answers 404 on the live site. The only whooping cough content is the article, ' +
      'so it is sent there instead of reproducing a redirect onto a 404.',
  },
  {
    from: '/services/whooping-cough-test',
    to: '/article/whooping-cough',
    why:
      'DIFFERS FROM WEBFLOW ON PURPOSE. Webflow sends this to /services/whooping-cough, ' +
      'which answers 404 on the live site. Sent to the article for the same reason ' +
      'as /whooping-cough-test.',
  },

  // ── Our own decision, and the only one that leaves the site (1) ──────────
  // NOT a Webflow redirect: /enrol/start is a live page there. Enrolment moved
  // to the practice's hosted form, and this catches anyone who still arrives
  // at the old page — from a bookmark, a search result, or the ported pages
  // that link to it.
  {
    from: '/enrol/start',
    to: ENROL_FORM_URL,
    why:
      'Enrolment moved to the hosted form. While this entry is here the ported ' +
      '/enrol/start page is not built, and the Sanity enrolment switch has nothing to act on.',
  },
];

export const STATUS = 301;

/**
 * NOT redirected, deliberately — recorded here because the instinct on finding
 * them missing is to add a 301, and that would be the wrong call to make
 * silently:
 *
 *   /zh/*, /ko/*   329 live, indexed URLs in the two secondary locales.
 *                  EN-only is a phase-1 scope decision (see pages.config.mjs),
 *                  and 301'ing a Korean page to its English equivalent is a
 *                  content decision for the client, not a migration default.
 *                  Left out until phase 2 settles it.
 *
 *   /404           Webflow answers HTTP **200** on /404, so it is a page and
 *                  not a status. It is ported as a page and excluded from the
 *                  sitemap explicitly — never by status check, which cannot
 *                  tell it from any other page.
 *
 *   /401           Webflow's password prompt. Dropped with the 11 gated pages
 *                  it fronted (see pages.config.mjs DROPPED), so there is
 *                  nothing left for it to do and nowhere sensible to send it.
 */

/** Map lookup for the Worker-side fallback. */
export const redirectFor = (pathname) => {
  const clean = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return REDIRECTS.find((r) => r.from === clean)?.to;
};
