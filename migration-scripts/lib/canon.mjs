/**
 * Reduce an HTML page to a CANONICAL line list, so a Sanity-rendered CMS page
 * can be compared with the live Webflow page it replaces.
 *
 *   import { canonPage } from './lib/canon.mjs';
 *   const { head, body } = canonPage(html, { assetNames });
 *
 * `verify-port.mjs` compares visible text and a tag COUNT, which is the right
 * strength for a page ported verbatim. A CMS page is REBUILT from a template
 * and a document, and the failures that matter there are finer than a count: a
 * block that should be hidden for this item and is not, an image bound to the
 * sample item's picture, a booking id in a script that still names the sample.
 * A count passes all three. So this emits one line per element — tag, classes,
 * every attribute — and one per text node, and the verifier diffs the lists.
 *
 * WHAT IS NORMALISED, AND WHY EACH IS SAFE
 *
 *   asset URLs     A Webflow CDN URL, a localised `/wf/…` path and a Sanity CDN
 *                  URL for the same picture are three spellings of one asset.
 *                  Each is reduced to the alphanumerics of its ORIGINAL file
 *                  name, which survives all three — so an image bound to the
 *                  wrong document still fails, by name.
 *   srcset/sizes   dropped on both sides. Webflow emits its own CDN
 *                  derivatives; the port deliberately does not.
 *   the shell      nav and footer are compared by `npm run verify` on the
 *                  static pages and are identical here by construction.
 *   spacers        a rich-text paragraph holding only a zero-width character is
 *                  layout the converter drops on purpose.
 *   whitespace     collapsed; nbsp and zero-width characters removed.
 *   email          Cloudflare's per-response obfuscation is undone first.
 *
 * Nothing else is forgiven. In particular `w-condition-invisible` and
 * `w-dyn-bind-empty` are compared exactly: they are how Webflow hides a block
 * for an item, and getting one wrong shows or hides real content.
 */
import { JSDOM } from 'jsdom';

import { deobfuscateCloudflareEmails } from './html.mjs';

const INVISIBLE = /[​-‍﻿]/g;

const text = (s) => s.replace(INVISIBLE, '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim();

/** The alphanumerics of a URL's file name, decoded until stable. */
export function fileKey(url) {
  const u = url.trim().replace(/^['"]|['"]$/g, '');
  let last = u.split(/[?#]/)[0].split('/').pop() ?? '';
  for (let i = 0; i < 4; i++) {
    try {
      const next = decodeURIComponent(last);
      if (next === last) break;
      last = next;
    } catch {
      break;
    }
  }
  return last.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * One key per PICTURE, whichever host serves it.
 *
 * `assetNames` maps a Webflow file key to the Sanity asset the import made of
 * it. A file NAME alone is not enough: Sanity de-duplicates by content, so two
 * Webflow uploads of the same image under different names are one asset, and
 * that asset keeps whichever name was imported first.
 */
function assetKey(url, assetNames) {
  const sanity = /cdn\.sanity\.io\/(?:images|files)\/[^/]+\/[^/]+\/([0-9a-f]+)-(\d+x\d+)\.(\w+)/.exec(url);
  if (sanity) return `asset:#${sanity[1]}`;
  const key = fileKey(url);
  const id = assetNames?.get(key);
  return id ? `asset:#${id}` : `asset:${key}`;
}

const IS_ASSET = /(website-files\.com|uploads-ssl\.webflow\.com|d3e54v103j8qbb\.cloudfront\.net|cdn\.sanity\.io|^\/wf\/)/;

/** Set per call by `canonPage`: internal path -> where it redirects to. */
let redirects = new Map();
/** Set per call by `canonPage`: the site's own origins. */
let origins = [];

function attrValue(name, value, assetNames) {
  if (name === 'style') {
    // Quoted first: Webflow file names contain parentheses, so an unquoted
    // pattern would stop at the first `)` inside `photo (Medium).jpg`.
    const swap = (m, u) => (IS_ASSET.test(u) ? `url(${assetKey(u, assetNames)})` : m);
    return value
      .replace(/url\(\s*"([^"]*)"\s*\)/g, swap)
      .replace(/url\(\s*'([^']*)'\s*\)/g, swap)
      .replace(/url\(\s*([^"')\s][^)]*)\)/g, (m, u) => (u.startsWith('asset:') ? m : swap(m, u)))
      .replace(/\s*([:;])\s*/g, '$1')
      .replace(/;$/, '');
  }
  if ((name === 'src' || name === 'href' || name === 'content' || name === 'data-src') && IS_ASSET.test(value)) {
    return assetKey(value, assetNames);
  }
  if (name === 'href') {
    // An absolute link to the site itself is the same link as its path; the
    // converter stores the path so the link also works on a staging host.
    let href = value.trim();
    for (const origin of origins) {
      if (href === origin || href.startsWith(`${origin}/`)) href = href.slice(origin.length) || '/';
    }
    if (href.length > 1) href = href.replace(/\/$/, '');
    // A link to a path that 301s is the same link as one to its target. Webflow
    // renders some rich-text links through a collection URL that redirects.
    return redirects.get(href) ?? href;
  }
  // Any named target other than `_self` opens a new browsing context.
  if (name === 'target' && value && value !== '_self') return '_blank';
  return value.replace(/\s+/g, ' ').trim();
}

// `start` is dropped because Webflow emits `start=""` on some ordered lists and
// `start="1"` on others, both meaning "from one".
const DROP_ATTRS = new Set(['srcset', 'sizes', 'integrity', 'crossorigin', 'start']);

/** Attribute noise: Webflow's editor leaves `id=""` on stored rich-text nodes. */
const isNoise = (a, el) =>
  (a.name === 'id' && a.value === '') ||
  // Webflow adds role="list" to a list it renders from rich text, but not to
  // one an editor typed as raw HTML. The serializer adds it to both.
  (a.name === 'role' && a.value === 'list' && /^(UL|OL)$/.test(el.tagName) && el.closest('.w-richtext')) ||
  (a.name === 'rel' && a.value === 'noopener') ||
  // Webflow's own Designer placeholder, which it writes into the item template
  // of an EMPTY multi-image list. It is not content and is not ported.
  (a.name === 'src' && /\/plugins\/Basic\/assets\/placeholder\./.test(a.value));

function elementLine(el, depth, assetNames) {
  const attrs = [...el.attributes]
    .filter((a) => !DROP_ATTRS.has(a.name) && !isNoise(a, el))
    .map((a) => {
      // Sorted: class ORDER carries no meaning, and Webflow's differs by item.
      if (a.name === 'class') return `class="${a.value.trim().split(/\s+/).sort().join(' ')}"`;
      return `${a.name}="${attrValue(a.name, a.value, assetNames)}"`;
    })
    .sort();
  return `${'  '.repeat(depth)}<${el.tagName.toLowerCase()}${attrs.length ? ` ${attrs.join(' ')}` : ''}>`;
}

/** A paragraph with no text: a zero-width spacer, or a lone `<br>`. */
function isSpacer(el) {
  return el.tagName === 'P' && !text(el.textContent) && !el.querySelector('img,iframe');
}

const RT_BLOCKS = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'blockquote', 'figcaption']);
const RT_MARKS = { strong: 'strong', b: 'strong', em: 'em', i: 'em', u: 'u', s: 's', strike: 's', del: 's', code: 'code', sup: 'sup', sub: 'sub', span: null };

/**
 * Inline content of a rich-text block, as RUNS OF TEXT WITH A SET OF MARKS.
 *
 * Webflow's stored rich text nests inline tags however the editor happened to
 * produce them — `<a><strong>x</strong></a>` here, `<strong><a>x</a></strong>`
 * there, `<em><em>x</em></em>`, two adjacent `<strong>`s for one bold phrase.
 * Portable Text has no nesting at all: a span carries a flat set of marks. So
 * the two sides are compared in that model — the same text carrying the same
 * marks is the same content, whatever order the tags were opened in.
 */
function emitRuns(node, depth, out, opts) {
  let runs = [];
  const pad = '  '.repeat(depth);

  const flush = () => {
    const merged = [];
    for (const r of runs) {
      const last = merged.at(-1);
      if (last && last.key === r.key && !r.br && !last.br) last.t += r.t;
      else merged.push({ ...r });
    }
    for (const r of merged) {
      if (r.br) {
        out.push(`${pad}<br>`);
        continue;
      }
      const t = text(r.t);
      if (t) out.push(`${pad}"${t}"${r.key ? ` {${r.key}}` : ''}`);
    }
    runs = [];
  };

  const visit = (el, marks) => {
    for (const child of el.childNodes) {
      if (child.nodeType === 3) {
        runs.push({ t: child.nodeValue ?? '', key: [...marks].sort().join(' ') });
        continue;
      }
      if (child.nodeType !== 1) continue;
      const tag = child.tagName.toLowerCase();
      if (tag === 'br') {
        runs.push({ br: true, key: '' });
      } else if (tag === 'a') {
        // Webflow renders an in-page section link inside rich text as a bare
        // `#`, dropping the target the editor chose. The serializer keeps the
        // target, which is the link that works; both are read as "in-page".
        const raw = child.getAttribute('href') ?? '';
        const href = raw.startsWith('#') ? '#' : attrValue('href', raw, opts.assetNames);
        const blank = child.getAttribute('target') && child.getAttribute('target') !== '_self';
        visit(child, new Set([...marks, `a(${href}${blank ? ' blank' : ''})`]));
      } else if (tag in RT_MARKS) {
        visit(child, RT_MARKS[tag] ? new Set([...marks, RT_MARKS[tag]]) : marks);
      } else {
        flush();
        walk({ childNodes: [child] }, depth, out, opts);
      }
    }
  };

  visit(node, new Set());
  flush();
}

function walk(el, depth, out, opts) {
  for (const node of el.childNodes) {
    if (node.nodeType === 3) {
      const t = text(node.nodeValue ?? '');
      if (t) out.push(`${'  '.repeat(depth)}"${t}"`);
      continue;
    }
    if (node.nodeType !== 1) continue;

    const tag = node.tagName.toLowerCase();
    if (depth === 0 && opts.shell.some((s) => node.matches(s))) continue;
    if (isSpacer(node) && node.parentElement?.closest('.w-richtext')) continue;
    // Cloudflare injects its own decoder script; it is not the site's markup.
    if (tag === 'script' && /email-decode|cloudflare-static/.test(node.getAttribute('src') ?? '')) continue;

    // Portable Text has no way to say "two separate lists, back to back": list
    // items that follow one another ARE one list. Some stored rich text has a
    // run of single-item lists, so adjacent same-kind lists are read as one.
    const continuesList =
      (tag === 'ul' || tag === 'ol') &&
      node.previousElementSibling?.tagName === node.tagName &&
      node.closest('.w-richtext');
    if (continuesList) {
      walk(node, depth + 1, out, opts);
      continue;
    }

    out.push(elementLine(node, depth, opts.assetNames));

    if (RT_BLOCKS.has(tag) && node.closest('.w-richtext')) {
      emitRuns(node, depth + 1, out, opts);
      continue;
    }

    // A list Webflow sorts on a key its items TIE on comes back in a different
    // order from one page render to the next. Its items are compared as a set.
    if (opts.unordered.some((s) => node.matches(s))) {
      const blocks = [...node.children].map((child) => {
        const lines = [];
        walk({ childNodes: [child] }, depth + 1, lines, opts);
        return lines;
      });
      blocks.sort((a, b) => (a.join('\n') < b.join('\n') ? -1 : 1));
      for (const b of blocks) out.push(...b);
      continue;
    }

    // A Webflow list template: the item markup, URL-encoded into a script. It
    // is compared as the markup it holds, or an image URL inside it could
    // never match its Sanity equivalent.
    if (tag === 'script' && node.getAttribute('type') === 'text/x-wf-template') {
      let inner = node.textContent ?? '';
      try {
        inner = decodeURIComponent(inner);
      } catch {
        /* compared as-is */
      }
      const holder = new JSDOM(`<body>${inner}</body>`).window.document.body;
      walk(holder, depth + 1, out, opts);
      continue;
    }

    if (tag === 'script' || tag === 'style') {
      const t = text(
        (node.textContent ?? '').replace(
          /https?:\\?\/\\?\/[^"'\s\\]+(?:\\\/[^"'\s\\]+)*|https?:\/\/[^"'\s]+|\/wf\/[^"'\s]+/g,
          (u) => {
            const plain = u.replace(/\\\//g, '/');
            return IS_ASSET.test(plain) ? assetKey(plain, opts.assetNames) : u;
          },
        ),
      );
      if (t) out.push(`${'  '.repeat(depth + 1)}"${t}"`);
      continue;
    }
    walk(node, depth + 1, out, opts);
  }
}

/**
 * @param {string} html  a whole page
 * @param {{ assetNames?: Map<string,string>, shell?: string[], keepHreflang?: string[] }} opts
 */
export function canonPage(html, opts = {}) {
  const dom = new JSDOM(deobfuscateCloudflareEmails(html));
  const doc = dom.window.document;
  redirects = opts.redirects ?? new Map();
  origins = opts.origins ?? [];
  const options = {
    assetNames: opts.assetNames,
    shell: opts.shell ?? ['header.section_header', 'div.footer'],
    unordered: opts.unordered ?? [],
  };

  const body = [];
  walk(doc.body, 0, body, options);

  // The head is compared as a SET: BaseLayout re-emits it in its own order.
  const keep = new Set((opts.keepHreflang ?? ['x-default', 'en']).map((s) => s.toLowerCase()));
  const head = [];
  for (const el of doc.head.children) {
    const tag = el.tagName.toLowerCase();
    if (tag === 'link' && el.getAttribute('rel') === 'alternate') {
      const lang = (el.getAttribute('hreflang') ?? '').toLowerCase();
      if (lang && !keep.has(lang)) continue;
    }
    // Two deliberate head differences, the same on every ported page: the
    // extractor drops `preconnect` hints to Webflow's CDN, and BaseLayout adds
    // an og:url the live site does not have.
    if (tag === 'link' && el.getAttribute('rel') === 'preconnect') continue;
    if (tag === 'meta' && el.getAttribute('property') === 'og:url') continue;
    // Webflow's analytics beacon: a same-origin script at an opaque path, which
    // the extractor drops because it would 404 forever after cut-over.
    if (tag === 'script' && /^\/[\w-]{20,}\/[\w-]+$/.test(el.getAttribute('src') ?? '')) continue;
    const lines = [];
    walk({ childNodes: [el] }, 1, lines, { ...options, shell: [] });
    head.push(lines.map((l) => l.trim()).join(' '));
  }
  head.sort();

  return { head, body, bodyAttrs: elementLine(doc.body, 0), htmlAttrs: elementLine(doc.documentElement, 0) };
}

/**
 * Greedy line diff with resync. Not minimal — it only has to point at the
 * first few places two near-identical lists disagree.
 */
export function diffLines(want, got, { maxHunks = 6, lookahead = 60 } = {}) {
  const hunks = [];
  let i = 0;
  let j = 0;
  while (i < want.length || j < got.length) {
    if (i < want.length && j < got.length && want[i] === got[j]) {
      i++;
      j++;
      continue;
    }
    // Find the nearest point at which the two lists agree again.
    let best = null;
    for (let d = 1; d <= lookahead && !best; d++) {
      for (let a = 0; a <= d; a++) {
        const b = d - a;
        if (i + a < want.length && j + b < got.length && want[i + a] === got[j + b] &&
            want[i + a + 1] === got[j + b + 1]) {
          best = [a, b];
          break;
        }
      }
    }
    const [a, b] = best ?? [want.length - i, got.length - j];
    hunks.push({ at: i, want: want.slice(i, i + a), got: got.slice(j, j + b), before: want.slice(Math.max(0, i - 2), i) });
    i += a;
    j += b;
    if (hunks.length >= maxHunks) break;
  }
  return hunks;
}
