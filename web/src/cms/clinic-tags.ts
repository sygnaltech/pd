/**
 * The row of filter tabs above a clinic page's service cards.
 *
 * THIS IS A DELIBERATE DEPARTURE FROM THE LIVE SITE.
 *
 * A clinic's services can be tagged in Sanity (`serviceTag`, see NATIVE in
 * schema/model.mjs). Where a clinic has tags in use, its page gets a row of
 * tabs: "All services" first and selected, then one tab per tag. Picking a tab
 * shows the cards carrying that tag and hides the rest.
 *
 * ── WHEN THERE IS A ROW, AND WHEN THERE IS NOT ────────────────────────────
 *
 * No tags is the default, and a clinic without any is left exactly as it was.
 * The row appears once a clinic has AT LEAST ONE TAG ON AT LEAST ONE OF THE
 * CARDS ON ITS PAGE. A tag nothing carries gets no tab — it would be a tab
 * that empties the list — and a clinic whose tags are all unused gets no row.
 *
 * ── MANY TO MANY ──────────────────────────────────────────────────────────
 *
 * A service may carry several tags and a tag several services, so a card
 * appears under every tab it is tagged for. This is why the Webflow filter is
 * not reused: it compares one value on the card with one value on the button
 * (docs/clinic-category-filtering.hd). Each card's list item here carries all
 * of its tag ids in `data-tags`, and the row's own script tests membership.
 *
 * ON THE ONE PAGE WEBFLOW GAVE A FILTER ROW — the Cosmetic clinic, filtering
 * by category — the tag row REPLACES it once that clinic has tags, so a page
 * never shows two rows. Until then Webflow's row is left in place and working.
 *
 * ── A TAG BELONGS TO ONE CLINIC ───────────────────────────────────────────
 *
 * A page's tabs are its OWN clinic's tags and no others. The Studio's picker
 * only offers a service the tags of its own clinic, so that is also every tag
 * a service of this clinic can carry.
 *
 * A CARD CAN STILL CARRY ANOTHER CLINIC'S TAGS. Moving a service to another
 * clinic does not clear the tags it had, and those belong to the clinic it
 * left. They mean nothing on this page, so they are ignored here: such a card
 * shows under "All services" and under no tab until it is retagged.
 *
 * ── ORDER OF OPERATIONS ───────────────────────────────────────────────────
 *
 * Runs AFTER the cards are built from the clinic's services, in
 * src/cms/clinic-page.ts. Every card is already this clinic's and already
 * linked, and a card is tied to its Service by that link.
 *
 * THE SCRIPT LOOKS THE CARDS UP ON EACH CLICK, NOT WHEN IT STARTS. It sits
 * inside the row, and the row is above the list, so when the browser runs it
 * the cards have not been parsed yet. Collecting them up front collected
 * nothing: the tabs changed colour and filtered no cards at all, which is how
 * the first version shipped.
 *
 * ── THE SELECTED TAB IS IN THE ADDRESS ────────────────────────────────────
 *
 * Each tag tab has a fragment, `#<the tag's name as a slug>`, derived from the
 * tag's name at build time (`tagSlug`). Picking a tab writes its fragment into
 * the address; "All services" clears it. A page opened with a tab's fragment
 * opens on that tab, so a copied address or an ad's landing URL carries the
 * filter with it. A fragment that is no tab's is ignored.
 *
 * The address is rewritten with `history.replaceState`, not `location.hash`:
 * clicking through tabs must not fill the back button with filter states, and
 * must not scroll. `hashchange` is still listened for, which is what makes a
 * link to a fragment from the same page work.
 *
 * THE FRAGMENT IS APPLIED ONCE THE DOCUMENT HAS PARSED, for the same reason
 * the cards are looked up late: when this script runs they do not exist yet.
 *
 * RENAMING A TAG CHANGES ITS FRAGMENT, and links carrying the old one open on
 * "All services". Two tags on one page whose names make the same slug fail
 * the build, because one of them could never be linked to.
 *
 * The buttons reuse the Cosmetic page's own button classes, which every clinic
 * page's stylesheet already carries. They are `div`s there too; `role`,
 * `tabindex` and the key handler are what make them operable from a keyboard.
 */
import { bySeq, type Doc, type Store } from '../lib/cms';
import { escapeAttr, escapeHtml } from '../lib/portable';
import { Tpl } from '../lib/tpl';

const STYLE =
  `<style>` +
  `[data-tag-filter] .div-2{cursor:pointer}` +
  `[data-tag-filter] .div-2[data-tag-current="true"] .div,` +
  `[data-tag-filter] .div-2[data-tag-current="true"] .div:hover` +
  `{background-color:#0B5A94;border-color:#0B5A94;color:#ffffff}` +
  `</style>`;

const SCRIPT =
  `<script>(function(){` +
  `var group=document.currentScript.closest('[data-tag-filter]');` +
  `var tabs=[].slice.call(group.querySelectorAll('[data-tag]'));` +
  `function pick(tab){` +
  `var tag=tab.getAttribute('data-tag');` +
  `var cards=[].slice.call(document.querySelectorAll('[data-tags]'));` +
  `tabs.forEach(function(t){var on=t===tab;` +
  `t.setAttribute('data-tag-current',on?'true':'');t.setAttribute('aria-pressed',on?'true':'false');});` +
  `cards.forEach(function(c){` +
  `var has=(' '+c.getAttribute('data-tags')+' ').indexOf(' '+tag+' ')!==-1;` +
  `c.style.display=!tag||has?'':'none';});` +
  `}` +
  `function choose(tab){` +
  `pick(tab);` +
  `var slug=tab.getAttribute('data-tag-slug');` +
  `try{history.replaceState(null,'',slug?'#'+slug:location.pathname+location.search);}catch(e){}` +
  `}` +
  `function fromHash(){` +
  `var hash=location.hash.slice(1);` +
  `try{hash=decodeURIComponent(hash);}catch(e){}` +
  `hash=hash.toLowerCase();` +
  `if(!hash){pick(tabs[0]);return;}` +
  `var match=tabs.filter(function(t){return t.getAttribute('data-tag-slug')===hash;})[0];` +
  `if(match)pick(match);` +
  `}` +
  `tabs.forEach(function(tab){` +
  `tab.addEventListener('click',function(){choose(tab);});` +
  `tab.addEventListener('keydown',function(e){` +
  `if(e.key==='Enter'||e.key===' '){e.preventDefault();choose(tab);}});` +
  `});` +
  `window.addEventListener('hashchange',fromHash);` +
  `if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',fromHash);` +
  `else fromHash();` +
  `})();</` +
  `script>`;

/** A tag's name as the fragment that selects its tab: lower case, hyphenated. */
export const tagSlug = (name: string): string =>
  name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const tab = (id: string, slug: string, label: string, current: boolean): string =>
  `<div class="div-2" role="button" tabindex="0" data-tag="${escapeAttr(id)}" ` +
  `data-tag-slug="${escapeAttr(slug)}" ` +
  `data-tag-current="${current ? 'true' : ''}" aria-pressed="${current ? 'true' : 'false'}">` +
  `<div class="div"><div>${escapeHtml(label)}</div></div></div>`;

export function tagClinicCards(slug: string, main: string, clinic: Doc, cms: Store): string {
  const tags = bySeq(cms.of('serviceTag').filter((t) => t.clinic?._ref === clinic._id));
  if (tags.length === 0) return main;
  const own = new Set(tags.map((t) => t._id));

  const byPath = new Map<string, Doc>(
    cms.of('service').map((s) => [`/services/${s.slug.current}`, s]),
  );

  const t = new Tpl(slug, main);
  const used = new Set<string>();

  for (const card of t.all('.services-area-2 a.service-item')) {
    const href = card.getAttribute('href') ?? '';
    const service = byPath.get(href);
    if (!service) {
      throw new Error(`${slug}: the service card linking to "${href}" matches no Service document`);
    }
    const ids: string[] = [];
    for (const tag of cms.list(service.tags)) {
      if (!own.has(tag._id)) continue;
      ids.push(tag._id);
      used.add(tag._id);
    }
    const item = card.closest('[role="listitem"]');
    if (!item) throw new Error(`${slug}: the service card "${href}" is not inside a list item`);
    item.setAttribute('data-tags', ids.join(' '));
  }

  const shown = tags.filter((tag) => used.has(tag._id));
  if (shown.length === 0) return main;

  const slugs = new Map<string, Doc>();
  for (const tag of shown) {
    const s = tagSlug(tag.name ?? '');
    if (!s) {
      throw new Error(`${slug}: the tag "${tag.name}" has no letters or digits to make a fragment from`);
    }
    const clash = slugs.get(s);
    if (clash) {
      throw new Error(
        `${slug}: the tags "${clash.name}" and "${tag.name}" both make the fragment "#${s}"; rename one`,
      );
    }
    slugs.set(s, tag);
  }

  const row =
    `<div class="filter-button-group" data-tag-filter=""><div class="div-4">` +
    tab('', '', 'All services', true) +
    [...slugs].map(([s, tag]) => tab(tag._id, s, tag.name, false)).join('') +
    `</div>${STYLE}${SCRIPT}</div>`;

  // Webflow's own category row, on the one page that has it.
  for (const old of t.document.querySelectorAll('.serices-section-title-area .filter-button-group')) {
    old.remove();
  }
  t.one('.serices-section-title-area h2.section-title').insertAdjacentHTML('afterend', row);

  return t.toString();
}
