/**
 * The clinics, read out of markup the site already ships.
 *
 * NOTHING ABOUT A CLINIC IS WRITTEN DOWN IN THIS REPO'S CODE. Wherever the
 * build needs the clinics — the /services tiles, the mobile search overlay —
 * it reads them from the two places Webflow rendered them:
 *
 *   nav.html         the "Our Clinics" dropdown — which clinics exist, what
 *                    each is called, its icon and its URL
 *   main.home.html   the home page's clinic bar — each clinic's colour
 *
 * The order they come back in is the nav's, and is not the order they are
 * shown in: every list built from them is sorted afterwards by the Clinic
 * documents' Order; see src/cms/clinic-order.ts.
 *
 * So a clinic added to the nav appears everywhere, and a renamed one is renamed
 * everywhere. A clinic the bar does not carry has no colour of its own and
 * takes the site's primary colour, which is what its icon sits on in the nav.
 *
 * `name` is the markup's own text, entities and all: it is written back into
 * HTML and must not be decoded on the way through.
 *
 * Both patterns throw when they stop matching, because a re-extract that
 * reworded either list would otherwise ship an empty one with nothing failing.
 */

export interface Clinic {
  href: string;
  icon: string;
  /** HTML text, still entity-encoded. */
  name: string;
  /** A CSS colour value. */
  colour: string;
}

const NAV_CLINIC =
  /<a hf-lsd-link="ignore" href="(\/clinics\/[^"]+)" class="nav_dropdown-link tight w-inline-block"><div class="div-block-23"><div class="div-block-24"><img src="([^"]+)"[^>]*\/><\/div><div>([^<]+)<\/div>/g;

const BAR_COLOUR =
  /<a href="(\/clinics\/[^"]+)" class="w-inline-block"><div class="clinic-item-wrapper"><div style="background-color:(#[0-9a-fA-F]{3,8})"/g;

export function readClinics(nav: string, home: string): Clinic[] {
  const colours = new Map<string, string>();
  for (const [, href, colour] of home.matchAll(BAR_COLOUR)) colours.set(href, colour);
  if (colours.size === 0) {
    throw new Error('main.home.html: the clinic bar was not found');
  }

  const clinics = [...nav.matchAll(NAV_CLINIC)].map(([, href, icon, name]) => ({
    href,
    icon,
    name,
    colour: colours.get(href) ?? 'var(--primary-color)',
  }));
  if (clinics.length === 0) {
    throw new Error('nav.html: no clinics were found in the "Our Clinics" dropdown');
  }
  return clinics;
}
