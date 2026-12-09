import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseGrid } from '../src/engine/core.js';
import { Game } from '../src/game/game.js';

const P = parseGrid('530070000600195000098000060800060003400803001700020006060000280000419005000080079');
const S = parseGrid('534678912672195348198342567859761423426853791713924856961537284287419635345286179');
const make = (o = {}) => new Game({ puzzle: P, solution: S, level: 'easy', ...o });
const wrongDigit = (i) => (S[i] % 9) + 1;

test('poser un bon chiffre', () => {
  const g = make();
  const r = g.place(2, 4);
  assert.equal(r.type, 'placed');
  assert.equal(g.values[2], 4);
});

test('les cases données sont verrouillées', () => {
  const g = make();
  assert.equal(g.place(0, 1).type, 'ignored');
  assert.equal(g.erase(0).type, 'ignored');
});

test('3 erreurs = partie perdue, seconde chance possible', () => {
  const g = make();
  for (const i of [2, 3, 5]) assert.equal(g.place(i, wrongDigit(i)).type, 'mistake');
  assert.equal(g.mistakes, 3);
  assert.equal(g.status, 'lost');
  assert.equal(g.place(6, S[6]).type, 'ignored');
  assert.ok(g.secondChance());
  assert.equal(g.status, 'playing');
  assert.equal(g.mistakes, 2);
});

test('mode zen : pas de limite d’erreurs', () => {
  const g = make({ maxMistakes: 0 });
  for (const i of [2, 3, 5, 6, 7]) g.place(i, wrongDigit(i));
  assert.equal(g.status, 'playing');
});

test('notes positionnelles et centrales indépendantes', () => {
  const g = make();
  g.toggleNote(2, 1, 'corner'); g.toggleNote(2, 4, 'corner'); g.toggleNote(2, 2, 'center');
  assert.equal(g.corner[2], 0b1001);
  assert.equal(g.center[2], 0b10);
  g.toggleNote(2, 1, 'corner');
  assert.equal(g.corner[2], 0b1000);
});

test('retrait automatique des notes à la pose', () => {
  const g = make();
  g.toggleNote(3, 4, 'corner'); g.toggleNote(3, 6, 'corner'); g.toggleNote(3, 4, 'center');
  g.place(2, 4); // L1C3 = 4, voit L1C4
  assert.equal(g.corner[3], 1 << 5);
  assert.equal(g.center[3], 0);
});

test('notes rapides = tous les candidats', () => {
  const g = make();
  assert.ok(g.fastNotes() > 0);
  for (let i = 0; i < 81; i++) {
    if (g.values[i]) assert.equal(g.corner[i], 0);
    else assert.ok(g.corner[i] & (1 << (S[i] - 1)));
  }
  assert.equal(g.fastNotes(), 0); // idempotent
});

test('annuler / rétablir', () => {
  const g = make();
  g.place(2, 4);
  g.toggleNote(3, 6);
  assert.ok(g.undo());
  assert.equal(g.corner[3], 0);
  assert.ok(g.undo());
  assert.equal(g.values[2], 0);
  assert.ok(!g.undo());
  assert.ok(g.redo());
  assert.equal(g.values[2], 4);
  g.toggleNote(5, 1); // nouvelle action : le futur est effacé
  assert.ok(!g.canRedo());
});

test('victoire et unités complétées', () => {
  const g = make();
  let last;
  for (let i = 0; i < 81; i++) if (!g.values[i]) last = g.place(i, S[i]);
  assert.ok(last.won);
  assert.equal(g.status, 'won');
  assert.equal(last.completed.length, 3);
});

test('indice : signale une erreur puis propose une étape juste', () => {
  const g = make();
  g.place(2, wrongDigit(2));
  assert.equal(g.hint().kind, 'error');
  g.erase(2);
  const h = g.hint();
  assert.equal(h.kind, 'step');
  assert.equal(h.reveal.digit, S[h.reveal.cell]);
  const r = g.reveal(h.reveal);
  assert.equal(r.type, 'placed');
  assert.equal(g.hintsUsed, 1);
});

test('sérialisation aller-retour', () => {
  const g = make();
  g.place(2, 4); g.toggleNote(3, 6, 'center'); g.elapsed = 12345;
  const h = Game.fromJSON(JSON.parse(JSON.stringify(g)));
  assert.deepEqual(h.values, g.values);
  assert.deepEqual(h.center, g.center);
  assert.equal(h.elapsed, 12345);
  assert.ok(h.undo());
});

test('notes groupées : ajout partout si une case n’a pas la note, une seule annulation', () => {
  const g = make();
  g.toggleNote(2, 4, 'corner');
  const r = g.toggleNoteMany([2, 3, 5, 0], 4, 'corner'); // 0 est une case donnée : ignorée
  assert.equal(r.added, true);
  assert.deepEqual(r.cells, [3, 5]);
  for (const i of [2, 3, 5]) assert.ok(g.corner[i] & (1 << 3));
  assert.equal(g.corner[0], 0);
  assert.ok(g.undo());
  assert.equal(g.corner[2], 1 << 3);
  assert.equal(g.corner[3], 0);
  assert.equal(g.corner[5], 0);
});

test('notes groupées : retrait partout si toutes les cases ont la note', () => {
  const g = make();
  g.toggleNoteMany([2, 3], 7, 'center');
  const r = g.toggleNoteMany([2, 3], 7, 'center');
  assert.equal(r.added, false);
  assert.equal(g.center[2], 0);
  assert.equal(g.center[3], 0);
  assert.equal(g.toggleNoteMany([0, 1], 7, 'center'), null); // que des cases données
});

test('effacement groupé : notes et chiffres erronés, une seule annulation', () => {
  const g = make({ maxMistakes: 0 });
  g.toggleNoteMany([3, 5], 2, 'corner');
  g.place(2, wrongDigit(2));
  g.place(6, S[6]); // bon chiffre : verrouillé
  const cells = g.eraseMany([0, 2, 3, 5, 6, 7]);
  assert.deepEqual(cells, [2, 3, 5]);
  assert.equal(g.values[2], 0);
  assert.equal(g.values[6], S[6]);
  assert.equal(g.corner[3], 0);
  g.undo();
  assert.equal(g.values[2], wrongDigit(2));
  assert.equal(g.corner[3], 1 << 1);
});
