// Builds the game into dist/ (what Cloudflare serves, wrangler.jsonc):
//   dist/main.js       js/main.js and everything it imports, three.js included, bundled by esbuild
//   dist/index.html    the page
//   dist/sounds/       the clips (ElevenLabs, tools/sounds/)
// and dist/single.html: one self-contained page (script inlined) for previews and artifacts.
//   node build.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = path.dirname(fileURLToPath(import.meta.url)), dist = path.join(root, 'dist');
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(path.join(dist, 'sounds'), { recursive: true });

await build({ entryPoints: [path.join(root, 'js/main.js')], bundle: true, format: 'esm', minify: true, outfile: path.join(dist, 'main.js'), target: 'es2020', logLevel: 'warning' });
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
fs.writeFileSync(path.join(dist, 'index.html'), html);
for (const f of fs.readdirSync(path.join(root, 'sounds'))) fs.copyFileSync(path.join(root, 'sounds', f), path.join(dist, 'sounds', f));
const js = fs.readFileSync(path.join(dist, 'main.js'), 'utf8').replace(/<\/script/gi, '<\\/script');
fs.writeFileSync(path.join(dist, 'single.html'), html.replace('<script type="module" src="main.js"></script>', () => `<script type="module">${js}</script>`));
// the style test: a separate page (style.html), and a single-file copy for previews
await build({ entryPoints: [path.join(root, 'js/style.js')], bundle: true, format: 'esm', minify: true, outfile: path.join(dist, 'style.js'), target: 'es2020', logLevel: 'warning' });
const shtml = fs.readFileSync(path.join(root, 'style.html'), 'utf8');
fs.writeFileSync(path.join(dist, 'style.html'), shtml);
const sjs = fs.readFileSync(path.join(dist, 'style.js'), 'utf8').replace(/<\/script/gi, '<\\/script');
fs.writeFileSync(path.join(dist, 'style-single.html'), shtml.replace('<script type="module" src="style.js"></script>', () => `<script type="module">${sjs}</script>`));
console.log('built dist/ (' + (fs.statSync(path.join(dist, 'main.js')).size / 1024).toFixed(0) + ' KB of script)');
