// Solveur « humain » : applique des techniques de déduction nommées.
// Sert à noter la difficulté des grilles et à produire des indices expliqués.
import {
  UNITS, ROWS, COLS, BOXES, PEERS, rowOf, colOf, boxOf, bit, popcount, digitsOf,
  singleDigit, cellName, unitName, sees, computeCandidates,
} from './core.js';

/** Catalogue des techniques, par niveau de difficulté croissant. */
export const TECHNIQUES = {
  fullHouse: { name: 'Dernière case libre', level: 1 },
  hiddenSingle: { name: 'Singleton caché', level: 1 },
  nakedSingle: { name: 'Singleton nu', level: 1 },
  pointing: { name: 'Paire/triplet pointant', level: 2 },
  claiming: { name: 'Réduction ligne/bloc', level: 2 },
  nakedPair: { name: 'Paire nue', level: 2 },
  hiddenPair: { name: 'Paire cachée', level: 2 },
  nakedTriple: { name: 'Triplet nu', level: 3 },
  hiddenTriple: { name: 'Triplet caché', level: 3 },
  xWing: { name: 'X-Wing', level: 3 },
  xyWing: { name: 'XY-Wing', level: 3 },
  nakedQuad: { name: 'Quadruplet nu', level: 4 },
  swordfish: { name: 'Swordfish', level: 4 },
  xyzWing: { name: 'XYZ-Wing', level: 4 },
};

const step = (tech, data) => ({ technique: tech, name: TECHNIQUES[tech].name, level: TECHNIQUES[tech].level, eliminations: [], highlight: [], unit: null, ...data });
const list = (digits) => digitsOf(digits).join(', ');

function* combinations(arr, k, start = 0, acc = []) {
  if (acc.length === k) { yield acc.slice(); return; }
  for (let i = start; i <= arr.length - (k - acc.length); i++) {
    acc.push(arr[i]);
    yield* combinations(arr, k, i + 1, acc);
    acc.pop();
  }
}

// ---------- Singletons ----------
function findFullHouse(vals, cands) {
  for (let u = 0; u < 27; u++) {
    const empty = UNITS[u].filter((i) => !vals[i]);
    if (empty.length === 1 && popcount(cands[empty[0]]) === 1) {
      const cell = empty[0], digit = singleDigit(cands[cell]);
      return step('fullHouse', { place: { cell, digit }, unit: u, highlight: [cell],
        text: `Il ne reste qu'une case libre dans ${unitName(u)} : ${cellName(cell)} reçoit forcément le ${digit}.` });
    }
  }
  return null;
}
function findHiddenSingle(vals, cands) {
  // Blocs d'abord (plus naturel pour un humain), puis lignes et colonnes.
  const order = [...Array(9)].map((_, i) => 18 + i).concat([...Array(18)].map((_, i) => i));
  for (const u of order) {
    for (let d = 1; d <= 9; d++) {
      let pos = -1, n = 0;
      for (const i of UNITS[u]) {
        if (vals[i] === d) { n = -1; break; }
        if (!vals[i] && cands[i] & bit(d)) { n++; pos = i; }
      }
      if (n === 1) {
        return step('hiddenSingle', { place: { cell: pos, digit: d }, unit: u, highlight: [pos],
          text: `Dans ${unitName(u)}, le ${d} ne peut aller qu'en ${cellName(pos)} : toutes les autres cases le voient déjà.` });
      }
    }
  }
  return null;
}
function findNakedSingle(vals, cands) {
  for (let i = 0; i < 81; i++) {
    if (!vals[i] && popcount(cands[i]) === 1) {
      const d = singleDigit(cands[i]);
      return step('nakedSingle', { place: { cell: i, digit: d }, highlight: [i],
        text: `${cellName(i)} ne peut contenir que le ${d} : les huit autres chiffres sont déjà présents dans sa ligne, sa colonne ou son bloc.` });
    }
  }
  return null;
}

// ---------- Intersections ----------
function findPointing(vals, cands) {
  for (let b = 0; b < 9; b++) {
    for (let d = 1; d <= 9; d++) {
      const cells = BOXES[b].filter((i) => !vals[i] && cands[i] & bit(d));
      if (cells.length < 2 || cells.length > 3) continue;
      for (const [line, of, units] of [['row', rowOf, ROWS], ['col', colOf, COLS]]) {
        const l = of(cells[0]);
        if (!cells.every((i) => of(i) === l)) continue;
        const elim = units[l].filter((i) => boxOf(i) !== b && !vals[i] && cands[i] & bit(d));
        if (elim.length) {
          return step('pointing', { eliminations: elim.map((cell) => ({ cell, digit: d })), highlight: cells, unit: 18 + b,
            text: `Dans le bloc ${b + 1}, le ${d} est forcément sur ${line === 'row' ? `la ligne ${l + 1}` : `la colonne ${l + 1}`} (${cells.map(cellName).join(', ')}). On peut donc retirer le ${d} du reste de cette ${line === 'row' ? 'ligne' : 'colonne'}.` });
        }
      }
    }
  }
  return null;
}
function findClaiming(vals, cands) {
  for (let u = 0; u < 18; u++) {
    for (let d = 1; d <= 9; d++) {
      const cells = UNITS[u].filter((i) => !vals[i] && cands[i] & bit(d));
      if (cells.length < 2 || cells.length > 3) continue;
      const b = boxOf(cells[0]);
      if (!cells.every((i) => boxOf(i) === b)) continue;
      const elim = BOXES[b].filter((i) => !UNITS[u].includes(i) && !vals[i] && cands[i] & bit(d));
      if (elim.length) {
        return step('claiming', { eliminations: elim.map((cell) => ({ cell, digit: d })), highlight: cells, unit: u,
          text: `Dans ${unitName(u)}, le ${d} se trouve forcément dans le bloc ${b + 1}. On peut donc retirer le ${d} des autres cases de ce bloc.` });
      }
    }
  }
  return null;
}

// ---------- Sous-ensembles ----------
function findNakedSubset(vals, cands, k, tech) {
  for (let u = 0; u < 27; u++) {
    const empty = UNITS[u].filter((i) => !vals[i] && popcount(cands[i]) >= 2 && popcount(cands[i]) <= k);
    if (empty.length < k) continue;
    for (const combo of combinations(empty, k)) {
      let m = 0;
      for (const i of combo) m |= cands[i];
      if (popcount(m) !== k) continue;
      const elim = [];
      for (const i of UNITS[u]) {
        if (vals[i] || combo.includes(i)) continue;
        for (const d of digitsOf(cands[i] & m)) elim.push({ cell: i, digit: d });
      }
      if (elim.length) {
        return step(tech, { eliminations: elim, highlight: combo, unit: u,
          text: `Dans ${unitName(u)}, les cases ${combo.map(cellName).join(', ')} ne contiennent que les candidats ${list(m)}. Ces chiffres leur sont réservés : on les retire des autres cases de l'unité.` });
      }
    }
  }
  return null;
}
function findHiddenSubset(vals, cands, k, tech) {
  for (let u = 0; u < 27; u++) {
    const where = {};
    const digits = [];
    for (let d = 1; d <= 9; d++) {
      if (UNITS[u].some((i) => vals[i] === d)) continue;
      const cells = UNITS[u].filter((i) => !vals[i] && cands[i] & bit(d));
      if (cells.length >= 2 && cells.length <= k) { where[d] = cells; digits.push(d); }
    }
    if (digits.length < k) continue;
    for (const combo of combinations(digits, k)) {
      const cells = [...new Set(combo.flatMap((d) => where[d]))];
      if (cells.length !== k) continue;
      let m = 0;
      for (const d of combo) m |= bit(d);
      const elim = [];
      for (const i of cells) for (const d of digitsOf(cands[i] & ~m)) elim.push({ cell: i, digit: d });
      if (elim.length) {
        return step(tech, { eliminations: elim, highlight: cells, unit: u,
          text: `Dans ${unitName(u)}, les chiffres ${combo.join(', ')} ne peuvent aller que dans ${cells.map(cellName).join(', ')}. Ces cases leur sont réservées : on y retire tous les autres candidats.` });
      }
    }
  }
  return null;
}

// ---------- Poissons (X-Wing, Swordfish) ----------
function findFish(vals, cands, k, tech) {
  for (const [base, cover, baseName, coverName, coverOf] of [
    [ROWS, COLS, 'lignes', 'colonnes', colOf],
    [COLS, ROWS, 'colonnes', 'lignes', rowOf],
  ]) {
    for (let d = 1; d <= 9; d++) {
      const lines = [];
      for (let l = 0; l < 9; l++) {
        const cells = base[l].filter((i) => !vals[i] && cands[i] & bit(d));
        if (cells.length >= 2 && cells.length <= k) lines.push({ l, cells });
      }
      if (lines.length < k) continue;
      for (const combo of combinations(lines, k)) {
        const coverSet = new Set(combo.flatMap((x) => x.cells.map(coverOf)));
        if (coverSet.size !== k) continue;
        const baseIdx = new Set(combo.map((x) => x.l));
        const elim = [];
        for (const c of coverSet) {
          for (const i of cover[c]) {
            const b = base === ROWS ? rowOf(i) : colOf(i);
            if (!baseIdx.has(b) && !vals[i] && cands[i] & bit(d)) elim.push({ cell: i, digit: d });
          }
        }
        if (elim.length) {
          const bl = [...baseIdx].map((x) => x + 1).join(', '), cl = [...coverSet].map((x) => x + 1).sort().join(', ');
          return step(tech, { eliminations: elim, highlight: combo.flatMap((x) => x.cells),
            text: `${TECHNIQUES[tech].name} sur le ${d} : dans les ${baseName} ${bl}, le ${d} est confiné aux ${coverName} ${cl}. Il est donc exclu du reste de ces ${coverName}.` });
        }
      }
    }
  }
  return null;
}

// ---------- Ailes ----------
function findXYWing(vals, cands) {
  const bivalue = [];
  for (let i = 0; i < 81; i++) if (!vals[i] && popcount(cands[i]) === 2) bivalue.push(i);
  for (const pivot of bivalue) {
    const [a, b] = digitsOf(cands[pivot]);
    const wings = bivalue.filter((w) => w !== pivot && sees(pivot, w));
    for (const w1 of wings) {
      if (!(cands[w1] & bit(a)) || cands[w1] & bit(b)) continue;
      const c = digitsOf(cands[w1] & ~bit(a))[0];
      for (const w2 of wings) {
        if (w2 === w1 || cands[w2] !== (bit(b) | bit(c))) continue;
        const elim = [];
        for (let i = 0; i < 81; i++) {
          if (vals[i] || i === pivot || i === w1 || i === w2) continue;
          if (cands[i] & bit(c) && sees(i, w1) && sees(i, w2)) elim.push({ cell: i, digit: c });
        }
        if (elim.length) {
          return step('xyWing', { eliminations: elim, highlight: [pivot, w1, w2],
            text: `XY-Wing : le pivot ${cellName(pivot)} {${a},${b}} voit ${cellName(w1)} {${a},${c}} et ${cellName(w2)} {${b},${c}}. Quel que soit le chiffre du pivot, l'une des deux ailes vaudra ${c} : toute case qui voit les deux ailes ne peut pas contenir le ${c}.` });
        }
      }
    }
  }
  return null;
}
function findXYZWing(vals, cands) {
  for (let pivot = 0; pivot < 81; pivot++) {
    if (vals[pivot] || popcount(cands[pivot]) !== 3) continue;
    const pm = cands[pivot];
    const wings = [];
    for (const p of PEERS[pivot]) if (!vals[p] && popcount(cands[p]) === 2 && (cands[p] & pm) === cands[p]) wings.push(p);
    for (const [w1, w2] of combinations(wings, 2)) {
      if ((cands[w1] | cands[w2]) !== pm || cands[w1] === cands[w2]) continue;
      const zMask = cands[w1] & cands[w2];
      if (popcount(zMask) !== 1) continue;
      const z = singleDigit(zMask);
      const elim = [];
      for (let i = 0; i < 81; i++) {
        if (vals[i] || i === pivot || i === w1 || i === w2) continue;
        if (cands[i] & zMask && sees(i, pivot) && sees(i, w1) && sees(i, w2)) elim.push({ cell: i, digit: z });
      }
      if (elim.length) {
        return step('xyzWing', { eliminations: elim, highlight: [pivot, w1, w2],
          text: `XYZ-Wing : ${cellName(pivot)} {${list(pm)}} avec ${cellName(w1)} et ${cellName(w2)}. L'une de ces trois cases contiendra forcément le ${z} : toute case qui les voit toutes les trois ne peut pas être un ${z}.` });
      }
    }
  }
  return null;
}

const FINDERS = [
  findFullHouse,
  findHiddenSingle,
  findNakedSingle,
  findPointing,
  findClaiming,
  (v, c) => findNakedSubset(v, c, 2, 'nakedPair'),
  (v, c) => findHiddenSubset(v, c, 2, 'hiddenPair'),
  (v, c) => findNakedSubset(v, c, 3, 'nakedTriple'),
  (v, c) => findHiddenSubset(v, c, 3, 'hiddenTriple'),
  (v, c) => findFish(v, c, 2, 'xWing'),
  findXYWing,
  (v, c) => findNakedSubset(v, c, 4, 'nakedQuad'),
  (v, c) => findFish(v, c, 3, 'swordfish'),
  findXYZWing,
];

/** Trouve la prochaine déduction la plus simple, ou null. */
export function nextStep(vals, cands) {
  for (const f of FINDERS) {
    const s = f(vals, cands);
    if (s) return s;
  }
  return null;
}

/** Applique une étape sur (vals, cands), en place. */
export function applyStep(vals, cands, s) {
  if (s.place) {
    const { cell, digit } = s.place;
    vals[cell] = digit;
    cands[cell] = 0;
    for (const p of PEERS[cell]) cands[p] &= ~bit(digit);
  }
  for (const { cell, digit } of s.eliminations) cands[cell] &= ~bit(digit);
}

/**
 * Résout logiquement une grille et mesure sa difficulté.
 * @returns {{solved: boolean, maxLevel: number, steps: number, used: Object<string, number>, values: number[]}}
 */
export function rate(grid) {
  const vals = grid.slice();
  const cands = computeCandidates(vals);
  let maxLevel = 0, steps = 0;
  const used = {};
  for (;;) {
    if (vals.every((v) => v)) return { solved: true, maxLevel, steps, used, values: vals };
    const s = nextStep(vals, cands);
    if (!s) return { solved: false, maxLevel: 5, steps, used, values: vals };
    maxLevel = Math.max(maxLevel, s.level);
    used[s.technique] = (used[s.technique] || 0) + 1;
    steps++;
    applyStep(vals, cands, s);
  }
}
