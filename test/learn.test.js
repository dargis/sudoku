import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeCandidates, bit, ROWS, UNITS, BOXES, popcount } from '../src/engine/core.js';
import { TECHNIQUES, TECHNIQUE_KEYS, findTechnique, findAll, consequence } from '../src/engine/logic.js';
import { generateExercise, generate } from '../src/engine/generator.js';
import { t, tm } from '../src/i18n.js';
import { LOCALES, eachLanguage, assertRendered } from './locales.js';
import { Game, noteContradictions } from '../src/game/game.js';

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

/** Partie d'exercice : notes de départ visibles fournies par l'exercice. */
function exerciseGame(tech, seed) {
  const ex = generateExercise(tech, { seed });
  const g = new Game({ puzzle: ex.puzzle, solution: ex.solution, level: ex.level });
  g.values = ex.values.slice();
  g.corner = ex.cands.map((c, i) => (ex.values[i] ? 0 : c));
  return { ex, g };
}
/** Analyse telle que le mode Apprentissage la fait (notes visibles uniquement). */
function analyse(g) {
  const st = g.learningCandidates();
  return { ...st, res: g.visibleSteps(findAll(st.vals, st.cands, { maxPer: 12 }), st.shown) };
}
/** Aucune étape n'utilise un candidat que le joueur ne voit pas, ni une case dont les notes sont fausses. */
function assertOnlyVisible(g, res, shown) {
  const bad = (c) => shown[c] && !(shown[c] & bit(g.solution[c]));
  for (const steps of Object.values(res)) {
    for (const s of steps) {
      if (!['nakedSingle', 'nakedPair', 'nakedTriple', 'nakedQuad', 'xyWing', 'xyzWing', 'uniqueRectangle'].includes(s.technique)) {
        const units = ['pointing', 'claiming'].includes(s.technique) ? s.units.slice(0, 1) : s.units;
        for (const u of units) for (const c of UNITS[u]) assert.ok(!bad(c), `${s.technique} : s'appuie sur des notes fausses en ${c}`);
      }
      for (const c of s.cells) assert.ok(!bad(c), `${s.technique} : motif sur des notes fausses en ${c}`);
      for (const { cell, digit } of s.pcands) {
        const isFreePlace = s.place && s.place.cell === cell && !shown[cell];
        assert.ok(isFreePlace || shown[cell] & bit(digit), `${s.technique} : candidat ${digit} invisible en ${cell}`);
      }
      for (const { cell, digit } of s.eliminations) assert.ok(shown[cell] & bit(digit), `${s.technique} : élimine une note invisible`);
      if (s.place) assert.equal(s.place.digit, g.solution[s.place.cell]);
      for (const e of s.eliminations) assert.notEqual(e.digit, g.solution[e.cell]);
    }
  }
}

test('Game : candidats d’apprentissage et application annulable', () => {
  const { g } = exerciseGame('xWing', 9);
  const { res, shown } = analyse(g);
  assert.ok(res.xWing?.length, 'X-Wing visible avec les notes de l’exercice');
  const s = res.xWing[0];
  const before = JSON.stringify(g.corner);
  const r = g.applyLearningStep(s, shown);
  assert.equal(r.type, 'eliminated');
  assert.equal(r.count, s.eliminations.length);
  for (const { cell, digit } of s.eliminations) assert.equal(g.corner[cell] & bit(digit), 0);
  // Rien d'autre n'a changé : exactement ce qui a été montré.
  const diff = JSON.parse(before).map((m, i) => m ^ g.corner[i]).filter(Boolean).length;
  assert.equal(diff, new Set(s.eliminations.map((e) => e.cell)).size);
  assert.ok(g.undo());
  assert.equal(JSON.stringify(g.corner), before);
});

test('apprentissage : sans aucune note, aucune technique n’est inventée', () => {
  const p = generate('hard', { seed: 31 });
  const g = new Game({ puzzle: p.puzzle, solution: p.solution, level: 'hard' });
  const { res, info } = analyse(g);
  assert.equal(info.noted, 0);
  assert.ok(info.missingNotes > 0);
  // Seules restent les déductions qui ne reposent que sur les chiffres posés.
  for (const k of Object.keys(res)) assert.ok(['fullHouse', 'hiddenSingle'].includes(k), `${k} proposé sans notes`);
  for (const steps of Object.values(res)) for (const s of steps) { assert.ok(s.place); assert.equal(s.place.digit, g.solution[s.place.cell]); }
});

test('apprentissage : notes partielles, seules les cases notées servent', () => {
  for (const tech of ['xWing', 'nakedPair', 'hiddenPair', 'xyWing', 'swordfish']) {
    const { g } = exerciseGame(tech, 21);
    // On efface les notes d'environ un tiers des cases vides.
    let k = 0;
    for (let i = 0; i < 81; i++) if (!g.values[i] && k++ % 3 === 0) g.corner[i] = 0;
    const { res, shown, info } = analyse(g);
    assert.ok(info.missingNotes > 0);
    assertOnlyVisible(g, res, shown);
    for (const steps of Object.values(res)) for (const s of steps) for (const c of s.cells) {
      if (!g.values[c] && !(s.place && s.place.cell === c)) assert.ok(shown[c], `${s.technique} : case ${c} sans notes dans le motif`);
    }
  }
});

test('apprentissage : notes erronées et notes en conflit, aucune étape fausse', () => {
  const { g } = exerciseGame('xWing', 9);
  // Note qui exclut le bon chiffre dans quelques cases.
  let wrong = 0;
  for (let i = 0; i < 81 && wrong < 4; i++) {
    if (!g.values[i] && popcount(g.corner[i]) > 2) { g.corner[i] &= ~bit(g.solution[i]); wrong++; }
  }
  // Note qui contredit un chiffre posé dans la même ligne.
  const cell = g.values.findIndex((v, i) => !v && ROWS[Math.floor(i / 9)].some((c) => g.values[c]));
  const placed = g.values[ROWS[Math.floor(cell / 9)].find((c) => g.values[c])];
  g.corner[cell] |= bit(placed);
  const { res, shown, info } = analyse(g);
  assert.equal(info.excludesSolution, wrong);
  assert.ok(info.conflicts.some((c) => c.cell === cell && c.digit === placed));
  assertOnlyVisible(g, res, shown);
});

test('apprentissage : toutes les techniques d’exercice restent visibles avec leurs notes de départ', () => {
  for (const tech of TECHNIQUE_KEYS) {
    const { g } = exerciseGame(tech, 4242);
    const { res, shown } = analyse(g);
    assert.ok(res[tech]?.length, `${tech} : introuvable avec les notes de l’exercice`);
    assertOnlyVisible(g, res, shown);
  }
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

test('apprentissage : le singleton caché de la capture n’est plus proposé (notes incomplètes dans le bloc)', () => {
  // Bloc 7 : une case sans notes, et des cases dont les notes oublient le bon chiffre (dont le 8).
  const p = generate('hard', { seed: 5 });
  const g = new Game({ puzzle: p.puzzle, solution: p.solution, level: 'hard' });
  g.fastNotes();
  const box = BOXES[6];
  const empties = box.filter((c) => !g.values[c]);
  assert.ok(empties.length >= 3);
  const [target, ...others] = empties;
  const d = g.solution[target];
  // Le joueur a « oublié » le bon chiffre dans une autre case du bloc, et retiré d de toutes les autres.
  for (const c of others) g.corner[c] &= ~bit(d);
  const victim = others.find((c) => g.solution[c] !== d);
  g.corner[victim] = bit(d === 9 ? 1 : 9) & ~bit(g.solution[victim]) || bit(((g.solution[victim]) % 9) + 1);
  g.corner[target] = 0;
  const { res, shown } = analyse(g);
  for (const s of res.hiddenSingle || []) assert.ok(!(s.units.includes(24) && s.place.cell === target), 'singleton caché fondé sur des notes fausses');
  assertOnlyVisible(g, res, shown);
});

test('apprentissage : une paire nue reste proposée malgré des notes incomplètes ailleurs dans l’unité', () => {
  const { g } = exerciseGame('nakedPair', 4242);
  const before = analyse(g).res.nakedPair;
  assert.ok(before?.length);
  const s0 = before[0];
  const u = s0.units[0];
  // Ailleurs dans l'unité : une case sans notes, et une autre dont les notes oublient le bon chiffre.
  const others = UNITS[u].filter((c) => !g.values[c] && !s0.cells.includes(c));
  const keep = others.filter((c) => s0.eliminations.some((e) => e.cell === c));
  const spare = others.filter((c) => !keep.includes(c));
  if (spare[0] != null) g.corner[spare[0]] = 0;
  if (spare[1] != null) g.corner[spare[1]] &= ~bit(g.solution[spare[1]]) || g.corner[spare[1]];
  const after = analyse(g);
  assert.ok((after.res.nakedPair || []).some((s) => s.cells.join() === s0.cells.join()), 'paire nue toujours proposée');
  assertOnlyVisible(g, after.res, after.shown);
});


test('apprentissage : pas de singleton nu quand deux cases de la même ligne n’ont plus que le même candidat (capture)', () => {
  // Grille de la capture : ligne 1 = 4 2 6 9 . . . 7 3, L1C5 et L1C6 n'ont plus que la note 5.
  const puzzle = [...'4269...733....4.291..23.654741..3...2.3.7..419....273.83..26.1.51.8..3..6..3.14..'].map((c) => (c === '.' ? 0 : +c));
  const solution = [...'426915873358764129179238654741583296283679541965142738837426915514897362692351487'].map(Number);
  const g = new Game({ puzzle, solution, level: 'extreme' });
  g.fastNotes();
  const [c5, c6, c7] = [4, 5, 6];
  g.corner[c5] = bit(5); g.corner[c6] = bit(5); g.corner[c7] = bit(1) | bit(8);
  // Avant la correction : « Singleton nu : L1C6 n'a plus qu'un seul candidat (5) » était proposé.
  const { res, shown, info } = analyse(g);
  assert.ok(info.contradictions.some((x) => x.type === 'twin' && x.digit === 5 && x.cells.join() === '4,5' && x.unit === 0));
  for (const steps of Object.values(res)) {
    for (const s of steps) {
      const touched = [...s.cells, ...s.pcands.map((p) => p.cell), ...s.eliminations.map((e) => e.cell), ...(s.place ? [s.place.cell] : [])];
      assert.ok(!touched.some((c) => c < 9), `${s.technique} : s'appuie sur la ligne 1 contradictoire`);
    }
  }
  assert.ok(!(res.nakedSingle || []).some((s) => s.place.cell === c6), 'singleton nu impossible en L1C6');
  assertOnlyVisible(g, res, shown);
  // Notes corrigées (L1C5 = {1, 8}) : le singleton nu en L1C6 redevient légitime.
  g.corner[c5] = bit(1) | bit(8);
  const fixed = analyse(g);
  assert.equal(fixed.info.contradictions.length, 0);
  assert.ok((fixed.res.nakedSingle || []).some((s) => s.place.cell === c6 && s.place.digit === 5));
});

test('apprentissage : un chiffre sans aucune place dans une unité notée est signalé', () => {
  const vals = new Array(81).fill(0);
  const shown = new Array(81).fill(0);
  for (const c of ROWS[0]) shown[c] = 0x1ff & ~bit(7);
  const x = noteContradictions(vals, shown);
  assert.ok(x.some((k) => k.type === 'nowhere' && k.unit === 0 && k.digit === 7));
  // Une case sans notes : rien n'est affirmé sur l'unité.
  shown[3] = 0;
  assert.ok(!noteContradictions(vals, shown).some((k) => k.type === 'nowhere' && k.unit === 0));
});

test('grille Extrême de la capture : bloquée avant les chaînes, débloquée par AIC, chaîne XY et Coloriage 3D', () => {
  const vals = [...'426905073300064029100230654741003200203070041900002730830026010510800360600351400'].map(Number);
  const solution = [...'426915873358764129179238654741583296283679541965142738837426915514897362692351487'].map(Number);
  const notes = {
    4: '18', 6: '18', 10: '57', 11: '578', 12: '17', 15: '18', 19: '789', 20: '789', 23: '78',
    30: '56', 31: '89', 34: '89', 35: '56', 37: '568', 39: '56', 41: '89', 42: '59',
    46: '568', 47: '58', 48: '14', 49: '14', 53: '568', 56: '479', 57: '47', 60: '59', 62: '57',
    65: '247', 67: '49', 68: '79', 71: '27', 73: '79', 74: '279', 79: '89', 80: '278',
  };
  const cands = new Array(81).fill(0);
  for (const [c, ds] of Object.entries(notes)) for (const d of ds) cands[c] |= bit(Number(d));
  const res = findAll(vals, cands);
  const older = TECHNIQUE_KEYS.slice(0, TECHNIQUE_KEYS.indexOf('xChain') + 1);
  assert.deepEqual(older.filter((t) => res[t]), [], 'aucune des 22 premières techniques ne s’applique');
  for (const t of ['xyChain', 'medusa3d', 'aic']) assert.ok(res[t]?.length, `${t} absent`);
  for (const steps of Object.values(res)) checkSteps(steps, solution);
  // La chaîne de l'analyse : (5)L5C7 = (9)L5C7 − (9)L5C6 = (9)L8C6 − (7)L8C6 = (7)L7C4 − (7)L7C9 = (5)L7C9 retire le 5 de L7C7.
  assert.ok(res.aic.some((s) => s.eliminations.some((e) => e.cell === 60 && e.digit === 5)));
});

test('singleton nu : le raisonnement ne prétend pas que les huit autres chiffres sont posés quand ce sont les notes qui l’ont réduit (capture L3C9)', async () => {
  // Grille Expert de la capture : L3C9 n'a que la note 6, mais rien de posé n'exclut le 7.
  const puzzle = [...'.5863....6..5..8..94.28.5..8964253714271639583158...4.....52.83.....8..558..4619.'].map((c) => (c === '.' ? 0 : +c));
  const solution = [...'258634719673591824941287536896425371427163958315879642169752483734918265582346197'].map(Number);
  const g = new Game({ puzzle, solution, level: 'expert' });
  const C = (r, c) => (r - 1) * 9 + c - 1;
  const notes = { '1,1': [7], '1,6': [4], '1,9': [4, 9], '2,2': [7], '2,6': [4], '2,8': [3], '2,9': [4, 9], '3,8': [3, 6], '3,9': [6],
    '6,5': [7, 9], '6,6': [7, 9], '6,7': [2], '6,9': [2], '7,2': [6], '7,3': [4, 9], '7,7': [4], '8,2': [6], '8,3': [4, 9], '8,4': [3], '8,7': [4], '9,4': [3] };
  for (const [k, ds] of Object.entries(notes)) { const [r, c] = k.split(',').map(Number); g.corner[C(r, c)] = ds.reduce((m, d) => m | bit(d), 0); }
  const { res } = analyse(g);
  const s = (res.nakedSingle || []).find((x) => x.place.cell === C(3, 9));
  assert.ok(s, 'singleton nu en L3C9');
  // Avant la correction : « Les huit autres chiffres sont déjà présents dans la ligne, la colonne ou le bloc de L3C9 ».
  assert.equal(s.text.k, 'tech.nakedSingle.whyNotes');
  assert.deepEqual(s.text.p.gone.$d, [7]);
  await eachLanguage((code) => {
    const txt = tm(s.text);
    assertRendered(assert, txt, `${code} nakedSingle.whyNotes`);
    assert.ok(txt.includes('7') && txt.includes('6'), `${code} : ${txt}`);
  });
  // Un vrai singleton nu (huit chiffres posés autour) garde l'explication habituelle.
  const vals = solution.slice(); vals[0] = 0;
  const real = findTechnique('nakedSingle', vals, computeCandidates(vals))[0];
  assert.equal(real.text.k, 'tech.nakedSingle.why');
});
