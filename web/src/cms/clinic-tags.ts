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
 * A CARD CAN CARRY ANOTHER CLINIC'S TAGS, AND THAT IS NOT AN ERROR. The cards
 * on a clinic page are Webflow's list, which is not "the services whose clinic
 * is this one": the General Health page shows the STI, urgent care and
 * immigration services, each of which belongs to another clinic and is tagged
 * there. Those tags mean nothing on this page, so they are ignored here. Such
 * a card shows under "All services" and under no tab.
 *
 * ── ORDER OF OPERATIONS ───────────────────────────────────────────────────
 *
 * Runs AFTER `linkClinicCards`. A card is tied to its Service by the link that
 * step gave it, so the name-matching rule lives in one place.
 *
 * THE SCRIPT LOOKS THE CARDS UP ON EACH CLICK, NOT WHEN IT STARTS. It sits
 * inside the row, and the row is above the list, so when the browser runs it
 * the cards have not been parsed yet. Collecting them up front collected
 * nothing: the tabs changed colour and filtered no cards at all, which is how
 * the first version shipped.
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
  `tabs.forEach(function(tab){` +
  `tab.addEventListener('click',function(){pick(tab);});` +
  `tab.addEventListener('keydown',function(e){` +
  `if(e.key==='Enter'||e.key===' '){e.preventDefault();pick(tab);}});` +
  `});` +
  `})();</` +
  `script>`;

const tab = (id: string, label: string, current: boolean): string =>
  `<div class="div-2" role="button" tabindex="0" data-tag="${escapeAttr(id)}" ` +
  `data-tag-current="${current ? 'true' : ''}" aria-pressed="${current ? 'true' : 'false'}">` +
  `<div class="div"><div>${escapeHtml(label)}</div></div></div>`;

export function tagClinicCards(slug: string, main: string, cms: Store): string {
  const clinicSlug = slug.replace(/^clinics__/, '');
  const clinic = cms.of('clinic').find((c) => c.slug?.current === clinicSlug);
  if (!clinic) {
    throw new Error(`${slug}: no Clinic document has the slug "${clinicSlug}"`);
  }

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

  const row =
    `<div class="filter-button-group" data-tag-filter=""><div class="div-4">` +
    tab('', 'All services', true) +
    shown.map((tag) => tab(tag._id, tag.name, false)).join('') +
    `</div>${STYLE}${SCRIPT}</div>`;

  // Webflow's own category row, on the one page that has it.
  for (const old of t.document.querySelectorAll('.serices-section-title-area .filter-button-group')) {
    old.remove();
  }
  t.one('.serices-section-title-area h2.section-title').insertAdjacentHTML('afterend', row);

  return t.toString();
}
