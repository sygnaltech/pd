/**
 * The /clinics/* pages, built from Sanity.
 *
 * THIS IS A DELIBERATE DEPARTURE FROM THE LIVE SITE.
 *
 * On Webflow each clinic page was a static page with its own hand-picked list
 * of service cards, and the port carried both across as a snapshot. Moving a
 * service to another clinic in Sanity changed no page, and a clinic emptied of
 * its services kept its page and its old cards.
 *
 * So neither the set of pages nor their cards is read from the snapshot any
 * more:
 *
 *   WHICH PAGES EXIST   one per Clinic document that has at least one Service.
 *                       A clinic with no services has no page, no entry in the
 *                       sitemap, and no link in the nav or the clinic bars.
 *   THE CARDS           every Service whose clinic is this one, in site order.
 *                       Nothing else, whatever the snapshot listed.
 *
 * ── THE SHELL IS STILL THE PORTED MARKUP ──────────────────────────────────
 *
 * Everything around the cards — hero, clinic bar, feature strip — is the
 * clinic's own ported fragment, `main.clinics__<slug>.html`, left verbatim.
 * Several of them differ in ways no Clinic field describes: one has a
 * different hero component, one a credentials strip.
 *
 * A CLINIC WITH NO FRAGMENT OF ITS OWN — one created in the Studio after the
 * port — borrows another clinic's as a pattern (DEFAULT_SHELL) and has
 * everything that names that other clinic rebound: the colour, the hero
 * image, both headings, and which clinic bar item is current. Its hero image
 * is set inline from the Clinic's image, because the stylesheet only has a
 * hero class for the clinics Webflow knew about.
 *
 * ── A CARD IS A COPY OF ONE ALREADY IN THE FRAGMENT ───────────────────────
 *
 * The first card of the snapshot is kept as the pattern and every snapshot
 * card is then removed. Each service gets a copy with its link, title, clinic
 * and category rewritten, and its icon taken from the service's category,
 * which is where Webflow's cards get theirs.
 */
import manifest from '../data/pages.json';
import { bySeq, img, type Doc, type Store } from '../lib/cms';
import { escapeAttr } from '../lib/portable';
import { Tpl } from '../lib/tpl';
import { tagClinicCards } from './clinic-tags';
import type { Bound } from './shared';

/** The clinic whose fragment a clinic without one of its own is built from. */
const DEFAULT_SHELL = 'clinics__general';

const CLINIC_PATH = /^\/clinics\/([^/]+)$/;

const mains = import.meta.glob<string>('../html/main.clinics__*.html', {
  query: '?raw',
  import: 'default',
  eager: true,
});
const heads = import.meta.glob<string>('../html/head-extra.clinics__*.html', {
  query: '?raw',
  import: 'default',
  eager: true,
});

const servicesOf = (clinic: Doc, cms: Store): Doc[] =>
  bySeq(cms.of('service').filter((s) => s.clinic?._ref === clinic._id));

/** The clinics that have a page: those with at least one service. */
export function clinicsWithPages(cms: Store): Doc[] {
  return bySeq(cms.of('clinic')).filter((clinic) => {
    if (servicesOf(clinic, cms).length === 0) return false;
    if (!CLINIC_PATH.test(clinic.pagePath ?? '')) {
      throw new Error(
        `clinic "${clinic.name}": its page path must be /clinics/<slug>, and is "${clinic.pagePath}"`,
      );
    }
    return true;
  });
}

/** The page path's last segment, which is the route parameter. */
export const clinicParam = (clinic: Doc): string => CLINIC_PATH.exec(clinic.pagePath)![1];

/**
 * The manifest entry a clinic page is laid out with: its own where the port
 * has one, the default shell's otherwise.
 */
export function clinicManifestSlug(clinic: Doc): string {
  const own = `clinics__${clinicParam(clinic)}`;
  return own in manifest.pages ? own : DEFAULT_SHELL;
}

/** Rebind everything in the default shell that names the clinic it came from. */
function borrowShell(main: string, clinic: Doc): string {
  const t = new Tpl(`${DEFAULT_SHELL} as ${clinic.pagePath}`, main);

  // The three accent rules share one colour, which is the pattern clinic's.
  const style = t.all('.w-embed style')[0];
  const accent = /background-color:\s*([^;]+);/.exec(style.textContent ?? '')?.[1];
  if (!accent) {
    throw new Error(`${DEFAULT_SHELL}: the accent colour rule was not found in its style block`);
  }
  if (clinic.color) {
    style.textContent = (style.textContent ?? '').replaceAll(accent, () => clinic.color);
  }

  // The pattern's hero class carries its own photograph.
  const hero = t.one('.hero_section');
  hero.setAttribute('class', 'hero_section');
  const image = img(clinic.image);
  if (image) hero.setAttribute('style', `background-image:url("${image}")`);

  t.text(t.one('h2.banner-title-text'), clinic.name);
  t.text(
    t.nth('.serices-section-title-area h2.section-title span', 0, 2),
    clinic.shortName ?? clinic.name,
  );

  for (const link of t.all('.clinic-bar_list .clinic-item a')) {
    const current = link.getAttribute('href') === clinic.pagePath;
    link.classList.toggle('w--current', current);
    if (current) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }

  return t.toString();
}

/** Replace the snapshot's cards with this clinic's services. */
function bindCards(name: string, main: string, clinic: Doc, services: Doc[], cms: Store): string {
  const t = new Tpl(name, main);
  const list = t.one('.services-area-2 .services-collection-list');
  const snapshot = t.all('.collection-item', null, list);
  const pattern = snapshot[0].cloneNode(true) as (typeof snapshot)[number];
  for (const item of snapshot) item.remove();

  for (const service of services) {
    const item = pattern.cloneNode(true) as typeof pattern;
    const category = cms.get(service.category);
    t.one('a.service-item', item).setAttribute('href', `/services/${service.slug.current}`);
    t.one('.service-title', item).textContent = service.name;
    t.one('.clinic-name', item).textContent = clinic.shortName ?? clinic.name;
    t.one('.service-name', item).textContent = category?.name ?? '';
    const icon = img(category?.icon);
    if (icon) t.one('.service-icon img', item).setAttribute('src', icon);
    list.appendChild(item);
  }

  return t.toString();
}

export function renderClinic(clinic: Doc, cms: Store): Bound {
  const path: string = clinic.pagePath;
  const own = `clinics__${clinicParam(clinic)}`;
  const borrowed = mains[`../html/main.${own}.html`] === undefined;
  const shell = borrowed ? DEFAULT_SHELL : own;

  const fragment = mains[`../html/main.${shell}.html`];
  const head = heads[`../html/head-extra.${shell}.html`];
  const shellPath = (manifest.pages as Record<string, { path: string }>)[shell]?.path;
  if (fragment === undefined || head === undefined || !shellPath) {
    throw new Error(`clinic page ${path}: the fragments for "${shell}" are not extracted`);
  }

  const main = borrowed ? borrowShell(fragment, clinic) : fragment;
  const cards = bindCards(own, main, clinic, servicesOf(clinic, cms), cms);

  return {
    path,
    main: tagClinicCards(own, cards, clinic, cms),
    // The canonical link and the locale alternates each end in the page path.
    headExtra: head.split(`${shellPath}"`).join(`${escapeAttr(path)}"`),
    title: clinic.name,
    // Webflow gives the clinic pages no description and no Open Graph tags.
    social: false,
  };
}

/**
 * ── A CLINIC WITHOUT A PAGE IS NOT LINKED ─────────────────────────────────
 *
 * The nav's "Our Clinics" list, the clinic bar on most pages, the /services
 * tiles and the search overlay's clinic list are all the snapshot's list of
 * clinics. An item pointing at a clinic that no longer has a page is dropped
 * from each, over the whole assembled page.
 *
 * Only whole list items are removed: a link inside a sentence or a hero slide
 * is copy somebody wrote, and is left for a redirect to catch.
 */
const LIST_ITEM =
  /<div role="listitem" class="[^"]*\bw-dyn-item"><a\b[^>]*\bhref="(\/clinics\/[^"]+)"[^>]*>[\s\S]*?<\/a><\/div>/g;
const OVERLAY_ITEM =
  /<a href="(\/clinics\/[^"]+)" data-ms-match="[^"]*" class="msearch_clinic">[\s\S]*?<\/a>/g;

export function dropPagelessClinics(html: string, cms: Store): string {
  const live = new Set(clinicsWithPages(cms).map((c) => c.pagePath as string));
  const keep = (item: string, href: string): string => (live.has(href) ? item : '');
  return html.replace(LIST_ITEM, keep).replace(OVERLAY_ITEM, keep);
}
