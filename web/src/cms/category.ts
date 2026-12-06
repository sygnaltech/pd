/**
 * /category/<slug> — the Categories collection template.
 */
import { byFeaturedThenSeq, created, img, type Doc, type Store } from '../lib/cms';
import { Tpl } from '../lib/tpl';
import { articleCards, featuredPhotos } from './lists';
import { head, template, type Bound } from './shared';

export const BASE = '/category';

/**
 * The services list's item markup.
 *
 * The template was extracted from a category with NO services, and Webflow
 * omits an empty list's items entirely, so the pattern is absent from the
 * fragment. This is the item as the live site renders it on every category
 * that has services; `npm run verify:cms` holds it to that.
 */
const SERVICE_ITEM = {
  items: '<div role="list" class="w-dyn-items"></div>',
  item:
    '<div role="listitem" class="w-dyn-item"><div class="div-block-2">' +
    '<h4 class="service-title-3"></h4><div class="simple-link-2">' +
    '<a href="#" class="simple-readmore-link-2">+  LEARN more</a>' +
    '<div class="simple-link-underline-2"></div></div></div></div>',
  empty: '<div class="w-dyn-empty"><div>No items found.</div></div>',
};

export function renderCategory(doc: Doc, cms: Store): Bound {
  const src = template('tpl-category');
  const path = `${BASE}/${doc.slug.current}`;
  const t = new Tpl('tpl-category', src.main);

  t.text(t.one('h1.banner-title-text'), doc.name);
  t.image(t.one('img.services_icon'), img(doc.icon));
  t.text(t.one('h3.category-title-2'), doc.name);

  const services = byFeaturedThenSeq(
    cms.of('service').filter((s) => s.category?._ref === doc._id),
  );
  t.list(
    t.one('.services-section .w-dyn-list'),
    services,
    (item, service) => {
      // Bound to Full Name, which a few services leave empty — the live site
      // renders those as an untitled row, and so does this.
      t.text(t.one('h4.service-title-3', item), service.fullName);
      t.attr(t.one('a.simple-readmore-link-2', item), 'href', `/services/${service.slug.current}`);
    },
    SERVICE_ITEM,
  );

  const articles = cms
    .of('article')
    .filter((a) => a.category?._ref === doc._id)
    .sort((a, b) => created(b).localeCompare(created(a)));
  articleCards(t, t.one('.article-section .w-dyn-list'), cms, articles);

  featuredPhotos(t, t.one('.feature-images .w-dyn-list'), cms, 'newest');

  t.current(path);

  return {
    path,
    main: t.toString(),
    headExtra: head(src.head, src.samplePath, path, img(doc.hero)),
    title: `${doc.name} | Ponsonby Doctors`,
    description: doc.brief ?? '',
  };
}
