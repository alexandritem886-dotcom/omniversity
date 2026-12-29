// Injects the built asset list into dist/sw.js so the PWA works offline.
import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const dist = resolve(here, '..', 'dist');

if (!existsSync(dist)) {
  console.error('postbuild: dist/ not found — run vite build first.');
  process.exit(1);
}

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    if (entry === 'sw.js') continue;
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

const files = walk(dist)
  .map((f) => relative(dist, f).split(sep).join('/'))
  .filter((f) => !f.endsWith('.map'))
  .sort();

// index.html first so the app shell is cached early.
files.sort((a, b) => (a === 'index.html' ? -1 : b === 'index.html' ? 1 : a.localeCompare(b)));

const precache = files.map((f) => `./${f}`);

let sw = readFileSync(join(dist, 'sw.js'), 'utf8');
if (!sw.includes('/*__PRECACHE__*/')) {
  console.error('postbuild: placeholder missing in dist/sw.js');
  process.exit(1);
}

const version = new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
sw = sw.replace(/\/\*__PRECACHE__\*\/\s*\[[\s\S]*?\]/, JSON.stringify(precache, null, 2));
sw = sw.replace('__SW_VERSION__', version);
const check = new Function(sw);
void check;
writeFileSync(join(dist, 'sw.js'), sw);

// Sanity: every icon referenced by the manifest must exist in dist.
const manifestPath = join(dist, 'manifest.webmanifest');
if (existsSync(manifestPath)) {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  for (const icon of manifest.icons ?? []) {
    const p = join(dist, icon.src.replace(/^\.\//, ''));
    if (!existsSync(p)) console.warn(`postbuild: manifest icon missing → ${icon.src}`);
  }
}

console.log(`postbuild: precached ${precache.length} files in dist/sw.js (v${version}).`);
