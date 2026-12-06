/**
 * Extract published Webflow pages into verbatim HTML fragments + a manifest.
 *
 *   node migration-scripts/extract-webflow-page.mjs              # every page in pages.config.mjs
 *   node migration-scripts/extract-webflow-page.mjs about contact
 *
 * Handles two kinds of target, both listed in pages.config.mjs:
 *   PAGES      a real published page; the slug is its route.
 *   TEMPLATES  a Webflow collection template, extracted from one sample item.
 *              It has no route of its own — the furniture, runtime chunk and
 *              data-wf-page are what we want — so its manifest entry is flagged
 *              `template: true` and consumed by a hand-written route.
 *
 * Runs in two passes. Pass 1 fetches and parses every page; pass 2 works out
 * what is genuinely shared and writes the fragments. The two-pass shape matters
 * for the head: pages both add and omit nodes relative to each other, so
 * "shared" can only be decided once every page is in hand.
 *
 * Per page it writes:
 *   src/html/main.<slug>.html        body between nav and footer, verbatim
 *   src/html/head-extra.<slug>.html  head nodes unique to this page (if any)
 *
 * Shared, written once and verified byte-identical across every page:
 *   src/html/nav.html  src/html/footer.html  src/html/head-custom.html
 *
 * And collectively:
 *   src/data/pages.json              manifest consumed by the routes, including
 *                                    the asset list for fetch-webflow-assets
 *
 * THE BODY IS NEVER RECONSTRUCTED. The whole <body> is kept and the nav/footer
 * subtrees are punched out in place, leaving <!--wf:nav--> / <!--wf:footer-->
 * markers. Webflow sites commonly nest the nav INSIDE the page's hero section,
 * so slicing the body at a fixed offset would take the hero with it. Check
 * where the nav actually sits before assuming otherwise.
 *
 * LAYOUT: paths come from lib/paths.mjs. The app sits in `web/`; change it
 * there, not here.
 */
import { mkdir, writeFile, readFile, access } from 'node:fs/promises';
import { join } from 'node:path';

import { PAGES, TEMPLATES, SHELL } from './pages.config.mjs';
import { WEBFLOW_SOURCE } from './lib/project.mjs';
import { userAgent } from './lib/ua.mjs';
import {
  scanSpans,
  findShellSpan,
  shellLabel,
  deobfuscateCloudflareEmails,
} from './lib/html.mjs';
import { HTML_DIR, DATA_DIR } from './lib/paths.mjs';

const ORIGIN = WEBFLOW_SOURCE;

/** A slug becomes a filename: `/` separators would be directories. */
const fileFor = (slug) => String(slug).replace(/\//g, '__');

const exists = (p) => access(p).then(() => true, () => false);

const decode = (s) =>
  s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
   .replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&#39;/g, "'");

// Span scanning and class matching are shared with migration-scripts/cms-seams.mjs.
// They used to be duplicated in both, and the two drifted — see the long note
// in migration-scripts/lib/html.mjs about why `\bfooter\b` found the wrong element.

/**
 * Remove everything that makes a shared shell fragment page-specific.
 *
 * `w--current` / `aria-current` are Webflow's active-link markers. Some links
 * carry `class="w--current"` and nothing else, so the attribute is dropped once
 * empty — otherwise fragments differ by a stray `class=""` and the comparison
 * fails for a reason nobody would guess.
 *
 * `data-wf-page-id` is the same class of problem and much harder to see: Webflow
 * stamps the CURRENT page's id onto every `<form>`, including forms inside the
 * nav and the footer. The nav fragments were otherwise byte-identical at 43735
 * bytes each and the extract aborted with "nav differs from the shared
 * nav.html". It is dropped rather than markered because its only consumer is
 * Webflow's own form JS posting back to Webflow, which does not survive the
 * export anyway — forms are re-wired (see the sygnal-forms skill). The attribute
 * is left intact in `main.<slug>.html`, which is page-specific by definition.
 *
 * `data-wf-element-id` goes the same way, for the same reason.
 */
const stripCurrent = (html) =>
  html
    .replace(/ aria-current="page"/g, '')
    .replace(/\s*\bw--current\b/g, '')
    .replace(/\s+data-wf-(page|element)-id="[^"]*"/g, '')
    .replace(/ class="\s*"/g, '')
    .replace(LOCALE_LINK, (m, iso) => m.replace(/href="[^"]*"/, `href="{{wf:locale:${iso}}}"`));

/**
 * WEBFLOW LOCALIZATION PUTS A PER-PAGE LINK INSIDE THE SHARED NAV.
 *
 * A localised site's locale switcher does not link to each locale's HOME — it
 * links to the CURRENT page in each locale:
 *
 *   on /hours          on /clinics/skin
 *   href="/hours"      href="/clinics/skin"        (en, the self link)
 *   href="/zh/hours"   href="/zh/clinics/skin"     (zh)
 *   href="/ko/hours"   href="/ko/clinics/skin"     (ko)
 *
 * So three hrefs inside the nav subtree differ on every single page, and the
 * shared-shell comparison fails with "nav differs from the shared nav.html" at
 * a divergence offset deep inside a 55KB fragment — pointing at a `href="/"`
 * vs `href="/365"` that looks like a navigation link rather than part of a
 * widget. The reference site for this engine had no locales, so nothing
 * anticipated it.
 *
 * These are NOT dropped the way `data-wf-page-id` is. That attribute is dropped
 * because its only consumer (Webflow's form JS) does not survive the export;
 * these hrefs are real navigation that the reader uses. They are MARKERED
 * instead, so the nav fragment is byte-identical across pages and each route
 * substitutes its own paths:
 *
 *   href="{{wf:locale:en}}"  ->  the route's own path
 *   href="{{wf:locale:zh}}"  ->  /zh + the route's own path
 *   href="{{wf:locale:ko}}"  ->  /ko + the route's own path
 *
 * A placeholder token rather than an HTML comment, because a comment is not
 * valid inside an attribute value.
 *
 * > [!IMPORTANT]
 * > PHASE 1 IS EN-ONLY, SO THE zh AND ko SUBSTITUTIONS POINT AT PAGES THAT
 * > WILL NOT EXIST. That is a direct, visible consequence of the EN-only scope
 * > decision and it needs an explicit answer before cut-over: either hide the
 * > switcher, or leave it pointing at Webflow. Markering the hrefs is what makes
 * > either choice a one-line change in the route instead of a re-extract.
 */
const LOCALE_LINK = /<a\s+lang-iso-code="([a-z-]+)"[^>]*>/gi;

/**
 * UNDO CLOUDFLARE'S EMAIL-ADDRESS OBFUSCATION, BEFORE ANYTHING ELSE SEES IT.
 *
 * This is NOT Webflow markup. Cloudflare's "Email Address Obfuscation" feature
 * rewrites every `mailto:` at the EDGE, so what the extractor fetches is not
 * what Webflow holds. Two reasons it has to be undone rather than ported:
 *
 * 1. IT IS RE-KEYED ON EVERY RESPONSE. The payload is XOR-encoded with a
 *    random single-byte key stored as its own first byte, so the same address
 *    comes back as different hex on every request and on every page. The
 *    shared-shell comparison therefore fails — "footer differs from the shared
 *    footer.html" at a divergence inside an opaque hex blob, which looks like
 *    genuinely different content rather than the same address encoded twice.
 *    One site produced 184 distinct blobs, all of them the SAME address.
 *
 * 2. PORTING IT WOULD CARRY A DEPENDENCY ON A FEATURE THAT NO LONGER APPLIES.
 *    The obfuscated form is inert without Cloudflare's own
 *    `/cdn-cgi/l/email-protection` endpoint and its `email-decode.min.js`
 *    decoder, both injected by the edge for the ORIGIN's zone. Served as static
 *    assets from a Worker, nothing re-applies that transform — so a ported
 *    page would ship an email link that silently goes nowhere.
 *
 * Decoding restores the ACTUAL content, which is the thing being ported.
 * Cloudflare can re-apply obfuscation to the new site at the edge if it is
 * wanted; that is a zone setting, not page content.
 *
 * Three forms, all handled:
 *   href="/cdn-cgi/l/email-protection#<hex>"            -> href="mailto:<addr>"
 *   <span class="__cf_email__" data-cfemail="<hex>">…</span> -> <addr>
 *   <script src="…/email-decode.min.js"></script>       -> dropped
 */
/**
 * Lives in lib/html.mjs, NOT here, because `verify-port.mjs` has to apply the
 * identical transform to the LIVE page it fetches — otherwise de-obfuscating
 * shows up as a failed port on every page. Two copies of this would drift, and
 * the long note at the top of lib/html.mjs is about exactly that happening to
 * the span scanner.
 */

/**
 * Webflow's own `preconnect` / `dns-prefetch` hints, which must not survive.
 *
 * `<link rel="preconnect" href="https://cdn.prod.website-files.com">` carries no
 * path, so the localiser — which matches a host followed by `/` — never sees it.
 * It reaches every built page, and `assets:check` then fails all of them on a
 * bare host with nothing to rewrite, which reads as an unlocalised asset.
 *
 * Dropped at extraction, where it is one line, rather than special-cased in the
 * two scanners downstream.
 *
 * TWO LOOKAHEADS, NOT A SEQUENCE, because attribute order is not guaranteed:
 * `rel` may come before or after `href`, and a pattern that requires the host to
 * follow the `rel` silently keeps every tag written the other way round.
 * Deliberate non-Webflow hints — Google Fonts — must survive.
 */
const stripWebflowHints = (html) =>
  html
    .replace(
      /<link\b(?=[^>]*\brel="(?:preconnect|dns-prefetch)")(?=[^>]*(?:website-files\.com|cloudfront\.net|webflow\.com))[^>]*>\s*/gi,
      '',
    )
    /**
     * WEBFLOW'S OWN ANALYTICS BEACON, WHICH IS SAME-ORIGIN AND THEREFORE
     * INVISIBLE TO EVERY HOST-BASED CHECK.
     *
     * Webflow injects a script at an obfuscated SAME-ORIGIN path — a long
     * base64-ish segment containing the site id, then a token:
     *
     *   <script async src="/xa5e8du3i6yd<siteid-b64>/0HLc9roVLI9b5q-…"></script>
     *
     * Because it has no host, `assets:check` cannot see it, the localiser
     * cannot see it, and `npm run verify` does not compare the head. It simply
     * 404s on every page after cut-over — a request that costs nothing and
     * tells nobody.
     *
     * It is Webflow's analytics endpoint and there is nothing to port it to, so
     * it is dropped here. Matched by SHAPE rather than by the literal token,
     * which is per-site: an async script whose src is an absolute path with a
     * single long opaque segment and no file extension.
     */
    .replace(
      /<script\b[^>]*\bsrc="\/[A-Za-z0-9_-]{24,}\/[A-Za-z0-9_-]{16,}"[^>]*>\s*<\/script>\s*/gi,
      '',
    );

/**
 * Whitespace-insensitive signature for the shared-shell comparison.
 *
 * Webflow indents by nesting depth, so a template whose shell sits one level
 * deeper emits identical furniture with every line shifted — 994 bytes of pure
 * indentation on one site. And collapsing `>\s+<` is not enough: the shell
 * contains an embedded `<style>` block whose CSS indentation also shifts, so the
 * comparison still failed 21349 bytes in with both sides looking identical on
 * screen.
 *
 * Collapsing ALL whitespace is safe here because the verifier compares visible
 * text and tag counts, not bytes — a real fork changes one of those. The file
 * written to disk is still the first page's verbatim copy; only the comparison
 * is normalised.
 */
const shellSig = (html) => html.replace(/\s+/g, ' ').trim();

function meta(head, key) {
  const attr = key.startsWith('og:') ? 'property' : 'name';
  const a = new RegExp(`<meta[^>]*${attr}="${key}"[^>]*content="([^"]*)"`, 'i').exec(head);
  const b = new RegExp(`<meta[^>]*content="([^"]*)"[^>]*${attr}="${key}"`, 'i').exec(head);
  const v = a?.[1] ?? b?.[1];
  return v ? decode(v) : undefined;
}

/**
 * Split a head fragment into top-level nodes — comments, <script>/<style>
 * blocks, and void tags. Comparing whole nodes is what lets shared-vs-page-
 * specific head code be worked out reliably; character diffing is not stable
 * once more than a couple of pages are involved.
 */
function tokenizeHead(html) {
  const nodes = [];
  let i = 0;
  while (i < html.length) {
    const lt = html.indexOf('<', i);
    if (lt === -1) break;

    if (html.startsWith('<!--', lt)) {
      const end = html.indexOf('-->', lt);
      const stop = end === -1 ? html.length : end + 3;
      nodes.push(html.slice(lt, stop));
      i = stop;
      continue;
    }

    const tag = /^<([a-zA-Z][a-zA-Z0-9-]*)/.exec(html.slice(lt, lt + 40))?.[1]?.toLowerCase();
    if (!tag) { i = lt + 1; continue; }

    if (tag === 'script' || tag === 'style' || tag === 'title') {
      const close = `</${tag}>`;
      const end = html.indexOf(close, lt);
      const stop = end === -1 ? html.length : end + close.length;
      nodes.push(html.slice(lt, stop));
      i = stop;
      continue;
    }

    const gt = html.indexOf('>', lt);
    const stop = gt === -1 ? html.length : gt + 1;
    nodes.push(html.slice(lt, stop));
    i = stop;
  }
  return nodes.map((n) => n.trim()).filter(Boolean);
}

/**
 * Head nodes that are page-level DATA rather than furniture. They are lifted
 * into the manifest and re-emitted by BaseLayout from those values, so they
 * must not also land in a head fragment or every page would carry two titles.
 */
const isPageData = (node) =>
  /^<title/i.test(node) ||
  /^<meta[^>]*\b(charset|name="viewport"|name="generator"|name="description"|name="twitter:(title|description|card)"|property="og:(title|description|type)")/i.test(node);

// ---------------------------------------------------------------------------
// Asset rewriting
// ---------------------------------------------------------------------------

/**
 * Webflow asset URLs that become local files under public/wf/.
 *
 * Only CSS and JS. Images and fonts are handled later by
 * localise-webflow-assets.mjs — see the note at the top of
 * fetch-webflow-assets.mjs.
 */
const ASSET_RE =
  /https:\/\/(?:cdn\.prod\.website-files\.com|d3e54v103j8qbb\.cloudfront\.net)\/[^"')\s]+?\.(?:css|js)(?:\?[^"')\s]*)?/g;

/** Local path for an asset URL: public/wf/<kind>/<basename>. */
function localFor(url) {
  const clean = url.split('?')[0];
  const base = decodeURIComponent(clean.split('/').pop());
  const kind = base.endsWith('.css') ? 'css' : 'js';
  return `${kind}/${base}`;
}

/**
 * Rewrite asset URLs to local paths and record them.
 *
 * `integrity` is stripped at the same time. A subresource-integrity hash is
 * computed over the bytes Webflow served; the file is byte-identical once
 * fetched, but the attribute refers to a cross-origin URL that no longer
 * applies, and a stale hash is a silently blocked script. Removing it is the
 * correct move, not a shortcut. `crossorigin` goes with it for the same reason.
 */
function localiseAssets(html, assets) {
  let out = html.replace(ASSET_RE, (url) => {
    const local = localFor(url);
    assets.set(url, local);
    return `/wf/${local}`;
  });
  out = out.replace(/\s+integrity="[^"]*"/g, '').replace(/\s+crossorigin="[^"]*"/g, '');
  return out;
}

// ---------------------------------------------------------------------------
// Pass 1 — fetch and parse
// ---------------------------------------------------------------------------

const only = process.argv.slice(2);

const targets = [
  ...Object.entries(PAGES).map(([slug, path]) => ({ slug, path, template: false })),
  ...Object.entries(TEMPLATES).map(([slug, path]) => ({ slug, path, template: true })),
].filter((t) => only.length === 0 || only.includes(t.slug));

if (targets.length === 0) {
  console.error(`\nNo targets matched: ${only.join(' ')}\n`);
  process.exit(1);
}

const assets = new Map();
const parsed = [];

for (const target of targets) {
  const url = `${ORIGIN}${target.path === '/' ? '' : target.path}`;
  const res = await fetch(url, { headers: { 'user-agent': userAgent('port') } });
  if (!res.ok) {
    console.error(`FAIL  ${res.status}  ${url}`);
    process.exitCode = 1;
    continue;
  }
  const raw = deobfuscateCloudflareEmails(await res.text());

  const htmlTag = /<html([^>]*)>/i.exec(raw)?.[1] ?? '';
  const wfPage = /data-wf-page="([^"]*)"/.exec(htmlTag)?.[1];
  const lang = /\blang="([^"]*)"/.exec(htmlTag)?.[1] ?? 'en';

  const headStart = raw.indexOf('>', raw.indexOf('<head')) + 1;
  const head = raw.slice(headStart, raw.indexOf('</head>'));

  // <body>'s OWN attributes are load-bearing and vary by page. One site had
  // three variants across 94 pages: bare, `data-ix="full-opacity-on-load"`, and
  // one page carrying `order="payment"` that its own JS dispatches on.
  // Hardcoding one variant would add an IX2 opacity animation to the 69 pages
  // without it — and IX2 animates opacity FROM 0, so those pages render blank if
  // the runtime ever fails — while dropping the attribute the payment flow needs.
  // So: capture them per page and let the layout re-emit them.
  const bodyOpen = raw.indexOf('<body');
  const bodyStart = raw.indexOf('>', bodyOpen) + 1;
  const bodyAttrs = raw.slice(bodyOpen + 5, bodyStart - 1).trim() || undefined;
  const body = raw.slice(bodyStart, raw.lastIndexOf('</body>'));

  const spans = scanSpans(body);
  const nav = findShellSpan(spans, SHELL.nav);
  const footer = findShellSpan(spans, SHELL.footer);

  for (const [label, slot, span] of [['nav', SHELL.nav, nav], ['footer', SHELL.footer, footer]]) {
    if (!span) {
      console.error(`WARN  ${target.path}: no ${label} (${shellLabel(slot)}) found`);
    } else if (span.missing.length) {
      // A part listed in SHELL but absent here. Not fatal — footer composition
      // legitimately varies by template — but it changes the fragment, so it
      // will surface as a shell mismatch below. Say so now, where it is cheap.
      console.error(`WARN  ${target.path}: ${label} missing part(s) ${span.missing.join(', ')}`);
    }
  }

  // Keep the WHOLE body and punch out the shell subtrees, rather than slicing
  // between them — the nav is frequently nested inside the hero section.
  const cuts = [];
  if (nav) cuts.push({ ...nav, marker: '<!--wf:nav-->' });
  if (footer) cuts.push({ ...footer, marker: '<!--wf:footer-->' });
  cuts.sort((a, b) => a.start - b.start);

  let main = '';
  let cursor = 0;
  for (const cut of cuts) {
    main += body.slice(cursor, cut.start) + cut.marker;
    cursor = cut.end;
  }
  main += body.slice(cursor);

  parsed.push({
    slug: target.slug,
    path: target.path,
    template: target.template,
    wfPage,
    lang,
    bodyAttrs,
    // DECODED, like the metas below. The manifest holds real text, not HTML —
    // Astro escapes on output, so storing `&amp;` here yields `&amp;amp;` in
    // the <title> and the reader sees a literal "&amp;".
    title: decode(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(head)?.[1]?.trim() ?? '') || undefined,
    description: meta(head, 'description'),
    ogTitle: meta(head, 'og:title'),
    ogDescription: meta(head, 'og:description'),
    shell: nav && footer ? 'full' : nav ? 'nav' : 'bare',
    _main: localiseAssets(main, assets),
    _nav: nav ? localiseAssets(stripCurrent(body.slice(nav.start, nav.end)), assets) : undefined,
    _footer: footer ? localiseAssets(stripCurrent(body.slice(footer.start, footer.end)), assets) : undefined,
    _headNodes: tokenizeHead(stripWebflowHints(head))
      .filter((n) => !isPageData(n))
      .map((n) => localiseAssets(n, assets)),
  });

  console.log(`get   ${target.path}${target.template ? '  (template)' : ''}`);
}

if (parsed.length === 0) process.exit(1);

// ---------------------------------------------------------------------------
// Pass 2 — decide what is shared, then write
// ---------------------------------------------------------------------------

await mkdir(HTML_DIR, { recursive: true });
await mkdir(DATA_DIR, { recursive: true });

const full = only.length === 0;

/**
 * Shared nav/footer.
 *
 * On a FULL extract the first page's copy becomes the shared file and every
 * other page is checked against it. On a PARTIAL extract the existing shared
 * file is the reference. Either way a mismatch is a hard failure: silently
 * forking the nav is the kind of bug nobody notices for a month.
 */
for (const [label, key, file] of [
  ['nav', '_nav', 'nav.html'],
  ['footer', '_footer', 'footer.html'],
]) {
  const group = parsed.filter((p) => p[key]);
  if (group.length === 0) continue;

  const dest = join(HTML_DIR, file);
  const existing = full ? null : await readFile(dest, 'utf8').catch(() => null);
  const reference = existing ?? group[0][key];

  const wanted = shellSig(reference);
  for (const p of group) {
    if (shellSig(p[key]) !== wanted) {
      const got = shellSig(p[key]);
      let i = 0;
      while (i < wanted.length && wanted[i] === got[i]) i++;
      console.error(`\n${p.path}: ${label} differs from the shared ${file}.`);
      console.error(`  first divergence at ${i} (whitespace-normalised)`);
      console.error(`  want …${wanted.slice(Math.max(0, i - 60), i + 60)}`);
      console.error(`  got  …${got.slice(Math.max(0, i - 60), i + 60)}`);
      console.error(`\nRun a full extract (npm run extract) to re-derive it.\n`);
      process.exit(1);
    }
  }
  if (!existing) await writeFile(dest, reference, 'utf8');
}

/**
 * Shared head furniture: every node present on EVERY page extracted. Anything
 * else is page-specific and goes to head-extra.<slug>.html.
 *
 * Intersection rather than union, because a node only belongs in the shared
 * file if omitting it from one page would be wrong.
 */
let shared;
if (full) {
  const counts = new Map();
  for (const p of parsed) for (const n of new Set(p._headNodes)) counts.set(n, (counts.get(n) ?? 0) + 1);
  shared = parsed[0]._headNodes.filter((n) => counts.get(n) === parsed.length);
  await writeFile(join(HTML_DIR, 'head-custom.html'), shared.join('\n'), 'utf8');
} else {
  const existing = await readFile(join(HTML_DIR, 'head-custom.html'), 'utf8').catch(() => '');
  shared = tokenizeHead(existing);
}
const sharedSet = new Set(shared);

for (const p of parsed) {
  await writeFile(join(HTML_DIR, `main.${fileFor(p.slug)}.html`), p._main, 'utf8');

  const extra = p._headNodes.filter((n) => !sharedSet.has(n));
  const extraPath = join(HTML_DIR, `head-extra.${fileFor(p.slug)}.html`);
  if (extra.length) await writeFile(extraPath, extra.join('\n'), 'utf8');
  p.headExtra = extra.length > 0;
}

// Manifest. On a partial extract, merge over what is already there.
const manifestPath = join(DATA_DIR, 'pages.json');
const prior = (await exists(manifestPath))
  ? JSON.parse(await readFile(manifestPath, 'utf8'))
  : { pages: {}, assets: {} };

const manifest = {
  extractedFrom: ORIGIN,
  pages: { ...prior.pages },
  assets: { ...prior.assets, ...Object.fromEntries(assets) },
};

for (const p of parsed) {
  const { _main, _nav, _footer, _headNodes, slug, ...entry } = p;
  manifest.pages[slug] = entry;
}

await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

console.log(
  `\nok    ${parsed.length} page(s), ${Object.keys(manifest.assets).length} asset(s) referenced`,
);
console.log(`      next: npm run fetch:assets`);
