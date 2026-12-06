/**
 * Minimal HTML span scanning, shared by the extractor and the seam inspector.
 *
 * Both need to find a balanced element subtree by class and cut it out by byte
 * offset. Webflow's output is regular enough that a parser would be a
 * dependency for one job — but the two copies of this logic drifted once
 * already, so it lives here now.
 *
 * WHY `hasClass` IS NOT A `\b` REGEX
 *
 * It was, and it was wrong in a way that took a while to see. `\bfooter\b`
 * matches `class="footer-header"`, because `-` is a non-word character and so
 * counts as a word boundary. Combined with the scanner returning spans in
 * CLOSE order — innermost first — asking for `div.footer` returned the
 * 184-byte logo wrapper nested inside it.
 *
 * The result still rendered correctly, which is the worst part: the real footer
 * stayed in every page's HTML and the marker landed in the middle of it, so the
 * output was byte-for-byte plausible and the structural verifier passed. The
 * only symptom was a "shared" footer file that was obviously too small to be a
 * footer.
 *
 * So: match a whitespace-delimited class token exactly, and let callers ask for
 * the OUTERMOST match rather than whichever closed first.
 */

const VOID = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

const NAMED = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
  nbsp: ' ', zwnj: '‌', zwj: '‍', shy: '­',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”',
  ndash: '–', mdash: '—', hellip: '…', middot: '·',
  copy: '©', reg: '®', trade: '™', deg: '°',
};

/**
 * Decode HTML entities — numeric (decimal and hex) and the named set Webflow
 * actually emits.
 *
 * THIS IS LOAD-BEARING FOR EVERY COMPARISON IN THE ENGINE, because the same
 * character has more than one spelling and the two sides of a comparison
 * disagree about which to use. Webflow writes `&#x27;`, Astro writes `&#39;`;
 * the port is correct and the verifier sees a difference. One page failed on
 * its own title while its tag counts matched exactly, 596 to 596.
 *
 * It is also load-bearing for the asset scanners: Webflow writes inline
 * backgrounds as `style="background-image:url(&quot;https://…&quot;)"`, and a
 * scanner that matches before decoding runs past the closing `&quot;` and
 * captures a URL ending in `&quot;)`. Webflow answers those with 403, so they
 * present as dead assets rather than as the local bug they are.
 *
 * `&amp;` is resolved LAST so `&amp;lt;` decodes to the literal text `&lt;`
 * rather than to `<`.
 */
export function decodeEntities(s) {
  return String(s ?? '')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-zA-Z]+);/g, (m, name) => (name === 'amp' ? m : NAMED[name] ?? m))
    .replace(/&amp;/g, '&');
}

/**
 * Undo Cloudflare's "Email Address Obfuscation".
 *
 * THIS MUST BE APPLIED TO BOTH SIDES OF EVERY COMPARISON, for exactly the
 * reason `decodeEntities` must be: it is an EDGE transform, not content. A
 * Webflow site behind Cloudflare with the feature on does not serve what
 * Webflow holds — every `mailto:` is rewritten on the way out, and
 * **re-keyed on every single response**, because the XOR key is random and
 * stored as the payload's own first byte. One site produced 184 distinct
 * encodings of ONE address.
 *
 * That has two separate consequences, and the engine needs this function for
 * both:
 *
 *   EXTRACTION  the per-response re-keying makes the shared nav and footer
 *               differ on every page, so the shell comparison fails with
 *               "footer differs from the shared footer.html" at a divergence
 *               inside an opaque hex blob. And the obfuscated form is inert
 *               once ported: it needs Cloudflare's own
 *               `/cdn-cgi/l/email-protection` endpoint and its
 *               `email-decode.min.js`, both injected by the edge for the
 *               ORIGIN's zone. Served from a Worker, nothing re-applies that
 *               transform, so the link silently goes nowhere.
 *
 *   VERIFYING   decoding changes the page in two ways the structural verifier
 *               is right to notice and wrong to fail on. The live page's
 *               VISIBLE TEXT is the literal placeholder `[email protected]`,
 *               which the ported page does not contain; and each
 *               `<span class="__cf_email__">` that becomes plain text removes
 *               one body open-tag, so the counts differ by exactly the number
 *               of obfuscated addresses on the page (two, on every page of one
 *               site — 902 vs 904). Normalising the LIVE side here makes both
 *               go away without weakening the check: a genuinely missing
 *               email still fails.
 *
 * Cloudflare can re-apply obfuscation to the new site at the edge if it is
 * wanted. That is a zone setting, not page content.
 *
 * Three forms, all handled:
 *   href="/cdn-cgi/l/email-protection#<hex>"                  -> href="mailto:<addr>"
 *   <span class="__cf_email__" data-cfemail="<hex>">…</span>  -> <addr>
 *   <script src="…/email-decode.min.js"></script>             -> dropped
 */
export function deobfuscateCloudflareEmails(html) {
  const decode = (hex) => {
    const key = parseInt(hex.slice(0, 2), 16);
    let out = '';
    for (let i = 2; i < hex.length; i += 2) {
      out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ key);
    }
    return out;
  };

  return String(html ?? '')
    // The decoder script, which has nothing left to decode.
    .replace(/<script\b[^>]*\/email-decode\.min\.js"[^>]*>\s*<\/script>/gi, '')
    // Obfuscated hrefs.
    .replace(
      /href="\/cdn-cgi\/l\/email-protection#([0-9a-f]+)"/gi,
      (_m, hex) => `href="mailto:${decode(hex)}"`,
    )
    // Obfuscated visible text. The placeholder inside is "[email protected]"
    // with a non-breaking space, which is why this matches the whole element
    // rather than patching the attribute and leaving the text behind.
    .replace(
      /<span\b[^>]*\bdata-cfemail="([0-9a-f]+)"[^>]*>.*?<\/span>/gis,
      (_m, hex) => decode(hex),
    );
}

/**
 * Every balanced element span in `src`, sorted by start offset, each carrying
 * its nesting depth and its verbatim opening tag.
 */
export function scanSpans(src) {
  const tagRe = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)\b([^>]*)>/g;
  const stack = [];
  const spans = [];
  let m;
  while ((m = tagRe.exec(src)) !== null) {
    const [full, closing, rawTag, attrs] = m;
    const tag = rawTag.toLowerCase();
    if (VOID.has(tag) || attrs.endsWith('/')) continue;
    if (!closing) {
      stack.push({ tag, attrs, open: full, start: m.index, depth: stack.length });
    } else {
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i].tag === tag) {
          spans.push({ ...stack[i], end: m.index + full.length });
          stack.length = i;
          break;
        }
      }
    }
  }
  return spans.sort((a, b) => a.start - b.start);
}

/** Does this element's class attribute contain `cls` as a whole token? */
export function hasClass(attrs, cls) {
  const value = /class="([^"]*)"/.exec(attrs)?.[1];
  if (!value) return false;
  return value.split(/\s+/).includes(cls);
}

/**
 * The OUTERMOST span matching tag + class.
 *
 * Outermost, not first: a page shell element usually contains descendants with
 * related class names, and the caller wants the container. Spans are sorted by
 * start offset, so the first match is already the outermost of any nested set —
 * but the filter is explicit so the intent survives a refactor.
 */
export function findSpan(spans, tag, cls) {
  const matches = spans.filter((s) => s.tag === tag && hasClass(s.attrs, cls));
  if (matches.length === 0) return undefined;
  return matches.find((s) => !matches.some((o) => o !== s && o.start < s.start && o.end > s.end));
}

/**
 * One shell slot — nav or footer — which may be SEVERAL sibling elements.
 *
 * `parts` is a single `{tag, cls}` or an array of them. For an array, the span
 * returned is the contiguous range from the FIRST matched part's start to the
 * LAST matched part's end, so a header built from four sibling blocks inside an
 * unclassed wrapper is expressible without inventing a container.
 *
 * WHY NOT JUST MATCH THE COMMON ANCESTOR
 *
 * Because on a collection-template page the nav's outermost ancestor is
 * `.page-wrapper` — i.e. the whole page. Taking the range between named parts
 * is the only thing that stays bounded.
 *
 * A missing part is reported, not tolerated: a shell that silently loses one of
 * its blocks on some templates is the forked-nav bug with extra steps. Parts may
 * be listed in any order; the range is derived from byte offsets.
 */
export function findShellSpan(spans, parts) {
  const list = Array.isArray(parts) ? parts : [parts];
  const found = list.map((p) => ({ part: p, span: findSpan(spans, p.tag, p.cls) }));
  const hit = found.filter((f) => f.span);
  if (hit.length === 0) return undefined;

  const missing = found.filter((f) => !f.span).map((f) => `${f.part.tag}.${f.part.cls}`);
  const start = Math.min(...hit.map((f) => f.span.start));
  const end = Math.max(...hit.map((f) => f.span.end));
  return { start, end, parts: hit.length, missing };
}

/** Human-readable name for a shell slot's configuration, for warnings. */
export const shellLabel = (parts) =>
  (Array.isArray(parts) ? parts : [parts]).map((p) => `${p.tag}.${p.cls}`).join(' + ');

export { VOID };
