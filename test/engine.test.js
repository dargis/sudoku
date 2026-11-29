import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseGrid, gridToString, PEERS, UNITS, findConflicts, computeCandidates, rng } from '../src/engine/core.js';
import { solve, countSolutions, randomSolvedGrid } from '../src/engine/solver.js';
import { rate, nextStep } from '../src/engine/logic.js';
import { generate, LEVELS, LEVEL_KEYS, dailySeed, classify } from '../src/engine/generator.js';
import { tm } from '../src/i18n.js';
import { eachLanguage, assertRendered } from './locales.js';

// Grille classique (solution unique connue).
const P = '530070000600195000098000060800060003400803001700020006060000280000419005000080079';
const S = '534678912672195348198342567859761423426853791713924856961537284287419635345286179';
// Grille « la plus difficile » d'Arto Inkala (unique, hors des techniques simples).
const INKALA = '800000000003600000070090200050007000000045700000100030001000068008500010090000400';
// Grille à solutions multiples.
const MULTI = '000000000000000000000000000000000000000000000000000000000000000000000000000000001';

const isValidSolution = (g) => UNITS.every((u) => new Set(u.map((i) => g[i])).size === 9 && u.every((i) => g[i] >= 1 && g[i] <= 9));

test('géométrie : 27 unités de 9 cases, 20 pairs par case', () => {
  assert.equal(UNITS.length, 27);
  assert.ok(UNITS.every((u) => u.length === 9));
  assert.ok(PEERS.every((p) => p.length === 20));
});

test('parseGrid / gridToString', () => {
  const g = parseGrid(P);
  assert.equal(g.length, 81);
  assert.equal(gridToString(g).replace(/\./g, '0'), P);
  assert.equal(parseGrid('123'), null);
  assert.deepEqual(parseGrid(P.replace(/0/g, '.')), g);
});

test('solveur : solution unique et correcte', () => {
  const r = solve(parseGrid(P));
  assert.equal(r.count, 1);
  assert.equal(r.solution.join(''), S);
});

test('solveur : grille d’Inkala', () => {
  const r = solve(parseGrid(INKALA));
  assert.equal(r.count, 1);
  assert.ok(isValidSolution(r.solution));
});

test('solveur : détecte les solutions multiples et les contradictions', () => {
  assert.equal(countSolutions(parseGrid(MULTI)), 2);
  const bad = parseGrid(P); bad[1] = 5; // deux 5 sur la ligne 1
  assert.equal(countSolutions(bad), 0);
  assert.equal(findConflicts(bad).length, 2);
});

test('grille complète aléatoire valide', () => {
  const rand = rng(42);
  for (let k = 0; k < 20; k++) assert.ok(isValidSolution(randomSolvedGrid(rand)));
});

test('candidats', () => {
  const c = computeCandidates(parseGrid(P));
  assert.equal(c[0], 0); // case donnée
  assert.ok(c[2] & (1 << 3)); // L1C3 peut être 4
});

test('solveur logique : résout une grille facile par singletons', () => {
  const r = rate(parseGrid(P));
  assert.ok(r.solved);
  assert.equal(r.values.join(''), S);
  assert.equal(r.maxLevel, 1);
});

test('solveur logique : Inkala dépasse les techniques connues', () => {
  const r = rate(parseGrid(INKALA));
  assert.equal(r.solved, false);
  assert.equal(r.maxLevel, 5);
});

test('chaque étape logique est cohérente avec la solution', async () => {
  const steps = [];
  const g = generate('expert', { seed: 7 });
  const vals = g.puzzle.slice();
  const cands = computeCandidates(vals);
  for (let k = 0; k < 300; k++) {
    const s = nextStep(vals, cands);
    if (!s) break;
    if (s.place) assert.equal(s.place.digit, g.solution[s.place.cell], s.technique);
    for (const e of s.eliminations) assert.notEqual(e.digit, g.solution[e.cell], `${s.technique} élimine à tort`);
    steps.push(s);
    if (s.place) { vals[s.place.cell] = s.place.digit; cands[s.place.cell] = 0; for (const p of PEERS[s.place.cell]) cands[p] &= ~(1 << (s.place.digit - 1)); }
    for (const e of s.eliminations) cands[e.cell] &= ~(1 << (e.digit - 1));
  }
  await eachLanguage(() => { for (const s of steps) { assertRendered(assert, tm(s.text), s.technique); assertRendered(assert, tm(s.pattern), s.technique); } });
});

for (const key of LEVEL_KEYS) {
  test(`générateur : niveau ${key} (unicité + calibrage)`, () => {
    for (let k = 0; k < 4; k++) {
      const g = generate(key, { seed: 1000 + k });
      assert.equal(countSolutions(g.puzzle), 1);
      assert.ok(isValidSolution(g.solution));
      assert.ok(g.puzzle.every((v, i) => !v || v === g.solution[i]));
      assert.ok(LEVELS[key].levels.includes(g.rating.maxLevel), `${key}: niveau ${g.rating.maxLevel}`);
      assert.equal(classify(g.puzzle).key, key);
    }
  });
}

test('générateur déterministe avec une graine (défi du jour)', () => {
  const seed = dailySeed(new Date(2026, 10, 29));
  assert.equal(generate('hard', { seed }).puzzle.join(''), generate('hard', { seed }).puzzle.join(''));
  assert.notEqual(dailySeed(new Date(2026, 10, 29)), dailySeed(new Date(2026, 10, 30)));
});
