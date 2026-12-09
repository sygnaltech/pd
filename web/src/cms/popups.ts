/**
 * Pop-ups, served by Sygnal Studio and shown by this embed.
 *
 * THIS IS A DELIBERATE DEPARTURE FROM THE LIVE SITE.
 *
 * On Webflow the pop-ups were a CMS collection, Modals, rendered into every
 * page and shown by a library script. Those documents came across to Sanity
 * and nothing reads them: a static site would need a rebuild and a deploy to
 * put up a closure notice, which is exactly the thing a pop-up is for.
 *
 * So the pop-ups live in Studio's Popups app instead, and the page asks Studio
 * which one to show WHEN IT LOADS. Switching one on, or editing it, reaches
 * visitors within about a minute with no build.
 *
 * ── WHAT STUDIO DECIDES, AND WHAT THIS DECIDES ────────────────────────────
 *
 * Studio decides everything about WHICH pop-ups are eligible: the on/off
 * toggle, the page path, the date window (by its own clock, never the
 * visitor's), and the priority order. The endpoint returns only pop-ups that
 * pass all of those, already in order, with the body rendered to HTML.
 *
 * This script decides one thing: which of those the visitor HAS ALREADY
 * CLOSED. It shows the first one they have not, and only ever one per page
 * view.
 *
 * ── WHAT "ALREADY CLOSED" MEANS ───────────────────────────────────────────
 *
 * Closing a pop-up — the X, the backdrop, Escape, or following one of its
 * buttons — records the time and the pop-up's `updated_at` in localStorage,
 * under its id. Studio's three behaviours are then:
 *
 *   once     not shown again
 *   always   shown on every matching page view; nothing is recorded
 *   days     shown again once that many days have passed
 *
 * A POP-UP EDITED SINCE THE VISITOR CLOSED IT COUNTS AS NEW, for `once` and
 * `days` alike. This practice re-uses a pop-up for each new closure: the same
 * one is given new dates and new wording. Keyed on the id alone, everybody who
 * closed the last notice would never see the next. The price is that fixing a
 * typo in a live pop-up shows it once more to people who had closed it.
 *
 * Where localStorage is unavailable nothing can be remembered, and the pop-up
 * shows on every page view. That is the safe direction for a closure notice.
 *
 * ── FAILURE IS SILENT ─────────────────────────────────────────────────────
 *
 * No key configured, Studio unreachable, a response that is not the expected
 * shape: no pop-up, no error on the page. A pop-up is never worth breaking a
 * page for.
 *
 * ── THE BODY IS STUDIO'S HTML, INSERTED AS HTML ───────────────────────────
 *
 * `content_html` is the Markdown written in Studio, rendered there. It is
 * first-party content from an account only the practice's own editors can
 * write to, the same trust the rest of the page's CMS content has.
 *
 * ── WHERE IT GOES ─────────────────────────────────────────────────────────
 *
 * On every page that has the site's nav. The two standalone report pages have
 * no shell and get no pop-up; see BaseLayout. It sits above the search
 * overlay (src/cms/search-overlay.ts) and shares its backdrop colour.
 *
 * ── THE PANEL IS WEBFLOW'S MODAL, BY ITS OWN NUMBERS ──────────────────────
 *
 * From 768px up the panel is the Webflow modal's dimensions, read out of the
 * ported stylesheet's `.modal*` rules: 650px wide, 10px corners, the image a
 * 40% column on the left, the content padded 20/30/40/40 and capped at 80svh.
 * The body carries Webflow's own `modal_rtb` class and the buttons
 * `modal_button`, so headings, lists, quotes and buttons take the original
 * rules straight from the stylesheet rather than a copy of them here.
 *
 * Three departures. The top padding is 32px, not 20: at 20 the heading sat
 * tight against the panel's edge. The right padding is 44px, not 30, to clear
 * the close button in the panel's corner, which is a bare X with no fill. On
 * opening, focus goes to the panel and not to the X, so the X shows no focus
 * ring until somebody tabs to it. Below 768px, where the X lies over the
 * image, it is white with a shadow so it reads on any photograph. And
 * below 768px the
 * image goes above the text and the headings are smaller: the Webflow rules
 * have no narrow layout of their own, only a fixed 650px width.
 *
 * THE WEBFLOW MODAL LIBRARY IS STILL LOADED by head-custom.html, AND IT IS
 * STILL IN USE. The nav's Modals list is empty and shows nothing, but pages
 * carry modals of their own that the library opens: /enrol/start has a notice
 * on a timer and an eligibility modal opened from a link. Those are part of
 * the ported page, not pop-ups, and Studio knows nothing of them. On a page
 * that has one, it and a Studio pop-up can both open.
 */
import project from '../lib/project';

const CLOSE_ICON =
  `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" viewBox="0 0 24 24">` +
  `<path fill="currentColor" d="M19 6.41L17.59 5L12 10.59L6.41 5L5 6.41L10.59 12L5 17.59L6.41 19L12 13.41L17.59 19L19 17.59L13.41 12z"></path></svg>`;

const STYLE =
  `<style>` +
  `.spop{position:fixed;inset:0;z-index:10001;display:flex;justify-content:center;align-items:center;` +
  `padding:16px;background-color:#074b7ecc;cursor:pointer}` +
  `.spop[hidden],.spop [hidden]{display:none!important}` +
  `.spop_panel{position:relative;display:flex;flex-direction:column;width:100%;max-width:440px;max-height:100%;` +
  `overflow:hidden;border-radius:10px;background-color:var(--white);cursor:auto;box-shadow:1px 0 18px #0003}` +
  `.spop_close{position:absolute;top:8px;right:8px;z-index:1;width:32px;height:32px;padding:6px;border:0;` +
  `border-radius:8px;background-color:transparent;color:var(--white);line-height:0;cursor:pointer;` +
  `filter:drop-shadow(0 0 2px #000c)}` +
  `.spop_plain .spop_close{color:var(--heading-black);filter:none}` +
  `.spop_plain .spop_close:hover{color:var(--primary-color)}` +
  `.spop_close:focus,.spop_panel:focus{outline:none}` +
  `.spop_close:focus-visible{outline:2px solid var(--primary-color);outline-offset:1px}` +
  `.spop_close svg{display:block;width:20px;height:20px}` +
  `.spop_side{flex:none;position:relative;height:180px}` +
  `.spop_plain .spop_side{display:none}` +
  `.spop_image{position:absolute;inset:0;display:block;width:100%;height:100%;object-fit:cover}` +
  `.spop_body{flex:1;min-height:0;overflow-y:auto;padding:20px 20px 28px;color:var(--heading-black)}` +
  `.spop_plain .spop_body{padding-top:48px}` +
  `.spop_content>:first-child{margin-top:0}` +
  `.spop_content.modal_rtb h1{font-size:30px;line-height:1.15}` +
  `.spop_content.modal_rtb h2{font-size:24px;line-height:1.2}` +
  `.spop_buttons{display:flex;flex-wrap:wrap;gap:10px;margin-top:10px}` +
  `.spop_buttons .modal_button{text-align:center}` +
  `@media screen and (min-width:768px){` +
  `.spop{padding:25px}` +
  `.spop_panel{flex-direction:row;max-width:650px;max-height:80svh}` +
  `.spop_close{color:var(--heading-black);filter:none}` +
  `.spop_close:hover{color:var(--primary-color)}` +
  `.spop_side{width:40%;height:auto}` +
  `.spop_body{display:flex;flex-direction:column;justify-content:space-between;padding:32px 44px 40px 40px}` +
  `.spop_plain .spop_body{padding-top:32px}` +
  `.spop_content.modal_rtb h1{font-size:42px;line-height:2.6rem}` +
  `.spop_content.modal_rtb h2{font-size:32px;line-height:2rem}}` +
  `</style>`;

const MARKUP =
  `<div class="spop" hidden>` +
  `<div class="spop_panel" role="dialog" aria-modal="true" aria-label="Notice" tabindex="-1">` +
  `<button type="button" class="spop_close" aria-label="Close">${CLOSE_ICON}</button>` +
  `<div class="spop_side"><img class="spop_image" alt="" hidden/></div>` +
  `<div class="spop_body"><div class="spop_content modal_rtb w-richtext"></div>` +
  `<div class="spop_buttons" hidden></div></div>` +
  `</div></div>`;

const script = (endpoint: string): string =>
  `<script>(function(){` +
  `var o=document.querySelector('.spop');if(!o||!window.fetch)return;` +
  `var panel=o.querySelector('.spop_panel'),close=o.querySelector('.spop_close'),` +
  `image=o.querySelector('.spop_image'),content=o.querySelector('.spop_content'),` +
  `buttons=o.querySelector('.spop_buttons');` +
  `var current=null,before=null;` +
  `function seen(p){` +
  `var mode=p.behavior&&p.behavior.mode;if(mode==='always')return false;` +
  `var rec;try{rec=JSON.parse(localStorage.getItem('spop:'+p.id));}catch(e){return false;}` +
  `if(!rec||rec.v!==p.updated_at)return false;` +
  `if(mode==='days')return Date.now()-rec.at<(p.behavior.days||7)*864e5;` +
  `return true;}` +
  `function remember(){` +
  `if(!current||(current.behavior&&current.behavior.mode==='always'))return;` +
  `try{localStorage.setItem('spop:'+current.id,JSON.stringify({at:Date.now(),v:current.updated_at}));}catch(e){}}` +
  `function hide(){if(o.hidden)return;remember();o.hidden=true;document.documentElement.style.overflow='';` +
  `if(before&&before.focus)before.focus();}` +
  `function show(p){current=p;` +
  `content.innerHTML=p.content_html||'';` +
  `if(p.image&&p.image.url){image.src=p.image.url;image.alt=p.image.alt||'';image.hidden=false;` +
  `panel.classList.remove('spop_plain');}` +
  `else{image.hidden=true;panel.classList.add('spop_plain');}` +
  `buttons.textContent='';` +
  `(p.buttons||[]).forEach(function(b,i){if(!b||!b.url)return;` +
  `var a=document.createElement('a');a.className='modal_button w-button';a.href=b.url;` +
  `a.textContent=b.label||b.url;a.addEventListener('click',remember);buttons.appendChild(a);});` +
  `buttons.hidden=!buttons.children.length;` +
  `before=document.activeElement;o.hidden=false;` +
  `document.documentElement.style.overflow='hidden';panel.focus();}` +
  `close.addEventListener('click',hide);` +
  `o.addEventListener('click',function(e){if(e.target===o)hide();});` +
  `document.addEventListener('keydown',function(e){if(e.key==='Escape')hide();});` +
  `fetch(${JSON.stringify(endpoint)}+encodeURIComponent(location.pathname))` +
  `.then(function(r){return r.ok?r.json():null;})` +
  `.then(function(d){var list=d&&d.popups;if(!list||!list.length)return;` +
  `for(var i=0;i<list.length;i++){if(list[i]&&list[i].id&&!seen(list[i])){show(list[i]);return;}}})` +
  `.catch(function(){});` +
  `})();</` +
  `script>`;

/** The pop-up embed, or nothing when Studio is not configured for this site. */
export function popupsEmbed(): string {
  const origin = project.studio?.origin?.replace(/\/+$/, '');
  const key = project.studio?.popupsKey;
  if (!origin || !key) return '';
  const endpoint = `${origin}/api/popups/serve?key=${encodeURIComponent(key)}&path=`;
  return `${MARKUP}${STYLE}${script(endpoint)}`;
}
