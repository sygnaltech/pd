/**
 * /partners/<slug> — the Partners collection template.
 */
import { img, rich, type Doc, type Store } from '../lib/cms';
import { Tpl } from '../lib/tpl';
import { featuredPhotos } from './lists';
import { head, template, type Bound } from './shared';

export const BASE = '/partners';

export function renderPartner(doc: Doc, cms: Store): Bound {
  const src = template('tpl-partners');
  const path = `${BASE}/${doc.slug.current}`;
  const t = new Tpl('tpl-partners', src.main);

  t.image(t.one('img.image-5'), img(doc.bannerImage));
  t.html(t.one('.rtb-white.w-richtext'), rich(doc.text));

  featuredPhotos(t, t.one('.feature-images .w-dyn-list'), cms, 'oldest');

  t.current(path);

  return {
    path,
    main: t.toString(),
    // The page shows the Banner Image; the share image is the CTA Image.
    headExtra: head(src.head, src.samplePath, path, img(doc.ctaImage)),
    title: `${doc.name} | Ponsonby Doctors`,
    description: `Auckland's Ponsonby Doctors accepts payment by ${doc.name} for all of our services.`,
  };
}
