/**
 * /services as a page of clinic tiles.
 *
 * THIS IS A DELIBERATE DEPARTURE FROM THE LIVE SITE.
 *
 * On Webflow /services is a filterable, paginated list of every service: a
 * name search, a category selector and seven pages of cards. Here the page
 * lists the clinics instead, one tile each, and a tile goes to that clinic's
 * own page — which is where its services are listed.
 *
 * Done at build time rather than in `main.services.html` so the fragment stays
 * the verbatim Webflow body and a re-extract cannot undo it. Everything outside
 * the one section is untouched: the banner, the partner strip, the footer.
 *
 * NOTHING ABOUT A CLINIC IS WRITTEN DOWN HERE. Both sources are markup the site
 * already ships:
 *
 *   nav.html         the "Our Clinics" dropdown — which clinics exist, in what
 *                    order, what each is called, its icon and its URL
 *   main.home.html   the home page's clinic bar — each clinic's colour
 *
 * So a clinic added to the nav appears here, and a renamed one is renamed here.
 * A clinic the bar does not carry has no colour of its own and takes the site's
 * primary colour, which is what its icon sits on in the nav.
 *
 * THE TILE IS THE SERVICE CARD, class for class (`collection-item`,
 * `service-item`, `service-icon`, `service-title`, `simple-link`), so its
 * border, radius, hover lift and type are the stylesheet's own. The category
 * pill is dropped because a clinic has none. The style block only widens the
 * list into the space the filter column held, puts four tiles on a row at
 * desktop width so the clinics fill whole rows, and makes the tiles of a row
 * one height. The icon's offset is pinned with that: the stylesheet sets it as
 * a percentage of the card's height, so cards of different heights — a
 * one-line name beside a three-line one — carried their icons at different
 * levels.
 *
 * Every pattern throws when it stops matching, because a re-extract that
 * reworded the section would otherwise ship the old service list — or an empty
 * section — with nothing failing.
 */

const NAV_CLINIC =
  /<a hf-lsd-link="ignore" href="(\/clinics\/[^"]+)" class="nav_dropdown-link tight w-inline-block"><div class="div-block-23"><div class="div-block-24"><img src="([^"]+)"[^>]*\/><\/div><div>([^<]+)<\/div>/g;

const BAR_COLOUR =
  /<a href="(\/clinics\/[^"]+)" class="w-inline-block"><div class="clinic-item-wrapper"><div style="background-color:(#[0-9a-fA-F]{3,8})"/g;

/** The whole services-area-wrapper, up to the closers of its container and section. */
const SERVICES_AREA =
  /<div class="services-area-wrapper">[\s\S]*?(?=<\/div><\/div><div class="section_cta">)/;

const SECTION_TITLE = '<h2 class="section-title">Our Services</h2>';
const CLINICS_TITLE = '<h2 class="section-title">Our Clinics</h2>';

const TILES_STYLE =
  `<style>` +
  `.services-area.is-clinics{width:100%}` +
  `.services-area.is-clinics .collection-item{display:flex}` +
  `.services-area.is-clinics .service-item{flex:1}` +
  `.services-area.is-clinics .service-icon{top:-32px}` +
  `@media screen and (min-width:992px){.services-area.is-clinics .collection-item{width:25%}}` +
  `</style>`;

export function clinicTiles(main: string, nav: string, home: string): string {
  const colours = new Map<string, string>();
  for (const [, href, colour] of home.matchAll(BAR_COLOUR)) colours.set(href, colour);
  if (colours.size === 0) {
    throw new Error('main.home.html: the clinic bar was not found');
  }

  const tiles = [...nav.matchAll(NAV_CLINIC)].map(([, href, icon, name]) => {
    const colour = colours.get(href) ?? 'var(--primary-color)';
    return (
      `<div role="listitem" class="collection-item w-dyn-item">` +
      `<a href="${href}" class="service-item w-inline-block">` +
      `<div class="service-icon" style="background-color:${colour}">` +
      `<img alt="" loading="lazy" src="${icon}" class="services_icon"/></div>` +
      `<div class="service-link"><h3 class="service-title">${name}</h3></div>` +
      `<div class="simple-link"><div class="simple-readmore-link">+  LEARN more</div>` +
      `<div class="simple-link-underline"></div></div>` +
      `</a></div>`
    );
  });
  if (tiles.length === 0) {
    throw new Error('nav.html: no clinics were found in the "Our Clinics" dropdown');
  }

  if (!SERVICES_AREA.test(main)) {
    throw new Error('main.services.html: the services-area-wrapper section was not found');
  }
  if (!main.includes(SECTION_TITLE)) {
    throw new Error('main.services.html: the "Our Services" section title was not found');
  }

  return main
    .replace(SECTION_TITLE, CLINICS_TITLE)
    .replace(
      SERVICES_AREA,
      () =>
        `<div class="services-area-wrapper"><div class="services-area is-clinics">` +
        `<div class="w-dyn-list"><div role="list" class="services-collection-list w-dyn-items">` +
        tiles.join('') +
        `</div></div></div></div>${TILES_STYLE}`,
    );
}
