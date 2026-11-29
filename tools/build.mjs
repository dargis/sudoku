// Construit dist/sudoku.html : l'application complète en un seul fichier autonome.
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const root = new URL('..', import.meta.url).pathname;
const js = await build({ entryPoints: [root + 'src/main.js'], bundle: true, format: 'iife', minify: true, write: false, target: 'es2020', logLevel: 'silent' });
const css = await build({ entryPoints: [root + 'src/styles.css'], bundle: true, minify: true, write: false, logLevel: 'silent' });
const icon = 'data:image/svg+xml;base64,' + Buffer.from(readFileSync(root + 'icons/icon.svg')).toString('base64');
// Fichiers de langue intégrés : i18n.js les lit dans window.__SUDOKU_LOCALES__ au lieu de fetch().
const index = JSON.parse(readFileSync(root + 'locales/index.json', 'utf8'));
const locales = { index };
for (const { code } of index) locales[code] = JSON.parse(readFileSync(root + `locales/${code}.json`, 'utf8'));
const localesJson = JSON.stringify(locales).replace(/</g, '\\u003c');
let html = readFileSync(root + 'index.html', 'utf8');
html = html
  .replace(/<link rel="manifest"[^>]*>\n?/, '')
  .replace(/<link rel="apple-touch-icon"[^>]*>\n?/, '')
  .replace('href="icons/icon.svg"', `href="${icon}"`)
  .replace('<link rel="stylesheet" href="src/styles.css">', () => `<style>${css.outputFiles[0].text}</style>`)
  .replace('<script type="module" src="src/main.js"></script>', () => `<script>window.__SUDOKU_SINGLE_FILE__=true;window.__SUDOKU_LOCALES__=${localesJson};</script><script>${js.outputFiles[0].text.replace(/<\/script/g, '<\\/script')}</script>`);
mkdirSync(root + 'dist', { recursive: true });
writeFileSync(root + 'dist/sudoku.html', html);
console.log(`dist/sudoku.html : ${(html.length / 1024).toFixed(0)} Ko`);
