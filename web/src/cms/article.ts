/**
 * /article/<slug> — the Articles collection template.
 */
import { created, img, rich, type Doc, type Store } from '../lib/cms';
import { Tpl } from '../lib/tpl';
import { clinicBar, relatedClinics } from './lists';
import { head, template, type Bound } from './shared';

export const BASE = '/article';

/**
 * The related-clinics list's item markup.
 *
 * The template's sample article has no related clinics, so Webflow rendered
 * the list empty and the item is absent from the fragment. This is the item as
 * the live site renders it. The hidden text block really does contain
 * Webflow's own default filler on the live site — it is an unbound, hidden
 * element — so it is reproduced rather than tidied.
 */
const RELATED_CLINIC = {
  items: '<div role="list" class="w-dyn-items"></div>',
  item:
    '<div role="listitem" class="clinic-item w-dyn-item">' +
    '<a href="#" class="link-block-3 w-inline-block"><div class="clinic-item-wrapper">' +
    '<div style="background-color:#000" class="category-item-icon">' +
    '<img loading="lazy" src="" alt="Counter Icon" class="category-bar-icon"/></div>' +
    '<h3 class="category-bar-title"></h3>' +
    '<div class="info-text-block hide">This is some text inside of a div block.</div>' +
    '</div></a></div>',
  empty: '<div class="w-dyn-empty"><div>No items found.</div></div>',
};

export function renderArticle(doc: Doc, cms: Store): Bound {
  const src = template('tpl-article');
  const path = `${BASE}/${doc.slug.current}`;
  const t = new Tpl('tpl-article', src.main);

  // No author: the byline and the separator after it are both hidden.
  const meta = t.one('.article-listing-meta.single-meta');
  t.show(t.one('.article-author', meta), doc.author);
  t.show(t.one('img.article-meta-separator', meta), doc.author);
  t.text(t.one('.article-author-name.article-single'), doc.author);
  // An ISO date: the site's own script formats it in the browser.
  t.text(t.one('.article-date-text.article-single-meta'), doc.date?.slice(0, 10));
  t.text(t.one('h1.banner-title-text'), doc.name);
  t.attr(
    t.one('.article-main-image'),
    'style',
    `background-image:url("${img(doc.mainImage) ?? ''}")`,
  );
  t.html(t.one('article .info-text.w-richtext'), rich(doc.body));

  // Related clinics, in the order the editor listed them.
  const clinics = cms.list(doc.relatedClinics);
  const clinicBlock = t.one('.div-block-22');
  t.show(clinicBlock, clinics.length);
  relatedClinics(
    t,
    t.one('.w-dyn-list', clinicBlock),
    clinics,
    // Webflow links the collection's own detail URL here, which 301s to the
    // static clinic page. Kept as the live site has it.
    (clinic) => `/clinic/${clinic.slug.current}`,
    RELATED_CLINIC,
  );

  // Related services, in the order the editor listed them.
  const services = cms.list(doc.relatedServices);
  const serviceList = t.all('.single-content-wrap .w-col-4 .w-dyn-list', 2)[1];
  t.list(serviceList, services, (item, service) => {
    const href = `/services/${service.slug.current}`;
    const [image, learn, book] = t.all('a', 3, item);
    t.attr(image, 'href', href);
    t.attr(image, 'style', `background-image:url("${img(service.hero) ?? ''}")`);
    t.attr(learn, 'href', href);
    t.attr(book, 'href', href);
    t.text(t.one('h2.author-single-title', item), service.name);
    t.text(t.one('.rel-service_description', item), service.fullName);
    // With no related services the live site renders the bare list wrapper.
  }, { empty: '' });

  clinicBar(t, t.one('.section-clinics .w-dyn-list'), cms);

  const card = t.one('a.internal_article-card');
  t.attr(card, 'href', path);
  t.attr(
    t.one('.internal_article-card-image', card),
    'style',
    `background-image:url("${img(doc.mainImage) ?? ''}")`,
  );
  t.text(t.one('.internal_article-card-title', card), doc.name);

  t.current(path);

  return {
    path,
    main: t.toString(),
    headExtra: head(src.head, src.samplePath, path, img(doc.mainImage)),
    title: `${doc.name} | Ponsonby Doctors`,
    description: doc.brief ?? '',
  };
}

/** Newest first, by when the article was created in Webflow. */
export const newestFirst = (articles: Doc[]): Doc[] =>
  [...articles].sort((a, b) => created(b).localeCompare(created(a)));
