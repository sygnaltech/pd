/**
 * Bind a document into a ported Webflow template.
 *
 * A collection template is the verbatim `<body>` of ONE live item's page
 * (`src/html/main.tpl-*.html`). Rendering another item means changing exactly
 * the things Webflow would have changed — a text node, an `src`, whether a
 * block is hidden, the items of a collection list — and leaving every other
 * byte alone. This is the small DOM vocabulary for doing that.
 *
 * EVERY LOOKUP THROWS WHEN ITS HANDLE IS MISSING, AND THAT IS THE DESIGN.
 *
 * The template still contains the sample item's content. A binding that
 * quietly does nothing therefore does not produce a blank — it publishes the
 * sample item's heading, photograph or price on somebody else's page, and
 * because the frozen markup is otherwise correct nothing looks broken. So a
 * selector that matches nothing, or matches more elements than the caller said
 * it would, stops the build and names the template and the selector.
 *
 * linkedom rather than string surgery: the bindings are numerous and
 * positional, and a selector reads as what it means. It is lossless on these
 * fragments — the canonical form of every template is unchanged by a parse and
 * re-serialise — and it is plain JavaScript, so it runs in the prerender.
 */
import { parseHTML } from 'linkedom';

import { escapeHtml } from './portable';

export type El = Element;
type Scope = El | Document;

const HIDDEN = 'w-condition-invisible';
const EMPTY = 'w-dyn-bind-empty';

export class Tpl {
  readonly name: string;
  readonly document: Document;

  constructor(name: string, html: string) {
    this.name = name;
    this.document = parseHTML(
      `<!doctype html><html><head></head><body>${html}</body></html>`,
    ).document as unknown as Document;
  }

  private fail(message: string): never {
    throw new Error(`template "${this.name}": ${message}`);
  }

  /** Every match, asserting how many there are. */
  all(selector: string, count: number | null = null, scope: Scope = this.document): El[] {
    const found = [...scope.querySelectorAll(selector)];
    if (count !== null && found.length !== count) {
      this.fail(`"${selector}" matched ${found.length} element(s), expected ${count}`);
    }
    if (count === null && found.length === 0) this.fail(`"${selector}" matched nothing`);
    return found;
  }

  /** The single match. */
  one(selector: string, scope: Scope = this.document): El {
    return this.all(selector, 1, scope)[0];
  }

  /** The n-th of exactly `of` matches — for a handle the template repeats. */
  nth(selector: string, n: number, of: number, scope: Scope = this.document): El {
    return this.all(selector, of, scope)[n];
  }

  /** Set an element's text. Marks it bound-empty when there is none. */
  text(el: El, value: string | number | undefined | null): El {
    const s = value === undefined || value === null ? '' : String(value);
    el.innerHTML = escapeHtml(s);
    el.classList.toggle(EMPTY, s === '');
    this.tidy(el);
    return el;
  }

  /** Set an element's inner HTML — rich text. Marks it bound-empty when blank. */
  html(el: El, value: string | undefined | null): El {
    el.innerHTML = value ?? '';
    el.classList.toggle(EMPTY, !value);
    this.tidy(el);
    return el;
  }

  /** Set an attribute, or remove it when the value is empty. */
  attr(el: El, name: string, value: string | undefined | null): El {
    if (value === undefined || value === null) el.removeAttribute(name);
    else el.setAttribute(name, value);
    return el;
  }

  /**
   * Rebind an `<img>`. `srcset` and `sizes` are always removed: Webflow wrote
   * them for its own CDN derivatives, and a stale `srcset` beats the `src`
   * beside it, so the picture would silently stay the sample item's.
   */
  image(el: El, src: string | undefined | null, alt?: string): El {
    el.removeAttribute('srcset');
    el.removeAttribute('sizes');
    if (src) el.setAttribute('src', src);
    else el.removeAttribute('src');
    el.classList.toggle(EMPTY, !src);
    if (alt !== undefined) el.setAttribute('alt', alt);
    this.tidy(el);
    return el;
  }

  /** Webflow's conditional visibility: hidden blocks stay in the markup. */
  show(el: El, visible: unknown): El {
    el.classList.toggle(HIDDEN, !visible);
    this.tidy(el);
    return el;
  }

  /** Toggle the bound-empty marker on its own, for a link or wrapper. */
  empty(el: El, isEmpty: unknown): El {
    el.classList.toggle(EMPTY, Boolean(isEmpty));
    this.tidy(el);
    return el;
  }

  /** `classList.toggle` can leave `class=""` behind; Webflow never emits it. */
  private tidy(el: El): void {
    if (el.getAttribute('class') === '') el.removeAttribute('class');
  }

  /**
   * Render a Webflow collection list.
   *
   * `list` is the `.w-dyn-list` wrapper. Its `.w-dyn-items` element and the
   * first `.w-dyn-item` inside it are kept VERBATIM as the pattern — Webflow
   * puts grid placement in generated `#w-node-*` ids on exactly those tags, and
   * repeats the same id on every item, which is invalid HTML and precisely what
   * the stylesheet targets.
   *
   * A sample page shows a list in only ONE of its two states, so the other has
   * to be supplied — and is demanded rather than guessed:
   *
   *   `pattern`  the item markup, when the sample rendered the list EMPTY
   *              (Webflow omits an empty list's items entirely)
   *   `empty`    the empty state, when the sample rendered the list WITH items.
   *              Lists differ: some show "No items found.", some a designed
   *              message, some nothing at all (`''`).
   */
  list<T>(
    list: El,
    rows: T[],
    bind: (item: El, row: T, index: number) => void,
    pattern?: { items?: string; item?: string; empty?: string },
  ): El {
    if (!list.classList.contains('w-dyn-list')) this.fail('list() was given a non-list element');

    let items = [...list.children].find((c) => c.classList.contains('w-dyn-items'));
    const emptyState = [...list.children].find((c) => c.classList.contains('w-dyn-empty'));

    let proto: El | undefined = items
      ? [...items.children].find((c) => c.classList.contains('w-dyn-item'))
      : undefined;

    if (!items || !proto) {
      if (!pattern?.items || !pattern.item) {
        this.fail('list has no item to use as a pattern, and none was supplied');
      }
      const holder = this.document.createElement('div');
      holder.innerHTML = pattern.items;
      const fresh = holder.firstElementChild as El;
      fresh.innerHTML = pattern.item;
      proto = fresh.firstElementChild as El;
      if (items) items.replaceWith(fresh);
      else list.insertBefore(fresh, emptyState ?? null);
      items = fresh;
    }

    const emptyHtml = emptyState?.outerHTML ?? pattern?.empty;
    emptyState?.remove();

    if (rows.length === 0) {
      if (emptyHtml === undefined) {
        this.fail('a list came back empty and its empty state is not known — pass `empty`');
      }
      // Webflow renders an empty list as the empty state alone.
      items.remove();
      if (emptyHtml) list.insertAdjacentHTML('beforeend', emptyHtml);
      return list;
    }

    const template = proto.cloneNode(true) as El;
    items.innerHTML = '';
    rows.forEach((row, index) => {
      const item = template.cloneNode(true) as El;
      items!.appendChild(item);
      bind(item, row, index);
    });
    return list;
  }

  /**
   * Webflow marks a link to the page being viewed with `w--current` and
   * `aria-current`. The template carries the SAMPLE page's marks, so they are
   * cleared and re-derived for this page.
   */
  current(path: string): void {
    for (const a of this.document.querySelectorAll('a')) {
      const is = a.getAttribute('href') === path;
      a.classList.toggle('w--current', is);
      if (is) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
      this.tidy(a);
    }
  }

  toString(): string {
    return this.document.body.innerHTML;
  }
}
