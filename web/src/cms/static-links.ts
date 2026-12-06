/**
 * Fill in the service-card links Webflow left as `#` on the ported STATIC pages.
 *
 * Seven of the eight /clinics/* pages carry a Services collection list whose
 * cards were bound to nothing in Webflow, so the frozen markup has
 * `<a href="#" class="service-item">` and a click goes nowhere. (The cosmetic
 * clinic and /services were bound, and already hold `/services/<slug>`.) The
 * card carries no slug, only the service's name, so the link is resolved from
 * that name against the dataset.
 *
 * A name that matches no service, or more than one, STOPS THE BUILD rather
 * than leaving the card dead or pointing it at the wrong service — the same
 * rule as src/lib/tpl.ts. Renaming a service in Sanity without updating the
 * frozen card is exactly the case that should be loud.
 */
import type { Store } from '../lib/cms';
import { Tpl } from '../lib/tpl';

/** Cheap pre-check so pages without these cards never touch the dataset. */
export const hasDeadServiceCards = (html: string): boolean =>
  /<a href="#" class="service-item[ "]/.test(html);

export function linkServiceCards(slug: string, html: string, cms: Store): string {
  const t = new Tpl(slug, html);
  const byName = new Map<string, string[]>();
  for (const s of cms.of('service')) {
    const key = s.name.trim();
    byName.set(key, [...(byName.get(key) ?? []), s.slug.current]);
  }

  for (const card of t.all('.w-dyn-item a.service-item[href="#"]')) {
    const name = t.one('h3.service-title', card).textContent?.trim() ?? '';
    const slugs = byName.get(name) ?? [];
    if (slugs.length !== 1) {
      throw new Error(
        `page "${slug}": service card "${name}" matches ${slugs.length} services by name — ` +
          'rename the card in src/html or the service in Sanity so exactly one matches',
      );
    }
    t.attr(card, 'href', `/services/${slugs[0]}`);
  }
  return t.toString();
}
