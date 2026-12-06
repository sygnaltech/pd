/**
 * The service cards on the /clinics/* pages, linked to their service pages.
 *
 * THIS IS A DELIBERATE DEPARTURE FROM THE LIVE SITE, AND A FIX.
 *
 * On Webflow, seven of the eight clinic pages render every service card as
 * `<a href="#">` — the card's link was never bound to the service, so clicking
 * a card goes nowhere. Only the Cosmetic clinic page was wired up. The port is
 * verbatim, so it carried the fault across with the markup.
 *
 * The clinic pages are static ports whose card list is still a snapshot, and a
 * card carries no id — only its visible title. That title is the Service's
 * Name, so each card is matched to its Service document by name and given that
 * service's URL.
 *
 * A CARD THAT MATCHES NO SERVICE STOPS THE BUILD. Leaving it as `#` is how the
 * fault got here in the first place; a silent fallback would let a renamed
 * service quietly reintroduce it. The one page that already has links is used
 * as the control: a card whose existing link disagrees with the name match
 * also stops the build, which is what proves the matching rule is right.
 */
import type { Store } from '../lib/cms';
import { Tpl } from '../lib/tpl';

const squash = (s: string): string => s.replace(/\s+/g, ' ').trim();

export function linkClinicCards(slug: string, main: string, cms: Store): string {
  const t = new Tpl(slug, main);

  const byName = new Map<string, string[]>();
  for (const service of cms.of('service')) {
    const key = squash(service.name);
    byName.set(key, [...(byName.get(key) ?? []), `/services/${service.slug.current}`]);
  }

  const cards = t.all('.services-area-2 a.service-item');
  for (const card of cards) {
    const title = squash(t.one('h3.service-title', card).textContent ?? '');
    const matches = byName.get(title) ?? [];
    if (matches.length !== 1) {
      throw new Error(
        `${slug}: the service card "${title}" matches ${matches.length} Service documents by name — ` +
          `it cannot be linked. Check the Service's Name in Sanity.`,
      );
    }
    const existing = card.getAttribute('href');
    if (existing && existing !== '#' && existing !== matches[0]) {
      throw new Error(
        `${slug}: the card "${title}" already links to ${existing}, but its name matches ${matches[0]}`,
      );
    }
    card.setAttribute('href', matches[0]);
  }

  return t.toString();
}
