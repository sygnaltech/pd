/**
 * Clinic names follow Sanity.
 *
 * THIS IS A DELIBERATE DEPARTURE FROM THE LIVE SITE.
 *
 * A clinic's name is written into the ported markup in dozens of places — the
 * nav, the clinic bar on most pages, hero slides, the clinic's own banner, the
 * service cards — and all of it is Webflow's snapshot. Renaming a clinic in
 * Sanity changed none of it.
 *
 * So the build compares each clinic's snapshot names with the Clinic document
 * and, where they differ, swaps the snapshot's for Sanity's across the page.
 * Rename a clinic in the Studio and the next build carries the new name
 * everywhere, with nothing to edit here. No clinic name is written in this
 * file, and none should be.
 *
 * ── TWO NAMES PER CLINIC ──────────────────────────────────────────────────
 *
 *   name        the full one: the nav, hero and banner headings, page title
 *   shortName   the clinic bar, the label on a service card, and the clinic
 *               page's "<shortName> Services" heading
 *
 * The snapshot of each is read from where Webflow rendered it: the full name
 * from the nav's "Our Clinics" list, the short one from the home page's clinic
 * bar. A clinic is matched to its document by its page path.
 *
 * ── ONLY WHOLE LABELS ARE REPLACED ────────────────────────────────────────
 *
 * A name is swapped only where it is the ENTIRE text of an element or the
 * entire value of an attribute — `>name<` or `"name"`. Never inside a
 * sentence. Several short names are ordinary phrases that also turn up in body
 * copy and as category names, and those are not the clinic being named.
 *
 * A clinic whose names still match the snapshot costs nothing: no pattern is
 * built for it and the page passes through untouched.
 *
 * A clinic in the nav with no Clinic document stops the build, because that is
 * a page path changed in Sanity and a link in the nav that no longer matches.
 */
import type { Store } from '../lib/cms';
import { escapeHtml } from '../lib/portable';
import { readClinics } from './clinics';

export interface Rename {
  /** The snapshot's text, as it appears in markup: entity-encoded. */
  from: string;
  /** Sanity's text, entity-encoded for markup. */
  to: string;
  /** Sanity's text, plain — for a `<title>`, which Astro escapes itself. */
  toText: string;
}

const BAR_NAME =
  /<a href="(\/clinics\/[^"]+)" class="w-inline-block"><div class="clinic-item-wrapper"><div style="[^"]*" class="category-item-icon"><img[^>]*\/><\/div><h3 class="category-bar-title">([^<]+)<\/h3>/g;

export function clinicRenames(nav: string, home: string, cms: Store): Rename[] {
  const shortNames = new Map<string, string>();
  for (const [, href, name] of home.matchAll(BAR_NAME)) shortNames.set(href, name);

  const renames: Rename[] = [];
  const add = (from: string | undefined, toText: string | undefined): void => {
    if (!from || !toText) return;
    const to = escapeHtml(toText);
    if (to !== from) renames.push({ from, to, toText });
  };

  for (const { href, name } of readClinics(nav, home)) {
    const doc = cms.of('clinic').find((c) => c.pagePath === href);
    if (!doc) {
      throw new Error(`nav.html: the clinic at ${href} matches no Clinic document by page path`);
    }
    add(name, doc.name);
    add(shortNames.get(href), doc.shortName);
  }
  return renames;
}

/** Swap every whole-label occurrence in a page's markup. */
export function renameClinics(html: string, renames: Rename[]): string {
  let out = html;
  for (const { from, to } of renames) {
    // Function replacers: a `$` in a name must not be read as a pattern.
    out = out.replaceAll(`>${from}<`, () => `>${to}<`).replaceAll(`"${from}"`, () => `"${to}"`);
  }
  return out;
}

/** A page title that IS a clinic's snapshot name becomes Sanity's. */
export function renameTitle(title: string | undefined, renames: Rename[]): string | undefined {
  if (title === undefined) return title;
  const hit = renames.find((r) => r.from === escapeHtml(title));
  return hit ? hit.toText : title;
}
