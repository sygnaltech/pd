/**
 * Download every Webflow-hosted asset and rewrite the references to local ones.
 *
 *   node migration-scripts/localise-webflow-assets.mjs            # do it
 *   node migration-scripts/localise-webflow-assets.mjs --dry-run  # report only
 *
 * THIS IS THE STEP THAT ACTUALLY ENDS THE WEBFLOW DEPENDENCY.
 *
 * `fetch-webflow-assets.mjs` takes the CSS and JS bundles. It does NOT take
 * what those files and the ported HTML then REFERENCE, and that is the larger
 * half: images, favicons, and — most dangerous — the WOFF2 files for the site's
 * typeface, which are referenced from inside the ported stylesheet where no
 * HTML scan would ever find them.
 *
 * Leave this undone and the site keeps rendering right up until the Webflow
 * account lapses, at which point it loses its fonts, its logo, every arrow icon
 * and every photo, all at once, with no build failure to warn anybody.
 *
 * WHAT IT SCANS
 *
 *   src/html/*.html      the ported page fragments (incl. src, srcset, href)
 *   public/wf/css/*.css  url(...) references — fonts and background graphics
 *
 * WHAT IT WRITES
 *
 *   public/wf/assets/<hash>_<name>.<ext>   the downloaded files
 *   …and rewrites every reference to /wf/assets/<file>
 *
 * WHAT IT DOES NOT SCAN, AND WHY THAT BITES
 *
 * Your own `.astro` component source. Icon URLs transcribed from the live
 * markup while building card components live there, not in src/html, so they
 * survive this script untouched and `assets:check` is what catches them. Name
 * local asset paths in one module (the convention is src/lib/assets.ts) so
 * there is somewhere for that check to point at.
 *
 * NOT TOUCHED, deliberately:
 *   - CMS images. They are already in Sanity's CDN; the ingest uploaded them.
 *   - A Google Fonts loader (googleapis.com). Not Webflow, not shutting down
 *     with it. Still an external dependency — see §10 of the skill.
 *   - A third-party form endpoint. The live forms post there and always did.
 *   - Video already self-hosted off Webflow.
 *
 * IDEMPOTENT. Re-running after a re-extract re-localises only what came back
 * pointing at Webflow, and skips files already on disk.
 *
 * NOT IDEMPOTENT ACROSS A BUG FIX, WHICH IS THE THING TO KNOW. The rewrite
 * happens IN PLACE, so if the URL pattern was wrong on the first pass the
 * truncated paths are baked into src/html and the ported CSS — and re-running a
 * fixed localiser cannot repair them, because the Webflow URLs it would match
 * are gone. Recovery is `npm run extract` plus `npm run fetch:assets` again.
 * Run with `--dry-run` first and read the count.
 *
 * LAYOUT: paths come from lib/paths.mjs.
 */
import { mkdir, readFile, readdir, writeFile, access } from 'node:fs/promises';
import { join } from 'node:path';

import { userAgent } from './lib/ua.mjs';
import { HTML_DIR, PUBLIC_DIR } from './lib/paths.mjs';

const CSS_DIR = join(PUBLIC_DIR, 'wf/css');
const ASSET_DIR = join(PUBLIC_DIR, 'wf/assets');

const dryRun = process.argv.includes('--dry-run');

/**
 * Any Webflow-hosted URL.
 *
 * ONE PATTERN, AND IT NEVER STOPS AT `)`. This has been got wrong twice, in
 * opposite directions, and both times the symptom was a 403 from Webflow rather
 * than anything that pointed at the regex.
 *
 * Webflow filenames routinely contain parentheses — `IMG_2698 (1).avif`,
 * `photo (Medium).jpeg` — so any class excluding `)` truncates them mid-name.
 * The CSS branch used to exclude it on the theory that `url(...)` needs the
 * closing paren as a terminator. It does not: **Webflow quotes every `url()` it
 * emits** — 117 of 117 in one site's stylesheet — so the quote is always there
 * to stop at. A lazy match with a `(?=\))` lookahead does not rescue it either;
 * it halts at the same paren.
 *
 * Terminators, all of them: a literal quote, whitespace, `<` or `>`, or an
 * ENTITY-ENCODED quote. The last is the one that is easy to miss — Webflow
 * writes inline backgrounds as
 *
 *     style="background-image:url(&quot;https://cdn.prod.website-files.com/…&quot;)"
 *
 * and a pattern that does not stop at `&quot;` captures a URL ending in
 * `&quot;)`. 127 of those on one site's first pass.
 *
 * The entity case is handled by a lookahead rather than by decoding the file,
 * because the files on disk are VERBATIM Webflow HTML and must stay that way —
 * decoding to match would mean re-encoding to write, and that is a whole new
 * class of corruption. So one pattern serves both contexts.
 */
/**
 * WEBFLOW SERVES ASSETS FROM TWO HOSTS, NOT ONE.
 *
 * `website-files.com` is the obvious one. `d3e54v103j8qbb.cloudfront.net` is
 * Webflow's shared mirror, and it serves jQuery AND images — this site's
 * stylesheet pulls `/img/background-image.svg` from it twice.
 *
 * fetch-webflow-assets.mjs already knows about the mirror, but only for `.css`
 * and `.js`. Omitting it here was silent in the worst way: the SVG stays
 * pointing at Webflow's CDN, and `assets:check` did not flag it either because
 * its WEBFLOW_HOSTS pattern had the same blind spot. Both are fixed; keep them
 * in step.
 */
const WF_HOST = String.raw`https:\/\/(?:(?:[a-z0-9.-]*\.)?website-files\.com|d3e54v103j8qbb\.cloudfront\.net)\/`;
const ENTITY_QUOTE = String.raw`&(?:quot|apos|lsquo|rsquo|#34|#39|#x22|#x27);`;
/**
 * ONE MORE TERMINATOR: A COMMA THAT STARTS ANOTHER WEBFLOW URL.
 *
 * Webflow's BACKGROUND VIDEO element puts a comma-separated LIST of URLs in a
 * single attribute — the mp4 and the webm transcode of the same clip:
 *
 *   data-video-urls="https://…/clip-transcode.mp4,https://…/clip-transcode.webm"
 *
 * A comma is a legal URL character and is not whitespace or a quote, so the
 * character class swallows the separator and both URLs, producing one
 * impossible URL that Webflow answers with 403 — indistinguishable from a dead
 * asset, which is this scanner's signature failure. Two of these on one site,
 * on the two pages carrying a hero video.
 *
 * Stopping at EVERY comma would be wrong: a comma in a filename is legal and
 * does occur. So the lookahead is specifically a comma followed by another
 * Webflow host, which cannot be part of a filename. Same shape as the
 * ENTITY_QUOTE lookahead beside it, and it fixes the collect pass and the
 * rewrite pass at once because both drive off this one pattern.
 */
const WF_URL = new RegExp(
  `${WF_HOST}(?:(?!${ENTITY_QUOTE})(?!,${WF_HOST})[^"'\\s<>])+`,
  'gi',
);

/**
 * CSS IS SCANNED BY PARSING `url()`, NOT BY SCANNING FOR THE HOST.
 *
 * The comment above WF_URL used to assert that Webflow quotes every `url()` it
 * emits, so the quote is always there to stop at and the CSS branch needs no
 * paren handling. THAT IS FALSE WHEN WEBFLOW MINIFIES, which is the default:
 * the minifier strips the quotes. In this site's shared stylesheet it is 0 of
 * 43 quoted.
 *
 * On minified CSS that turns a host-anchored greedy scan into a disaster,
 * because minified CSS HAS NO WHITESPACE. `[^"'\s<>]` therefore never
 * terminates at the end of a URL — it eats `);background-position:50%;…` and
 * keeps going through subsequent rules and subsequent `url()`s. Against this
 * site's CSS it returned 19 multi-kilobyte blobs where there are 30 URLs, and
 * `trimUrl`'s paren-balancing cannot rescue a match that spans dozens of
 * balanced parens.
 *
 * It fails LOUDLY rather than destructively — every blob 400s or 403s and the
 * "nothing is rewritten if anything failed" guard below stops the run before
 * the in-place rewrite. That guard is the only reason this was a blocked
 * migration rather than a shredded stylesheet.
 *
 * So the CSS branch parses the token instead. The CSS grammar makes the
 * unquoted form unambiguous: inside an unquoted url-token, `(`, `)`,
 * whitespace and quotes MUST be backslash-escaped, so an UNESCAPED `)` is
 * always the terminator and `\(` is always a literal paren. That rule is what
 * the old pattern had no way to express.
 *
 * Three forms, in order: double-quoted, single-quoted, bare.
 */
const CSS_URL = /url\(\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|((?:[^\\()\s"']|\\.)*))\s*\)/gi;

/** Resolve CSS backslash escapes: `\(Medium\)` -> `(Medium)`. */
const cssUnescape = (s) => s.replace(/\\(.)/g, '$1');

const WF_HOST_ONLY = new RegExp(`^${WF_HOST}`, 'i');

/**
 * Every Webflow URL in a stylesheet, as `{ match, url }`.
 *
 * `match` is the whole `url(...)` token so the rewrite can replace it wholesale
 * and choose its own quoting, rather than trying to patch bytes inside it.
 */
function cssWebflowUrls(text) {
  const out = [];
  for (const m of text.matchAll(CSS_URL)) {
    const raw = m[1] ?? m[2] ?? m[3] ?? '';
    const url = cssUnescape(raw).trim();
    if (WF_HOST_ONLY.test(url)) out.push({ match: m[0], url });
  }
  return out;
}

/**
 * Trim a trailing `)` that belongs to an UNQUOTED `url(...)` rather than to the
 * filename.
 *
 * Webflow quotes every `url()` it emits, so in practice this never fires — but
 * hand-edited CSS in a Webflow embed can be unquoted, and the cost of being
 * wrong is a truncated filename reported as a 403. Parens are counted: a
 * trailing `)` is dropped only when it is unbalanced, so `photo%20(1).webp`
 * survives and `url(…/photo.webp)` does not keep the delimiter.
 */
function trimUrl(m) {
  let url = m;
  while (
    url.endsWith(')') &&
    (url.match(/\(/g) ?? []).length < (url.match(/\)/g) ?? []).length
  ) {
    url = url.slice(0, -1);
  }
  return url;
}

/**
 * Assets that CANNOT be fetched, with the reason.
 *
 * The real case this exists for: Webflow serves images pasted in from an
 * external editor under their own path prefix, and some of those 403 — with or
 * without a referer, from any client. Such an image is **already broken on the
 * live site**, so the migration inherits a broken image rather than creating
 * one.
 *
 * It is still rewritten to a local path. The alternative is keeping one live
 * reference to a host we are leaving, for an asset that does not load either
 * way — so the choice is between a broken local image and a broken remote one,
 * and the local one does not outlive the Webflow account. `npm run
 * assets:check` reports it as a KNOWN gap rather than a failure.
 *
 * Entries are `[/<url fragment>/, '<why it cannot be fetched>']`. Keep in step
 * with KNOWN_MISSING in migration-scripts/check-assets.mjs. Start empty; add only with a
 * reason, because a silent allowlist defeats the check.
 */
const UNFETCHABLE = new Map([]);

const unfetchableReason = (url) => {
  for (const [re, why] of UNFETCHABLE) if (re.test(url)) return why;
  return undefined;
};

const exists = (p) => access(p).then(() => true, () => false);

/**
 * Local filename for a Webflow asset URL.
 *
 * Webflow paths are `<siteId>/<24-hex-id>_<original name>.<ext>`, and that
 * hex id is unique per asset — so keeping the whole last segment is both
 * collision-proof and traceable back to the original. Percent-escapes are
 * decoded (`dark%20arrow.svg` -> `dark arrow.svg`) and spaces become hyphens,
 * because a space in a URL path is an avoidable source of trouble.
 */
function localName(url) {
  let last = url.split('?')[0].split('/').pop() ?? '';

  /**
   * DECODE REPEATEDLY, BECAUSE WEBFLOW FILENAMES ARE SOMETIMES DOUBLE-ENCODED.
   *
   * Several of these arrive as `%2520` — a percent-encoded percent sign. One
   * `decodeURIComponent` pass turns that into the literal four characters
   * `%20`, which is NOT whitespace, so a space-to-hyphen rule leaves it in the
   * filename. The file then lands on disk called
   * `…_PD%20Logo%201.png` while the HTML references the same string — and the
   * two look consistent right up until a BROWSER reads the reference, decodes
   * `%20` to a space, and asks the server for `…_PD Logo 1.png`, which does not
   * exist. A real 404 on a logo that appears on every page, with a filename
   * that matches perfectly when you diff the two strings by eye.
   *
   * `assets:check` catches it precisely because it decodes the reference the
   * way a browser would. Wrapped in try/catch: a name containing a bare `%`
   * that is not valid escape syntax makes decodeURIComponent throw.
   */
  for (let i = 0; i < 3; i += 1) {
    let next;
    try {
      next = decodeURIComponent(last);
    } catch {
      break;
    }
    if (next === last) break;
    last = next;
  }

  /**
   * THEN MAKE IT URL-SAFE, so the name on disk is byte-identical to the path in
   * the HTML and no encoding step can ever disagree about them.
   *
   * The original rule hyphenated whitespace only, on the reasoning that "a
   * space in a URL path is an avoidable source of trouble". That is right and
   * it stops one character short — every character that a browser or server
   * would percent-encode is the same source of the same trouble:
   *
   *   %   from a double-encoded name, as above
   *   [ ] Webflow emits these from duplicate uploads: `NZSCM logo[1].png`,
   *       `wilson car park (Medium)[1].JPG`. Brackets are not legal unencoded
   *       in a path, so browsers encode them and the request misses.
   *   / \ a percent-encoded path separator decodes back into a separator, and
   *       the download then dies with ENOENT naming a directory nobody asked
   *       for — Webflow's code-components host does this:
   *       `…/<id>%2Fmodule%2Fwf-manifest.json`. Flattened, because the flat
   *       layout is what `assets:check` walks and what `/wf/assets/<name>`
   *       assumes.
   *
   * Parentheses are deliberately NOT in the safe set either. They are legal
   * unencoded and browsers leave them alone, so they would work — but they are
   * the single most common cause of a mangled Webflow asset URL, and keeping
   * them buys nothing once the hex id already makes the name unique and
   * traceable.
   */
  return last.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/-{2,}/g, '-');
}

// --- collect -----------------------------------------------------------------

const htmlFiles = (await readdir(HTML_DIR)).filter((f) => f.endsWith('.html'));
const cssFiles = (await exists(CSS_DIR))
  ? (await readdir(CSS_DIR)).filter((f) => f.endsWith('.css'))
  : [];

// `kind` picks the scanner. HTML is scanned by host (attribute values are
// quote- or whitespace-terminated, so that is safe and handles `&quot;`); CSS
// is scanned by parsing `url()` tokens — see CSS_URL for why the two cannot
// share one pattern.
const sources = [
  ...htmlFiles.map((f) => ({ path: join(HTML_DIR, f), label: `src/html/${f}`, kind: 'html' })),
  ...cssFiles.map((f) => ({ path: join(CSS_DIR, f), label: `public/wf/css/${f}`, kind: 'css' })),
];

const urls = new Map(); // url -> local filename
const perFile = new Map(); // label -> count

for (const source of sources) {
  const text = await readFile(source.path, 'utf8');
  const found =
    source.kind === 'css'
      ? cssWebflowUrls(text).map((h) => h.url)
      : (text.match(WF_URL) ?? []).map(trimUrl);
  if (found.length) perFile.set(source.label, found.length);
  for (const url of found) urls.set(url, localName(url));
}

if (urls.size === 0) {
  console.log('\nok    nothing left on Webflow — no references found\n');
  process.exit(0);
}

console.log(`\n${urls.size} distinct Webflow asset(s) referenced from ${perFile.size} file(s):\n`);
for (const [label, n] of [...perFile].sort((a, b) => b[1] - a[1])) {
  console.log(`  ${String(n).padStart(4)}  ${label}`);
}

// A font referenced only from inside the CSS is the one nobody notices.
const fonts = [...urls.values()].filter((n) => /\.(woff2?|ttf|otf|eot)$/i.test(n));
if (fonts.length) {
  console.log(`\n  ${fonts.length} font file(s): ${fonts.join(', ')}`);
}

if (dryRun) {
  console.log('\n--dry-run: nothing downloaded, nothing rewritten\n');
  process.exit(0);
}

// --- download ----------------------------------------------------------------

await mkdir(ASSET_DIR, { recursive: true });

let fetched = 0;
let skipped = 0;
const failures = [];
const known = []; // declared-unfetchable, rewritten anyway

await Promise.all(
  [...urls].map(async ([url, name]) => {
    const dest = join(ASSET_DIR, name);
    if (await exists(dest)) {
      skipped++;
      return;
    }
    try {
      const res = await fetch(url, { headers: { 'user-agent': userAgent('localise') } });
      if (!res.ok) {
        const why = unfetchableReason(url);
        if (why) known.push(`${res.status}  ${name}\n      ${why}`);
        else failures.push(`${res.status}  ${url}`);
        return;
      }
      await writeFile(dest, Buffer.from(await res.arrayBuffer()));
      fetched++;
    } catch (err) {
      failures.push(`${err.message}  ${url}`);
    }
  }),
);

console.log(`\ndownloaded ${fetched}, already present ${skipped}`);

if (known.length) {
  console.log(`\n${known.length} declared-unfetchable, rewritten locally anyway:`);
  for (const k of known) console.log(`  ${k}`);
}

if (failures.length) {
  // Nothing is rewritten if anything failed. A half-localised site is worse
  // than one that is still fully on Webflow: it looks finished.
  console.error(`\n${failures.length} FAILED — nothing rewritten:\n`);
  for (const f of failures) console.error(`  ${f}`);
  console.error('');
  process.exit(1);
}

// --- rewrite -----------------------------------------------------------------

let rewritten = 0;
for (const source of sources) {
  const text = await readFile(source.path, 'utf8');
  let next;
  if (source.kind === 'css') {
    // Replace the whole `url(...)` token and ALWAYS EMIT IT QUOTED.
    //
    // `localName` keeps the original filename, so a local path can contain
    // parentheses and spaces-turned-hyphens — `191016173-(Medium).jpg`. In an
    // unquoted CSS url-token those parens would have to be backslash-escaped,
    // and re-deriving that escaping correctly is exactly the kind of thing
    // that goes wrong silently. Quoting sidesteps it: inside a quoted
    // url-token no character needs escaping, and the result is valid CSS
    // whether or not the input was quoted.
    next = text.replace(CSS_URL, (m) => {
      const raw = /^url\(\s*["']/.test(m)
        ? m.replace(/^url\(\s*["']/, '').replace(/["']\s*\)$/, '')
        : m.replace(/^url\(\s*/, '').replace(/\s*\)$/, '');
      const url = cssUnescape(raw).trim();
      if (!WF_HOST_ONLY.test(url)) return m;
      return `url("/wf/assets/${urls.get(url) ?? localName(url)}")`;
    });
  } else {
    // Any trailing delimiter `trimUrl` removed is put back verbatim, so an
    // unquoted `url(…)` keeps its closing paren.
    next = text.replace(WF_URL, (m) => {
      const url = trimUrl(m);
      return `/wf/assets/${urls.get(url) ?? localName(url)}${m.slice(url.length)}`;
    });
  }
  if (next !== text) {
    await writeFile(source.path, next, 'utf8');
    rewritten++;
  }
}

console.log(`rewrote ${rewritten} file(s)`);
console.log(`\nok    nothing in src/html or the ported CSS points at Webflow any more`);
console.log(`      re-run \`npm run build\` and \`npm run assets:check\`\n`);
