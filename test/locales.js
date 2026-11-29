// Aide de test : charge les fichiers de langue dans i18n.js sans navigateur (pas de fetch).
import { readFileSync } from 'node:fs';
import { registerLocale, setLanguage } from '../src/i18n.js';

const root = new URL('../locales/', import.meta.url);
export const INDEX = JSON.parse(readFileSync(new URL('index.json', root), 'utf8'));
export const LOCALES = Object.fromEntries(INDEX.map(({ code }) => [code, JSON.parse(readFileSync(new URL(`${code}.json`, root), 'utf8'))]));
for (const meta of INDEX) registerLocale(meta.code, LOCALES[meta.code], meta);

/** Exécute fn dans chaque langue. */
export async function eachLanguage(fn) {
  for (const { code } of INDEX) { await setLanguage(code, { persist: false, silent: true }); await fn(code); }
  await setLanguage('en', { persist: false, silent: true });
}
/** Vérifie qu'un message traduit est complet : pas de clé brute ni de paramètre non remplacé. */
export function assertRendered(assert, s, what) {
  assert.ok(typeof s === 'string' && s.length > 5, `${what} : texte vide`);
  assert.ok(!/\{[a-zA-Z]\w*\}/.test(s), `${what} : paramètre non remplacé dans « ${s} »`);
  assert.ok(!/\b(tech|learn|unit|cell|level|hint)\.[a-zA-Z]/.test(s), `${what} : clé brute dans « ${s} »`);
}
