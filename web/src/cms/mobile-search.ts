/**
 * Search on a phone: a button beside the hamburger, opening an overlay.
 *
 * THIS IS A DELIBERATE DEPARTURE FROM THE LIVE SITE.
 *
 * On Webflow the top bar's search box is the same at every width. Below 768px
 * — Webflow's mobile-landscape breakpoint — it is hidden here, and a search
 * button sits just left of the hamburger instead. It opens a full-screen
 * overlay holding the search box. Above 767px nothing changes.
 *
 * Done at build time rather than in `nav.html` so the fragment stays the
 * verbatim Webflow shell and a re-extract cannot undo it.
 *
 * ── WHAT THE OVERLAY SHOWS ────────────────────────────────────────────────
 *
 *   nothing typed   the clinics, one tap each, with their icons and colours
 *   something typed the services whose name or keywords contain it, plus any
 *                   clinic whose name does, and a "Search the site" row
 *   Enter, or that  /search?query=…, the site-wide search page
 *   row
 *
 * NEITHER LIST IS WRITTEN OUT HERE. The clinics come from src/cms/clinics.ts.
 * The services are the top bar's own autocomplete list, lifted as-is, so the
 * overlay finds exactly what the desktop box finds and matches on the same two
 * attributes. In the copy those attributes are renamed from `wfu-autocomplete-*`
 * to `data-ms-*`: the desktop box's script owns the `wfu-` names, and a second
 * set of them outside its container is not something it was written for.
 *
 * THE BOX IS NOT FOCUSED WHEN THE OVERLAY OPENS, on purpose. Focusing it raises
 * the on-screen keyboard, which covers the lower half of the clinic list — the
 * one-tap list is the point of the empty state. The font is 16px because iOS
 * zooms the page on focus for anything smaller.
 *
 * THE BUTTON FOLLOWS THE HAMBURGER IN THE MARKUP because both float right, and
 * the later of two right floats is the one that lands on the left.
 *
 * Every pattern throws when it stops matching, because a re-extract that
 * reworded the nav would otherwise ship a phone layout with no search at all —
 * the top bar's box hidden and nothing put in its place.
 */
import { readClinics } from './clinics';

const SEARCH_ITEM_ID = 'w-node-f520b5f5-238e-57ac-cd3c-746a23ebab04-73767b5e';

/** The top bar's own magnifier, so the button carries the site's icon. */
const SEARCH_ICON = new RegExp(
  `<div id="${SEARCH_ITEM_ID}" class="top-bar-contact-item v2"><div class="nav-icon w-embed">(<svg[\\s\\S]*?</svg>)</div>`,
);

const SERVICE_LIST = /<nav class="dropdown-list-3 w-dropdown-list">([\s\S]*?)<\/nav>/;

/** The list's last row, "Search the site", which the desktop script wires up itself. */
const SITE_SEARCH_ITEM = '<a wfu-autocomplete-item-action="search" href="#"';

const HAMBURGER =
  '<div class="nav_menu-mobile w-nav-button"><div class="nav_menu-mobile-icon w-icon-nav-menu"></div></div>';

const HEADER_CLOSE = /<\/header>\s*$/;

/** Material "close", the icon set the rest of the header's icons come from. */
const CLOSE_ICON =
  `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" viewBox="0 0 24 24">` +
  `<path fill="currentColor" d="M19 6.41L17.59 5L12 10.59L6.41 5L5 6.41L10.59 12L5 17.59L6.41 19L12 13.41L17.59 19L19 17.59L13.41 12z"></path></svg>`;

const STYLE =
  `<style>` +
  `.msearch_open{display:none}` +
  `.msearch_open,.msearch_close{flex:none;width:48px;height:48px;padding:12px;border:0;border-radius:15px;` +
  `background-color:var(--primary-color);color:var(--white);line-height:0;cursor:pointer}` +
  `.msearch_open svg,.msearch_close svg{display:block;width:24px;height:24px}` +
  `@media screen and (max-width:767px){` +
  `#${SEARCH_ITEM_ID}{display:none}` +
  `.msearch_open{display:block;float:right;margin-right:10px}}` +
  `.msearch{position:fixed;inset:0;z-index:10000;display:flex;flex-direction:column;` +
  `background-color:var(--light-background)}` +
  `.msearch[hidden],.msearch [hidden]{display:none!important}` +
  `.msearch_bar{display:flex;align-items:center;gap:10px;padding:16px 20px;border-bottom:1px solid #1414141c}` +
  `.msearch_form{flex:1;margin:0}` +
  `.msearch_input.w-input{height:48px;margin-bottom:0;font-size:16px}` +
  `.msearch_body{flex:1;overflow-y:auto;padding:20px 20px 32px}` +
  `.msearch_group .header_section-heading{margin-bottom:8px}` +
  `.msearch_group+.msearch_group{margin-top:20px}` +
  `.msearch_clinic{display:flex;align-items:center;gap:14px;padding:8px 0;color:var(--heading-black);` +
  `font-family:Poppins,sans-serif;font-size:17px;font-weight:500;text-decoration:none}` +
  `.msearch_clinic .category-item-icon{flex:none;width:48px;height:48px;margin:0}` +
  `.msearch_clinic .category-bar-icon{width:100%;height:100%;padding:9px}` +
  `.msearch .find_list-item{padding-left:0;padding-right:0;color:var(--heading-black)}` +
  `</style>`;

const SCRIPT =
  `<script>(function(){` +
  `var o=document.querySelector('.msearch'),open=document.querySelector('.msearch_open');` +
  `if(!o||!open)return;` +
  `var close=o.querySelector('.msearch_close'),input=o.querySelector('.msearch_input');` +
  `var clinics=o.querySelector('[data-ms-group="clinics"]'),services=o.querySelector('[data-ms-group="services"]');` +
  `var rows=[].slice.call(o.querySelectorAll('[data-ms-match]'));` +
  `function filter(){` +
  `var q=input.value.trim().toLowerCase(),inClinics=0,inServices=0;` +
  `rows.forEach(function(a){` +
  `var text=(a.getAttribute('data-ms-match')+' '+(a.getAttribute('data-ms-secondary')||'')).toLowerCase();` +
  `var hit=!q||text.indexOf(q)>-1,row=a.closest('[role="listitem"]')||a;` +
  `row.hidden=!hit;` +
  `if(hit){if(clinics.contains(a))inClinics++;else inServices++;}` +
  `});` +
  `clinics.hidden=!inClinics;` +
  `services.hidden=!q;` +
  `}` +
  `var site=o.querySelector('[data-ms-action="search"]');` +
  `if(site)site.addEventListener('click',function(e){e.preventDefault();input.form.submit();});` +
  `function show(){o.hidden=false;document.documentElement.style.overflow='hidden';close.focus();}` +
  `function hide(){o.hidden=true;document.documentElement.style.overflow='';input.value='';filter();open.focus();}` +
  `open.addEventListener('click',show);` +
  `close.addEventListener('click',hide);` +
  `input.addEventListener('input',filter);` +
  `document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!o.hidden)hide();});` +
  `})();</` +
  `script>`;

export function withMobileSearch(nav: string, home: string): string {
  const icon = SEARCH_ICON.exec(nav)?.[1];
  if (!icon) throw new Error('nav.html: the top bar search item was not found');

  const serviceList = SERVICE_LIST.exec(nav)?.[1];
  if (!serviceList || !serviceList.includes('wfu-autocomplete-item-match="')) {
    throw new Error('nav.html: the search autocomplete list was not found');
  }
  if (!nav.includes(HAMBURGER)) {
    throw new Error('nav.html: the mobile menu button was not found');
  }
  if (!HEADER_CLOSE.test(nav)) {
    throw new Error('nav.html: the closing </header> was not found');
  }

  // Longest attribute name first: each shorter one is a prefix of the last.
  const services = serviceList
    .replaceAll('wfu-autocomplete-item-match-secondary=', 'data-ms-secondary=')
    .replaceAll('wfu-autocomplete-item-match=', 'data-ms-match=')
    .replaceAll(' wfu-autocomplete-item-layout="flex"', '')
    .replaceAll(' wfu-autocomplete-item=""', '')
    .replace(SITE_SEARCH_ITEM, '<a data-ms-action="search" href="/search"');
  if (!services.includes('data-ms-action="search"')) {
    throw new Error('nav.html: the "Search the site" autocomplete item was not found');
  }

  const clinics = readClinics(nav, home)
    .map(
      ({ href, icon: clinicIcon, name, colour }) =>
        `<a href="${href}" data-ms-match="${name}" class="msearch_clinic">` +
        `<div class="category-item-icon" style="background-color:${colour}">` +
        `<img alt="" loading="lazy" src="${clinicIcon}" class="category-bar-icon"/></div>` +
        `<div>${name}</div></a>`,
    )
    .join('');

  const button =
    `<button type="button" class="msearch_open" aria-label="Search" aria-haspopup="dialog">` +
    `${icon}</button>`;

  const overlay =
    `<div class="msearch" role="dialog" aria-modal="true" aria-label="Search" hidden>` +
    `<div class="msearch_bar">` +
    `<form action="/search" method="get" role="search" class="msearch_form">` +
    `<input class="text-field-2 w-input msearch_input" type="search" name="query" maxlength="256" ` +
    `autocomplete="off" placeholder="Search services" aria-label="Search services"/>` +
    `</form>` +
    `<button type="button" class="msearch_close" aria-label="Close search">${CLOSE_ICON}</button>` +
    `</div>` +
    `<div class="msearch_body">` +
    `<div class="msearch_group" data-ms-group="clinics">` +
    `<h2 class="header_section-heading">Our Clinics</h2>${clinics}</div>` +
    `<div class="msearch_group" data-ms-group="services" hidden>` +
    `<h2 class="header_section-heading">Services</h2>${services}</div>` +
    `</div></div>`;

  return nav
    .replace(HAMBURGER, () => HAMBURGER + button)
    .replace(HEADER_CLOSE, () => `${overlay}${STYLE}${SCRIPT}</header>`);
}
