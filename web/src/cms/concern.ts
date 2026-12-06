/**
 * /concern/<slug> — the Concerns collection template.
 */
import { img, rich, type Doc, type Store } from '../lib/cms';
import { Tpl } from '../lib/tpl';
import { clinicBar, featuredPhotos, partnerLogos, relatedClinics } from './lists';
import { head, template, type Bound } from './shared';

export const BASE = '/concern';

export function renderConcern(doc: Doc, cms: Store): Bound {
  const src = template('tpl-concern');
  const path = `${BASE}/${doc.slug.current}`;
  const t = new Tpl('tpl-concern', src.main);

  t.text(t.one('h1.banner-title-text'), doc.name);
  t.html(t.one('article.promise-wrap .info-text.w-richtext'), rich(doc.text));

  // The tiles here link nowhere on the live site (`#`); only the look is used.
  relatedClinics(t, t.one('.div-block-22 .w-dyn-list'), cms.list(doc.clinics), () => '#');

  // Related services, in the order the editor listed them. The block that
  // holds them is hidden outright when there are none.
  const serviceList = t.all('.concerns-grid .w-dyn-list', 2)[1];
  const serviceBlock = t.one('.div-block-22').nextElementSibling;
  if (!serviceBlock?.contains(serviceList)) {
    throw new Error('template "tpl-concern": the related-services block has moved');
  }
  t.show(serviceBlock, doc.services?.length);
  t.list(
    serviceList,
    cms.list(doc.services),
    (item, service) => {
      const [image, learn, book] = t.all('a', 3, item);
      t.attr(image, 'style', `background-image:url("${img(service.hero) ?? ''}")`);
      t.attr(learn, 'href', `/services/${service.slug.current}`);
      // The site's booking script reads the Timely category from this attribute.
      t.attr(book, 'pd-book', service.timelyCategoryId ?? '');
      t.text(t.one('h2.author-single-title', item), service.name);
    },
    { empty: '' },
  );

  partnerLogos(t, t.one('.section_cta .w-dyn-list'), cms);
  featuredPhotos(t, t.one('.feature-images .w-dyn-list'), cms, 'newest');
  clinicBar(t, t.one('.section-clinics .w-dyn-list'), cms);

  t.current(path);

  return {
    path,
    main: t.toString(),
    // Webflow has no SEO binding on this template: every concern page shares
    // one title, with no description and no share image.
    headExtra: head(src.head, src.samplePath, path, null),
    title: 'Ponsonby Doctors',
    social: false,
  };
}
