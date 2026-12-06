/**
 * /services/<slug> — the Services collection template.
 *
 * By far the most conditional template on the site: a service is booked
 * through one of four mechanisms, and Webflow keeps the markup for all four on
 * every page and hides the three that do not apply. Each `show()` below is a
 * rule read off the 56 live pages — which field decides whether a block is
 * hidden was measured, not assumed, and every rule held on all 56. `npm run
 * verify:cms` holds them there.
 *
 * NOTE THE TWO RULES THAT LOOK LIKE ONE. The booking button near the top of
 * the page shows when the service has a Timely CATEGORY ID; the same button
 * lower down shows when the Booking Type is "Timely". They agree on every
 * service but one, and Webflow really does test different fields.
 */
import { bySeq, img, rich, type Doc, type Store } from '../lib/cms';
import { Tpl, type El } from '../lib/tpl';
import { clinicBar, featuredPhotos, partnerLogos } from './lists';
import { head, template, type Bound } from './shared';

export const BASE = '/services';

/** Webflow's lightbox reads its slides from a JSON script inside the link. */
function lightbox(t: Tpl, link: El, items: unknown[], group: string): void {
  const script = t.one('script.w-json', link);
  // `<` is escaped as Webflow escapes it, which also keeps a `</script>` in
  // embedded player markup from ending the element early.
  script.textContent = JSON.stringify({ items, group }, null, 2).replace(/</g, '\\u003c');
}

const imageSlide = (url: string) => ({ url, type: 'image', alt: '' });

function videoSlide(video: { url?: string; html?: string; width?: number; height?: number; thumbnailUrl?: string }) {
  return {
    url: video.url,
    originalUrl: video.url,
    width: video.width,
    height: video.height,
    thumbnailUrl: video.thumbnailUrl,
    html: video.html,
    type: 'video',
    alt: '',
  };
}

/** A Timely "book" button: the site's booking script reads these attributes. */
function timelyButton(t: Tpl, a: El, categoryId: string | undefined, name: string, serviceId?: string): void {
  if (serviceId !== undefined) t.attr(a, 'serviceid', serviceId);
  t.attr(a, 'categoryid', categoryId ?? '');
  t.attr(a, 'categoryname', name);
}

/** A link to an outside booking page opens in a new tab; an unset one is `#`. */
function externalLink(t: Tpl, a: El, url: string | undefined): void {
  t.attr(a, 'href', url ?? '#');
  t.attr(a, 'target', url ? '_blank' : null);
}

/**
 * A price row nested under a service item. The first item in the template has
 * no sub-items, so its nested list rendered empty and this markup is absent
 * from the pattern that item provides.
 */
const SUB_ITEM = {
  items: '<div role="list" class="w-dyn-items"></div>',
  item:
    '<div role="listitem" class="w-dyn-item"><div class="price-variant-note"></div>' +
    '<div class="div-block-12"><div class="div-block-14">' +
    '<a href="#" serviceid="" timely="book" categoryid="" categoryname="" class="button-small w-button">BOOK Now</a>' +
    '</div><div class="div-block-13"><div class="text-block-5">$</div>' +
    '<div class="text-block-5"></div></div></div></div>',
  empty: '',
};

function videoBlock(t: Tpl, block: El, doc: Doc): void {
  const video = typeof doc.video === 'string' ? { url: doc.video } : doc.video;
  t.show(block, video?.url);
  const link = t.one('a.w-lightbox', block);
  t.empty(link, !video?.url);
  lightbox(t, link, video?.url ? [videoSlide(video)] : [], '');
}

export function renderService(doc: Doc, cms: Store): Bound {
  const src = template('tpl-services');
  const path = `${BASE}/${doc.slug.current}`;
  const t = new Tpl('tpl-services', src.main);

  const category = cms.get(doc.category);
  const clinic = cms.get(doc.clinic);
  const hero = img(doc.hero);
  const photos: { asset?: { _ref: string } }[] = doc.photos ?? [];
  const isTimely = doc.bookingType === 'Timely';
  const isSbm = doc.bookingType === 'SimplyBookMe';
  const isSpecial = doc.bookingType === 'Special';

  // ── Banner ────────────────────────────────────────────────────────────────
  t.text(t.one('.banner-area-title h1.sub-title-text'), category?.name);
  // Webflow does not flag THIS heading as bound-empty when Full Name is blank,
  // although it does flag the same field in a list. Matched, not corrected.
  t.text(t.one('h1.banner-title-text'), doc.fullName).classList.remove('w-dyn-bind-empty');

  const grid = t.one('.section_service .promise-grid');
  const [left, article] = [...grid.children] as El[];
  if (left.tagName !== 'DIV' || article.tagName !== 'ARTICLE') {
    throw new Error('template "tpl-services": the two-column grid has changed shape');
  }

  // ── Left column, mobile: the booking buttons ──────────────────────────────
  const mobile = t.one('.mobile-only .booking-button-frame', left);
  const mTimely = t.one('.timely-booking-button-widget', mobile);
  t.show(mTimely, doc.timelyCategoryId);
  timelyButton(t, t.one('a.button-large', mTimely), doc.timelyCategoryId, doc.name);
  t.show(t.one('a.btn_booking-notes', mTimely), doc.specialBookingNote);

  const mSbm = t.one('.sbm-booking-button-widget', mobile);
  t.show(mSbm, isSbm);
  t.attr(t.one('data[attr="categoryId"]', mSbm), 'value', doc.simplyBookMeCategoryId ?? '');

  const mExternal = [...mobile.children].find((c) => c.matches('a.button-large')) as El | undefined;
  if (!mExternal) throw new Error('template "tpl-services": the external booking button is missing');
  t.show(mExternal, doc.externalBookingLink);
  externalLink(t, mExternal, doc.externalBookingLink);

  // The enquiry-form button. Its wrapper carries the JotForm popup class when
  // the service has a form, and is simply hidden when it does not.
  const mForm = [...mobile.children].find((c) => c.querySelector(':scope > .jotform-booking-button')) as
    | El
    | undefined;
  if (!mForm) throw new Error('template "tpl-services": the enquiry button wrapper is missing');
  if (doc.jotform) mForm.setAttribute('class', doc.jotformPopupClass ?? '');
  else mForm.setAttribute('class', 'w-condition-invisible');

  // ── Left column: the hero, which opens the photo lightbox ─────────────────
  const heroLink = t.one('.div-block-26 a.image-4', left);
  t.empty(heroLink, !hero);
  // With no hero Webflow still writes the attribute, empty.
  t.image(t.one('img.image-4', heroLink), hero, doc.name).setAttribute('src', hero ?? '');
  lightbox(t, heroLink, hero ? [imageSlide(hero)] : [], 'photos');
  t.show(t.one('.div-block-26 .pill-note', left), photos.length);

  // ── Left column, desktop: the booking widgets ─────────────────────────────
  const desktop = t.one('.desktop-only', left);
  const widget = t.one('.timely-booking-widget', desktop);
  t.show(widget, doc.timelyCategoryId);
  t.attr(
    t.one('iframe', widget),
    'src',
    `https://bookings.gettimely.com/ponsonbydoctors/bb/book?category=${doc.timelyCategoryId ?? ''}`,
  );
  t.show(t.one('.sbm-booking-widget', desktop), isSbm);
  t.show(t.one('.enquire-form', desktop), doc.jotform);
  const dNote = t.one('.booking-note_wrapper', desktop);
  t.show(dNote, doc.specialBookingNote);
  t.html(t.one('.info-text.w-richtext', dNote), rich(doc.specialBookingNote));

  // ── Right column: the service itself ──────────────────────────────────────
  t.image(t.one('.our-promise-item img.promise-icon', article), img(category?.icon));
  t.text(t.one('.our-promise-item h2.promise-content-title', article), doc.name);
  t.show(t.one('.note-111', article), clinic?.slug.current === 'urgent-care');
  t.show(t.one('.is-desktop-only a.btn_booking-notes', article), doc.specialBookingNote);
  t.show(t.one('a.btn_booking-notes.blue', article), doc.postTreatmentCare);

  const children = [...article.children] as El[];
  const direct = (selector: string, n = 0): El => {
    const found = children.filter((c) => c.matches(selector));
    if (!found[n]) throw new Error(`template "tpl-services": article child "${selector}"[${n}] is missing`);
    return found[n];
  };

  videoBlock(t, direct('.div-block-17'), doc);

  // The article's own rich-text children, in template order: the body, then
  // the special booking form text after the booking buttons.
  t.html(direct('.info-text.w-richtext', 0), rich(doc.text));
  t.html(direct('.info-text.w-richtext', 1), rich(doc.specialBookingForm));

  // Pricing: a fixed heading and the bound table, hidden together.
  const pricing = children.find(
    (c) => c.tagName === 'DIV' && c.querySelectorAll(':scope > .info-text.w-richtext').length === 2,
  );
  if (!pricing) throw new Error('template "tpl-services": the pricing block is missing');
  t.show(pricing, doc.pricing);
  t.html(t.all(':scope > .info-text.w-richtext', 2, pricing)[1], rich(doc.pricing));

  t.html(t.one('.mandatory-text', direct('.c-mandatory')), rich(doc.mandatoryStatement));

  const notes = direct('.booking-note_wrapper');
  t.show(notes, doc.specialBookingNote);
  t.html(t.one('.info-text.w-richtext', notes), rich(doc.specialBookingNote));

  const frame = direct('.booking-button-frame');
  const aTimely = t.one('.timely-booking-button-widget', frame);
  t.show(aTimely, isTimely);
  timelyButton(t, t.one('a.button-large', aTimely), doc.timelyCategoryId, doc.name);
  t.attr(t.one('data[attr="categoryId"]', aTimely), 'value', doc.timelyCategoryId ?? '');
  const aSbm = t.one('.sbm-booking-button-widget', frame);
  t.show(aSbm, isSbm);
  t.attr(t.one('data[attr="categoryId"]', aSbm), 'value', doc.simplyBookMeCategoryId ?? '');
  const aExternal = [...frame.children].find((c) => c.matches('a.button-large')) as El | undefined;
  if (!aExternal) throw new Error('template "tpl-services": the special booking button is missing');
  t.show(aExternal, isSpecial);
  externalLink(t, aExternal, doc.externalBookingLink);

  const disclaimer = direct('.info-text-disclaimer');
  t.html(disclaimer, rich(doc.disclaimer));
  t.show(disclaimer, doc.disclaimer);

  // ── Partner logos ─────────────────────────────────────────────────────────
  partnerLogos(t, t.one('.section_cta .w-dyn-list'), cms);

  // ── Post-treatment care ───────────────────────────────────────────────────
  const care = t.one('.section_care');
  t.show(care, doc.postTreatmentCare);
  t.image(t.one('img.promise-icon', care), img(category?.icon));
  videoBlock(t, t.one('.div-block-17', care), doc);
  t.html(t.one('article > .info-text.w-richtext', care), rich(doc.postTreatmentCare));
  t.html(t.one('.mandatory-text', care), rich(doc.mandatoryStatement));
  const careDisclaimer = t.one('.info-text-disclaimer', care);
  t.html(careDisclaimer, rich(doc.disclaimer));
  t.show(careDisclaimer, doc.disclaimer);

  // ── Service items: the priced options, with their sub-items ───────────────
  const [itemsSection, photosSection] = t.all('section.section_service-items', 2);
  t.image(t.one('img.promise-icon', itemsSection), img(category?.icon));
  t.text(t.one('h2.promise-content-title', itemsSection), doc.name);
  t.html(t.one(':scope > .w-container > .w-richtext', itemsSection), rich(doc.serviceItemTemplate));

  const items = bySeq(
    cms.of('serviceItem').filter((i) => i.service?._ref === doc._id && !i.parent),
  );
  t.list(
    t.one(':scope > .w-container > .w-dyn-list', itemsSection),
    items,
    (el, item) => {
      t.attr(el, 'wfu-layout-target', item.layoutGroup ?? '');
      t.text(t.one('.text-block-4', el), item.name);
      t.html(t.one('.rtb-service-item', el), rich(item.text));
      const row = t.one('.service-item_wrapper > .div-block-12', el);
      timelyButton(t, t.one('a.button-small', row), item.timelyCategoryId, item.name, item.timelyServiceId ?? '');
      t.text(t.all('.text-block-5', 2, row)[1], item.price);

      t.list(
        t.one('.service-item_wrapper > .w-dyn-list', el),
        cms.list(item.subItems),
        (subEl, sub) => {
          t.text(t.one('.price-variant-note', subEl), sub.subItemDisplayText);
          timelyButton(t, t.one('a.button-small', subEl), sub.timelyCategoryId, sub.name, sub.timelyServiceId ?? '');
          t.text(t.all('.text-block-5', 2, subEl)[1], sub.price);
        },
        SUB_ITEM,
      );
    },
    { empty: '<div class="w-dyn-empty"><div>No items found.</div></div>' },
  );

  // ── Photos: a multi-image list, with Webflow's item template beside it ────
  t.show(photosSection, photos.length);
  const gallery = t.one('.w-dyn-list', photosSection);
  const urls = photos.map((p) => img(p)).filter((u): u is string => Boolean(u));
  const photoItem = (url: string | undefined): string =>
    `<div role="listitem" class="w-dyn-item w-dyn-repeater-item">` +
    `<a href="#" class="w-inline-block${url ? '' : ' w-dyn-bind-empty'} w-lightbox">` +
    `<img${url ? ` src="${url}"` : ''} loading="lazy" alt="" class="thumbnail-image${url ? '' : ' w-dyn-bind-empty'}"/>` +
    `<script type="application/json" class="w-json">${JSON.stringify(
      { items: url ? [imageSlide(url)] : [], group: 'photos' },
      null,
      2,
    )}</script></a></div>`;
  t.one('script[type="text/x-wf-template"]', gallery).textContent = encodeURIComponent(photoItem(urls[0]));
  const galleryItems = t.one('.w-dyn-items', gallery);
  galleryItems.innerHTML = urls.map(photoItem).join('');
  galleryItems.classList.toggle('w-dyn-hide', urls.length === 0);
  t.one('.w-dyn-empty', gallery).classList.toggle('w-dyn-hide', urls.length > 0);

  // ── Shared footers ────────────────────────────────────────────────────────
  featuredPhotos(t, t.one('.feature-images .w-dyn-list'), cms, 'oldest');
  clinicBar(t, t.one('.section-clinics .w-dyn-list'), cms);

  const card = t.one('a.internal_article-card');
  t.attr(card, 'href', path);
  t.attr(
    t.one('.internal_article-card-image', card),
    'style',
    hero ? `background-image:url("${hero}")` : 'background-image:none',
  );
  t.text(t.one('.internal_article-card-title', card), doc.name);

  t.current(path);

  // ── Head: the booking ids the site's script reads on load ─────────────────
  const data =
    `window.data = {\n` +
    `    "timely_categoryId": "${doc.timelyCategoryId ?? ''}",\n` +
    `    "timely_productId": "${doc.timelyServiceId ?? ''}",\n` +
    `\t\t"sbm_categoryId": "${doc.simplyBookMeCategoryId ?? ''}"\n}`;
  const headExtra = head(src.head, src.samplePath, path, hero);
  if (!/window\.data = \{[\s\S]*?\}/.test(headExtra)) {
    throw new Error('template "tpl-services": the head has no window.data script to rebind');
  }

  return {
    path,
    main: t.toString(),
    headExtra: headExtra.replace(/window\.data = \{[\s\S]*?\}/, data),
    title: `${doc.fullName ?? ''} | Ponsonby Doctors`,
    description: doc.metaDescription ?? '',
  };
}
