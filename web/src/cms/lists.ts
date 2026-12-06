/**
 * Collection lists that appear on more than one template.
 *
 * A card belongs to a TEMPLATE, not a collection: the same collection is
 * rendered by differently-built cards in different places, so only a list
 * whose markup really is identical across templates is shared here. Each
 * binder takes the `.w-dyn-list` element it is to fill.
 */
import { created, img, longDate, type Doc, type Store } from '../lib/cms';
import type { El, Tpl } from '../lib/tpl';

/**
 * The two "featured photo" panels above the footer.
 *
 * Featured Photos, as background images. The two templates that carry this
 * list sort it in OPPOSITE directions on the live site, so the direction is
 * the caller's to state.
 */
export function featuredPhotos(t: Tpl, list: El, cms: Store, order: 'oldest' | 'newest'): void {
  const photos = cms
    .of('photo')
    .filter((p) => p.featured && p.photo)
    .sort((a, b) => created(a).localeCompare(created(b)) * (order === 'oldest' ? 1 : -1));

  t.list(list, photos, (item, photo) => {
    const panel = t.one('.featured-image', item);
    t.attr(panel, 'style', `background-image:url("${img(photo.photo)}")`);
  });
}

/** The strip of partner logos, each linking to its partner page. */
export function partnerLogos(t: Tpl, list: El, cms: Store): void {
  const partners = [...cms.of('partner')].sort((a, b) => created(a).localeCompare(created(b)));
  t.list(list, partners, (item, partner) => {
    t.attr(t.one('a', item), 'href', `/partners/${partner.slug.current}`);
    t.image(t.one('img', item), img(partner.ctaImage), partner.name);
  });
}

/**
 * Tiles for a document's own related clinics, in the order the editor listed
 * them. Shared by the article and concern templates, which differ only in
 * where each tile links.
 */
export function relatedClinics(
  t: Tpl,
  list: El,
  clinics: Doc[],
  href: (clinic: Doc) => string,
  pattern?: { items: string; item: string; empty: string },
): void {
  t.list(
    list,
    clinics,
    (item, clinic) => {
      t.attr(t.one('a.link-block-3', item), 'href', href(clinic));
      t.attr(t.one('.category-item-icon', item), 'style', `background-color:${clinic.color}`);
      t.image(t.one('img.category-bar-icon', item), img(clinic.icon));
      // The full name here, where the clinic bar uses the short one.
      t.text(t.one('h3.category-bar-title', item), clinic.name);
    },
    pattern,
  );
}

/**
 * The row of clinic tiles: every Featured clinic, oldest first.
 *
 * No clinic has a Seq, so the order is Webflow's default for this list, which
 * is creation order.
 */
export function clinicBar(t: Tpl, list: El, cms: Store): void {
  const clinics = cms
    .of('clinic')
    .filter((c) => c.featured)
    .sort((a, b) => created(a).localeCompare(created(b)));

  t.list(list, clinics, (item, clinic) => {
    t.attr(t.one('a.w-inline-block', item), 'href', clinic.pagePath);
    t.attr(t.one('.category-item-icon', item), 'style', `background-color:${clinic.color}`);
    t.image(t.one('img.category-bar-icon', item), img(clinic.icon));
    t.text(t.one('h3.category-bar-title', item), clinic.shortName);
    t.text(t.one('.info-text-block', item), clinic.name);
  });
}

/** The three-column article cards used on category and article pages. */
export function articleCards(t: Tpl, list: El, cms: Store, articles: Doc[]): void {
  // This list has a DESIGNED empty state, unlike most. The sample pages all
  // have articles, so it is absent from the fragments and is supplied here.
  const empty =
    '<div class="empty-state w-dyn-empty"><h4 class="service-title-3">Check back soon.</h4></div>';
  t.list(list, articles, bindArticle, { empty });

  function bindArticle(item: El, article: Doc): void {
    const href = `/article/${article.slug.current}`;
    const category = cms.get(article.category);

    const [imageLink] = t.all('a.w-inline-block', 2, item);
    t.attr(imageLink, 'href', href);
    t.image(t.one('img.article-thumbnail-image', item), img(article.mainImage));

    const categoryLink = t.one('a.article-category-link-2', item);
    t.attr(categoryLink, 'href', category ? `/category/${category.slug.current}` : '#');
    t.text(categoryLink, category?.name);

    t.attr(t.one('a.article-title-link', item), 'href', href);
    t.text(t.one('h2.article-title-2', item), article.name);
    t.text(t.one('.article-author-name', item), article.author);
    t.text(t.one('.article-date-text', item), longDate(article.date));
    t.attr(t.one('a.simple-readmore-link-2', item), 'href', href);
  }
}
