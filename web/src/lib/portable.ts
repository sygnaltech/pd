/**
 * Portable Text -> the HTML Webflow's rich-text element would have emitted.
 *
 * The output is rendered INTO an existing `.w-richtext` wrapper in the ported
 * template, so the ported stylesheet styles CMS prose with no new CSS: a
 * paragraph from Sanity is indistinguishable from one Webflow rendered. That
 * only holds if the markup matches Webflow's own, element for element, and
 * `npm run verify:cms` diffs every detail page against the live site to prove
 * it. So the shapes below are Webflow's, including the two that look wrong:
 *
 *   <ul role="list">            Webflow adds the role to every list
 *   style="max-width:960pxpx"   Webflow appends `px` to a value that already
 *                               has a unit. The declaration is invalid, so the
 *                               browser ignores it and the figure is NOT
 *                               constrained. Emitting the valid `960px` would
 *                               shrink every such image relative to the live
 *                               site, so the invalid value is reproduced.
 *
 * Pure string building with no DOM and NO IMPORTS: this runs during prerender,
 * inside the Worker for the one on-demand route, and under plain Node in
 * `npm test`. The image URL builder is therefore passed in — `./sanity` reads
 * project.jsonc through a Vite `define`, which does not exist under Node.
 */

export interface RenderOptions {
  /** Asset reference -> URL. Defaults to the reference itself, for tests. */
  imageUrl?: (ref: string | undefined) => string | undefined;
}

export interface Span {
  _type: 'span';
  text: string;
  marks?: string[];
}

export interface MarkDef {
  _key: string;
  _type: string;
  href?: string;
  blank?: boolean;
}

export interface Block {
  _type: string;
  _key?: string;
  style?: string;
  listItem?: 'bullet' | 'number';
  level?: number;
  children?: Span[];
  markDefs?: MarkDef[];
  // figure
  image?: { asset?: { _ref?: string }; alt?: string };
  caption?: string;
  align?: string;
  maxWidth?: string;
  // htmlEmbed
  html?: string;
}

export const escapeHtml = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const escapeAttr = (s: string): string => escapeHtml(s).replace(/"/g, '&quot;');

const DECORATOR_TAGS: Record<string, string> = {
  strong: 'strong',
  em: 'em',
  underline: 'u',
  'strike-through': 's',
  code: 'code',
  sup: 'sup',
  sub: 'sub',
};

const BLOCK_TAGS: Record<string, string> = {
  normal: 'p',
  h1: 'h1',
  h2: 'h2',
  h3: 'h3',
  h4: 'h4',
  h5: 'h5',
  h6: 'h6',
  blockquote: 'blockquote',
};

/** A span's text: escaped, with the converter's `\n` turned back into `<br/>`. */
const spanText = (text: string): string => escapeHtml(text).replace(/\n/g, '<br/>');

function openTag(mark: string, defs: Map<string, MarkDef>): string {
  const def = defs.get(mark);
  if (def) {
    if (def._type !== 'link' || !def.href) return '';
    // `rel` is the one deliberate addition to Webflow's markup: a new-tab link
    // without it hands the opened page a handle on this one.
    return `<a href="${escapeAttr(def.href)}"${def.blank ? ' target="_blank" rel="noopener"' : ''}>`;
  }
  const tag = DECORATOR_TAGS[mark];
  return tag ? `<${tag}>` : '';
}

function closeTag(mark: string, defs: Map<string, MarkDef>): string {
  const def = defs.get(mark);
  if (def) return def._type === 'link' && def.href ? '</a>' : '';
  const tag = DECORATOR_TAGS[mark];
  return tag ? `</${tag}>` : '';
}

/**
 * Inline content. Marks are kept open across adjacent spans that share them,
 * so `<strong>one <em>two</em></strong>` comes back as written rather than as a
 * run of separately wrapped fragments.
 */
function renderChildren(block: Block): string {
  const defs = new Map((block.markDefs ?? []).map((d) => [d._key, d]));
  let out = '';
  let open: string[] = [];

  for (const span of block.children ?? []) {
    const marks = span.marks ?? [];
    // Keep the longest prefix of open marks this span still carries.
    let keep = 0;
    while (keep < open.length && marks.includes(open[keep])) keep++;
    for (let i = open.length - 1; i >= keep; i--) out += closeTag(open[i], defs);
    open = open.slice(0, keep);
    // Links open outermost, so a link wraps its own formatting.
    const fresh = marks
      .filter((m) => !open.includes(m))
      .sort((a, b) => Number(defs.has(b)) - Number(defs.has(a)));
    for (const m of fresh) {
      out += openTag(m, defs);
      open.push(m);
    }
    out += spanText(span.text ?? '');
  }
  for (let i = open.length - 1; i >= 0; i--) out += closeTag(open[i], defs);
  return out;
}

function renderFigure(block: Block, opts: RenderOptions): string {
  const ref = block.image?.asset?._ref;
  const src = opts.imageUrl ? opts.imageUrl(ref) : ref;
  // No resolvable image: keep the caption, which is still the author's text.
  if (!src) return block.caption ? `<p>${escapeHtml(block.caption)}</p>` : '';
  const style = block.maxWidth ? ` style="max-width:${escapeAttr(block.maxWidth)}px"` : '';
  const align = block.align ?? 'center';
  const caption = block.caption ? `<figcaption>${escapeHtml(block.caption)}</figcaption>` : '';
  return (
    `<figure${style} class="w-richtext-align-${escapeAttr(align)} w-richtext-figure-type-image">` +
    `<div><img loading="lazy" alt="${escapeAttr(block.image?.alt ?? '')}" src="${escapeAttr(src)}"/></div>` +
    `${caption}</figure>`
  );
}

/**
 * Lists. Portable Text stores a list as consecutive blocks carrying `listItem`
 * and `level`; HTML nests them. `items` is a run of such blocks, and a deeper
 * level becomes a list inside the preceding `<li>`.
 */
function renderList(items: Block[], from: number, level: number): { html: string; next: number } {
  const tag = items[from].listItem === 'number' ? 'ol' : 'ul';
  let html = `<${tag} role="list">`;
  let i = from;
  while (i < items.length && (items[i].level ?? 1) >= level) {
    if ((items[i].level ?? 1) > level) {
      // A deeper item with no parent at this level: nest it anyway.
      const nested = renderList(items, i, items[i].level ?? level + 1);
      html += `<li>${nested.html}</li>`;
      i = nested.next;
      continue;
    }
    if ((items[i].listItem === 'number' ? 'ol' : 'ul') !== tag) break;
    html += `<li>${renderChildren(items[i])}`;
    i++;
    if (i < items.length && (items[i].level ?? 1) > level) {
      const nested = renderList(items, i, items[i].level ?? level + 1);
      html += nested.html;
      i = nested.next;
    }
    html += '</li>';
  }
  return { html: `${html}</${tag}>`, next: i };
}

export function renderPortableText(
  blocks: Block[] | undefined | null,
  opts: RenderOptions = {},
): string {
  if (!blocks?.length) return '';
  let out = '';
  let i = 0;
  while (i < blocks.length) {
    const block = blocks[i];

    if (block._type === 'figure') {
      out += renderFigure(block, opts);
      i++;
      continue;
    }
    if (block._type === 'htmlEmbed') {
      // Trusted, first-party markup the editor typed into a Webflow embed.
      if (block.html) out += `<div class="w-embed">${block.html}</div>`;
      i++;
      continue;
    }
    if (block._type === 'divider') {
      out += '<hr/>';
      i++;
      continue;
    }
    if (block._type !== 'block') {
      i++;
      continue;
    }

    if (block.listItem) {
      let end = i;
      while (end < blocks.length && blocks[end]._type === 'block' && blocks[end].listItem) end++;
      const run = blocks.slice(i, end);
      let j = 0;
      while (j < run.length) {
        const list = renderList(run, j, run[j].level ?? 1);
        out += list.html;
        j = list.next;
      }
      i = end;
      continue;
    }

    const inner = renderChildren(block);
    if (inner) {
      const tag = BLOCK_TAGS[block.style ?? 'normal'] ?? 'p';
      out += `<${tag}>${inner}</${tag}>`;
    }
    i++;
  }
  return out;
}

/** Plain text of a Portable Text body. For meta descriptions and search. */
export function portableTextToPlain(blocks: Block[] | undefined | null): string {
  return (blocks ?? [])
    .filter((b) => b._type === 'block')
    .map((b) => (b.children ?? []).map((c) => c.text).join(''))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}
