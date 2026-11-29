import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeCandidates, bit, ROWS } from '../src/engine/core.js';
import { TECHNIQUES, TECHNIQUE_KEYS, findTechnique, findAll, consequence } from '../src/engine/logic.js';
import { generateExercise, generate } from '../src/engine/generator.js';
import { t, tm } from '../src/i18n.js';
import { LOCALES, eachLanguage, assertRendered } from './locales.js';
import { Game } from '../src/game/game.js';

const rendered = [];
const checkSteps = (steps, solution) => {
  for (const s of steps) {
    rendered.push(s);
    if (s.place) assert.equal(s.place.digit, solution[s.place.cell], `${s.technique} : placement faux`);
    for (const e of s.eliminations) assert.notEqual(e.digit, solution[e.cell], `${s.technique} : élimine la solution`);
    assert.ok(s.place || s.eliminations.length, `${s.technique} : étape sans effet`);
    assert.ok(s.cells.length >= 1 && s.pattern && s.text, `${s.technique} : description incomplète`);
    assert.ok(consequence(s).k.startsWith('learn.conseq'));
  }
};

test('chaque technique a un nom et une fiche de cours complète dans chaque langue', () => {
  for (const [code, dict] of Object.entries(LOCALES)) {
    for (const k of TECHNIQUE_KEYS) {
      const l = dict.lessons[k];
      assert.ok(l && l.idea && l.spot && l.why && l.tip, `${code} ${k}`);
      assert.ok(dict.tech[k]?.name, `${code} ${k} : nom`);
      assert.ok(TECHNIQUES[k].level >= 1, k);
    }
  }
});

for (const t of TECHNIQUE_KEYS) {
  test(`technique ${t} : exercice trouvé et déductions justes`, () => {
    const ex = generateExercise(t, { seed: 4242 });
    assert.ok(ex, 'aucun exercice');
    const steps = findTechnique(t, ex.values, ex.cands);
    assert.ok(steps.length > 0);
    checkSteps(steps, ex.solution);
  });
}

test('détection globale juste et rapide sur des grilles difficiles', () => {
  for (let k = 0; k < 6; k++) {
    const g = generate('extreme', { seed: 77 + k });
    const cands = computeCandidates(g.puzzle);
    const t0 = performance.now();
    const all = findAll(g.puzzle, cands);
    assert.ok(performance.now() - t0 < 100, 'détection trop lente');
    for (const steps of Object.values(all)) checkSteps(steps, g.solution);
  }
});

test('paire nue vs paire cachée : conséquences distinctes', () => {
  // Ligne 1 artificielle : deux cases {3,8} → paire nue, on retire 3 et 8 ailleurs dans la ligne.
  const vals = new Array(81).fill(0);
  const cands = new Array(81).fill(0x1ff);
  cands[0] = bit(3) | bit(8); cands[1] = bit(3) | bit(8);
  const naked = findTechnique('nakedPair', vals, cands).find((s) => s.units.includes(0));
  assert.ok(naked);
  assert.deepEqual(naked.cells, [0, 1]);
  assert.ok(naked.eliminations.every((e) => e.cell > 1 && [3, 8].includes(e.digit)));
  // Paire cachée : 5 et 6 n'ont que deux places dans la ligne 1, parmi d'autres candidats.
  const c2 = new Array(81).fill(0x1ff & ~(bit(5) | bit(6)));
  c2[3] = 0x1ff; c2[7] = 0x1ff;
  const hidden = findTechnique('hiddenPair', vals, c2).find((s) => s.units.includes(0));
  assert.ok(hidden);
  assert.deepEqual(hidden.cells, [3, 7]);
  assert.ok(hidden.eliminations.every((e) => [3, 7].includes(e.cell) && ![5, 6].includes(e.digit)));
  assert.ok(ROWS[0].includes(3));
});

test('Game : candidats d’apprentissage et application annulable', () => {
  const ex = generateExercise('xWing', { seed: 9 });
  const g = new Game({ puzzle: ex.puzzle, solution: ex.solution, level: ex.level });
  g.values = ex.values.slice();
  const { vals, cands } = g.learningCandidates();
  const s = findTechnique('xWing', vals, cands)[0] || findTechnique('xWing', ex.values, ex.cands)[0];
  const before = JSON.stringify(g.corner);
  const r = g.applyLearningStep(s, ex.cands);
  assert.equal(r.type, 'eliminated');
  for (const { cell, digit } of s.eliminations) assert.equal(g.corner[cell] & bit(digit), 0);
  assert.ok(g.undo());
  assert.equal(JSON.stringify(g.corner), before);
});

test('textes du moteur (motif, raisonnement, conséquence) complets dans chaque langue', async () => {
  assert.ok(rendered.length > 50);
  const seen = new Set(rendered.map((s) => s.technique));
  for (const k of TECHNIQUE_KEYS) assert.ok(seen.has(k), `aucune étape ${k} rendue`);
  await eachLanguage((code) => {
    for (const s of rendered) {
      assertRendered(assert, tm(s.pattern), `${code} ${s.technique} motif`);
      assertRendered(assert, tm(s.text), `${code} ${s.technique} raisonnement`);
      assertRendered(assert, tm(consequence(s)), `${code} ${s.technique} conséquence`);
      assertRendered(assert, t(`tech.${s.technique}.name`), `${code} ${s.technique} nom`);
    }
  });
});
