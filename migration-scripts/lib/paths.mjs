/**
 * The repo's directory layout, resolved once.
 *
 * LAYOUT IS FIXED: the Astro app in `web/`, the Studio in `studio/`, deploy
 * orchestration and both Wrangler configs at the ROOT. Every script in this
 * engine assumes it. If the app sits elsewhere, change `WEB` here and nowhere
 * else — it used to be hardcoded in eight scripts and they drifted.
 *
 * WHY `distDir()` PROBES
 *
 * `@astrojs/cloudflare` moved the built site. Up to v13 a static build landed
 * in `dist/`; from v14 the browsable site is in `dist/client/` and `dist/server/`
 * sits beside it (empty when everything prerenders). Three checks — verify-port,
 * check-assets and check-sitemap — read the built output, and all three reported
 * "run npm run build first" against a build that had just succeeded. That failure
 * reads as a missing step rather than a stale path, which is why it cost a cycle
 * on every one of them.
 *
 * So: never name the output directory. Ask for it.
 */
import { access } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
export const WEB = join(ROOT, 'web');
export const STUDIO = join(ROOT, 'studio');
export const HTML_DIR = join(WEB, 'src/html');
export const DATA_DIR = join(WEB, 'src/data');
export const PUBLIC_DIR = join(WEB, 'public');

const exists = (p) => access(p).then(() => true, () => false);

/**
 * The directory holding the browsable built site, or `undefined` if there is no
 * build. Prefers `dist/client` (adapter v14+) and falls back to `dist` (v13 and
 * earlier, and any non-adapter static build).
 *
 * Callers should report the absence as "run npm run build first" — but only
 * after this has returned undefined, not because a guessed path was missing.
 */
export async function distDir(base = WEB) {
  const client = join(base, 'dist/client');
  if (await exists(client)) return client;
  const plain = join(base, 'dist');
  if (await exists(plain)) return plain;
  return undefined;
}

/**
 * The adapter's own generated Wrangler config, if it wrote one.
 *
 * v14 emits `dist/client/wrangler.json` declaring the bindings it needs (a
 * SESSION KV namespace, IMAGES). Read it rather than guessing at `main` and
 * `assets.directory` — see §8 of the skill.
 */
export async function adapterWranglerConfig(base = WEB) {
  const dist = await distDir(base);
  if (!dist) return undefined;
  const p = join(dist, 'wrangler.json');
  return (await exists(p)) ? p : undefined;
}
