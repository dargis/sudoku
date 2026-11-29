import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { detectLanguage, resolveLanguage, t, setLanguage, getLanguage, FALLBACK } from '../src/i18n.js';
import { TECHNIQUE_KEYS, TECHNIQUES } from '../src/engine/logic.js';
import { LEVEL_KEYS } from '../src/engine/generator.js';
import { INDEX, LOCALES } from './locales.js';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const CODES = INDEX.map((l) => l.code);

/** Aplatit un dictionnaire : { 'a.b': valeur }. Un objet de pluriel ({one, other…}) reste une feuille. */
const PLURAL = new Set(['zero', 'one', 'two', 'few', 'many', 'other']);
function flatten(o, pre = '', out = {}) {
  for (const [k, v] of Object.entries(o)) {
    const key = pre ? `${pre}.${k}` : k;
    if (v && typeof v === 'object' && !Object.keys(v).every((x) => PLURAL.has(x))) flatten(v, key, out);
    else out[key] = v;
  }
  return out;
}
const placeholders = (v) => new Set((typeof v === 'string' ? [v] : Object.values(v)).flatMap((s) => [...s.matchAll(/\{([a-zA-Z]\w*)\}/g)].map((m) => m[1])));
const FLAT = Object.fromEntries(CODES.map((c) => [c, flatten(LOCALES[c])]));

// ---------------------------------------------------------------- Fichiers de langue
test('index des langues : FR et EN, anglais présent (langue de repli)', () => {
  assert.ok(CODES.includes('fr') && CODES.includes('en'));
  assert.ok(CODES.includes(FALLBACK));
  for (const l of INDEX) assert.ok(l.name && ['ltr', 'rtl'].includes(l.dir), l.code);
});

test('toutes les clés existent dans toutes les langues, avec les mêmes paramètres', () => {
  const ref = FLAT[FALLBACK];
  for (const code of CODES) {
    const d = FLAT[code];
    const missing = Object.keys(ref).filter((k) => !(k in d));
    const extra = Object.keys(d).filter((k) => !(k in ref));
    assert.deepEqual(missing, [], `${code} : clés manquantes`);
    assert.deepEqual(extra, [], `${code} : clés en trop`);
    for (const k of Object.keys(ref)) {
      assert.deepEqual([...placeholders(d[k])].sort(), [...placeholders(ref[k])].sort(), `${code} ${k} : paramètres différents`);
      if (typeof d[k] === 'object') assert.ok('other' in d[k], `${code} ${k} : forme « other » requise`);
    }
  }
});

test('aucune traduction vide (hors noms secondaires facultatifs)', () => {
  for (const code of CODES) {
    for (const [k, v] of Object.entries(FLAT[code])) {
      if (/^tech\.\w+\.alt$/.test(k)) continue;
      const vals = typeof v === 'string' ? [v] : Object.values(v);
      for (const s of vals) assert.ok(typeof s === 'string' && s.trim(), `${code} ${k} vide`);
    }
  }
});

// ---------------------------------------------------------------- Clés utilisées par le code
function srcFiles(dir = 'src/') {
  return readdirSync(new URL(dir, root)).flatMap((f) => {
    const p = dir + f;
    return statSync(new URL(p, root)).isDirectory() ? srcFiles(p + '/') : p.endsWith('.js') ? [p] : [];
  });
}
const SRC = srcFiles();

test('chaque clé citée dans le code et dans index.html existe', () => {
  const used = new Set();
  for (const f of SRC) {
    const s = read(f);
    for (const m of s.matchAll(/\bt\('([\w.]+)'/g)) used.add(m[1]);
    for (const m of s.matchAll(/\bk: '([\w.]+)'/g)) used.add(m[1]);
    for (const m of s.matchAll(/\$t: '([\w.]+)'/g)) used.add(m[1]);
    for (const m of s.matchAll(/\b(?:title|tk): '([a-z]+\.[\w.]+)'/g)) used.add(m[1]);
    for (const m of s.matchAll(/M\('([\w.]+)'/g)) used.add(`tech.${m[1]}`);
  }
  for (const m of read('index.html').matchAll(/data-i18n(?:-[a-z]+)?="([\w.]+)"/g)) used.add(m[1]);
  // Clés construites dynamiquement.
  for (const k of LEVEL_KEYS) used.add(`level.${k}`);
  for (const k of TECHNIQUE_KEYS) {
    used.add(`tech.${k}.name`); used.add(`tech.${k}.alt`);
    for (const f of ['idea', 'spot', 'why', 'tip']) used.add(`lessons.${k}.${f}`);
    used.add(`learn.levels.${TECHNIQUES[k].level}`);
  }
  for (const k of ['nakedPair', 'nakedTriple', 'nakedQuad', 'hiddenPair', 'hiddenTriple', 'hiddenQuad']) { used.add(`tech.${k}.pattern`); used.add(`tech.${k}.why`); }
  for (const f of ['idea', 'spot', 'why', 'tip']) used.add(`learn.fiche_${f}`);
  for (const k of ['auto', 'light', 'dark', 'contrast']) used.add(`settings.themes.${k}`);
  for (const k of ['game', 'visual', 'feel']) used.add(`settings.groups.${k}`);
  for (const m of read('src/main.js').matchAll(/'(\w+)'/g)) if (`settings.items.${m[1]}` in FLAT.en) used.add(`settings.items.${m[1]}`);
  for (const u of ['row', 'col', 'box', 'rows', 'cols', 'rowsOne', 'colsOne']) used.add(`unit.${u}`);
  used.add('cell.name'); used.add('color.blue'); used.add('color.orange');
  assert.ok(used.size > 250, `seulement ${used.size} clés détectées`);
  for (const code of CODES) {
    const missing = [...used].filter((k) => !(k in FLAT[code]));
    assert.deepEqual(missing, [], `${code} : clés utilisées mais absentes`);
  }
  // Chaque réglage du schéma a un libellé.
  const schema = /const SETTINGS_SCHEMA = \[([\s\S]*?)\n\];/.exec(read('src/main.js'))[1];
  for (const m of schema.matchAll(/'(\w+)'/g)) if (!['game', 'visual', 'feel'].includes(m[1])) assert.ok(`settings.items.${m[1]}` in FLAT.en, m[1]);
});

// ---------------------------------------------------------------- Aucune chaîne visible en dur
/** Retire les commentaires d'un source JS (approximation suffisante pour ce code). */
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1');
/** Retire les interpolations ${…} (imbriquées) d'un gabarit. */
function stripInterp(s) {
  let out = '', depth = 0;
  for (let i = 0; i < s.length; i++) {
    if (depth === 0 && s[i] === '$' && s[i + 1] === '{') { depth = 1; i++; out += ' '; continue; }
    if (depth) { if (s[i] === '{') depth++; else if (s[i] === '}') depth--; continue; }
    out += s[i];
  }
  return out;
}

test('aucune chaîne en dur avec accents dans le code source', () => {
  for (const f of SRC) {
    const s = stripComments(read(f));
    for (const m of s.matchAll(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g)) {
      assert.ok(!/[À-ÖØ-öø-ÿŒœ’«»]/.test(m[0]), `${f} : chaîne en dur ${m[0].slice(0, 80)}`);
    }
  }
});

test('aucun texte en dur dans le HTML généré par main.js', () => {
  const s = stripComments(read('src/main.js'));
  for (const m of s.matchAll(/`(?:[^`\\]|\\.)*`/g)) {
    const body = stripInterp(m[0]);
    for (const txt of body.matchAll(/>([^<>]*)</g)) {
      assert.ok(!/[A-Za-zÀ-ÿ]{2,}/.test(txt[1]), `main.js : texte en dur « ${txt[1].trim()} »`);
    }
    for (const a of body.matchAll(/\b(aria-label|title|placeholder|alt)="([^"]*)"/g)) {
      assert.ok(!/[A-Za-zÀ-ÿ]{2,}/.test(a[2]), `main.js : attribut ${a[1]} en dur « ${a[2]} »`);
    }
  }
  for (const m of s.matchAll(/toast\(\s*['"`]/g)) assert.fail(`main.js : toast en dur près de ${s.slice(m.index, m.index + 60)}`);
});

test('index.html : tous les textes et libellés passent par data-i18n', () => {
  const html = read('index.html').replace(/<!--[\s\S]*?-->/g, '');
  const body = html.slice(html.indexOf('<body'));
  for (const m of body.matchAll(/>([^<>]+)</g)) {
    const txt = m[1].trim();
    if (!txt || /^[\d\s·:–-]*$/.test(txt)) continue;
    assert.ok(['EN', 'Sudoku'].includes(txt), `index.html : texte en dur « ${txt} »`);
  }
  for (const m of html.matchAll(/<[^>]+\s(aria-label|title|placeholder)="([^"]+)"[^>]*>/g)) {
    assert.fail(`index.html : ${m[1]} en dur « ${m[2]} » (utiliser data-i18n-${m[1] === 'aria-label' ? 'aria' : m[1]})`);
  }
  assert.match(html, /<meta name="description" content="" data-i18n-content="app\.description">/);
});

// ---------------------------------------------------------------- Détection et persistance
test('détection de la langue du navigateur', () => {
  const sup = CODES;
  assert.equal(detectLanguage(['fr-CA'], sup), 'fr');
  assert.equal(detectLanguage(['fr-FR', 'en'], sup), 'fr');
  assert.equal(detectLanguage(['en-US'], sup), 'en');
  assert.equal(detectLanguage(['es-ES'], sup), null);
  assert.equal(detectLanguage(['es-ES', 'fr'], sup), 'fr');
  assert.equal(resolveLanguage({ preferred: ['es-ES'], supported: sup }), 'en');
  assert.equal(resolveLanguage({ preferred: [], supported: sup }), 'en');
  assert.equal(resolveLanguage({ preferred: ['fr-CA'], supported: sup }), 'fr');
});

test('priorité : ?lang= > choix mémorisé > navigateur', () => {
  const sup = CODES;
  assert.equal(resolveLanguage({ stored: 'en', preferred: ['fr-CA'], supported: sup }), 'en');
  assert.equal(resolveLanguage({ stored: 'fr', preferred: ['en-US'], supported: sup }), 'fr');
  assert.equal(resolveLanguage({ url: 'en', stored: 'fr', preferred: ['fr'], supported: sup }), 'en');
  assert.equal(resolveLanguage({ url: 'xx', stored: 'fr', preferred: ['en'], supported: sup }), 'fr');
  assert.equal(resolveLanguage({ stored: 'de', preferred: ['fr-BE'], supported: sup }), 'fr');
});

test('persistance du choix dans localStorage', async () => {
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  try {
    await setLanguage('fr');
    assert.equal(mem.get('sudoku:lang'), 'fr');
    assert.equal(getLanguage(), 'fr');
    await setLanguage('en', { persist: false });
    assert.equal(mem.get('sudoku:lang'), 'fr', 'persist:false ne doit pas écrire');
    assert.equal(resolveLanguage({ stored: mem.get('sudoku:lang'), preferred: ['en-US'], supported: CODES }), 'fr');
  } finally { delete globalThis.localStorage; await setLanguage('en', { persist: false }); }
});

// ---------------------------------------------------------------- t()
test('t() : interpolation, pluriels, paramètres typés et repli', async () => {
  await setLanguage('fr', { persist: false });
  assert.equal(t('editor.clues', { count: 0 }), '0 indice');
  assert.equal(t('editor.clues', { count: 1 }), '1 indice');
  assert.equal(t('editor.clues', { count: 24 }), '24 indices');
  assert.equal(t('cell.name', { r: 3, c: 7 }), 'L3C7');
  assert.equal(t('tech.hiddenSingle.pattern', { u: { $u: 9 }, d: 4 }), 'Dans la colonne 1, une seule case peut recevoir le 4.');
  assert.equal(t('learn.conseqElim', { parts: [{ $t: 'learn.conseqPart', p: { d: 5, cells: { $cs: [0, 1] } } }] }), 'On peut retirer le 5 de L1C1 et L1C2.');
  await setLanguage('en', { persist: false });
  assert.equal(t('editor.clues', { count: 1 }), '1 clue');
  assert.equal(t('editor.clues', { count: 0 }), '0 clues');
  assert.equal(t('cell.name', { r: 3, c: 7 }), 'R3C7');
  assert.equal(t('tech.claiming.why', { U: { $U: 2 }, d: 6, cells: { $cs: [18, 19, 20] }, b: 1 }).slice(0, 12), 'Row 3 must c');
  assert.equal(t('learn.conseqElim', { parts: [{ $t: 'learn.conseqPart', p: { d: 5, cells: { $cs: [0, 1, 2] } } }] }), 'You can remove 5 from R1C1, R1C2, and R1C3.');
  const warn = console.warn; let warned = '';
  console.warn = (m) => { warned = m; };
  try { assert.equal(t('does.not.exist'), 'does.not.exist'); } finally { console.warn = warn; }
  assert.match(warned, /missing key/);
});
