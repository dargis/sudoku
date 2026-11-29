// Solveur « humain » : 22 techniques de déduction nommées et expliquées.
// Sert à noter la difficulté, à produire des indices et à alimenter le mode Apprentissage.
//
// Chaque technique peut renvoyer TOUTES ses occurrences (mode Apprentissage) ou
// seulement la première (indices, notation). Une « étape » décrit :
//   place         {cell, digit} si un chiffre peut être posé
//   eliminations  [{cell, digit}] candidats à retirer
//   cells         cases qui forment le motif
//   units         unités (0..26) concernées
//   pcands        [{cell, digit, color}] candidats du motif (color 'a' | 'b' pour les chaînes)
//   links         [{a, b, digit, strong}] liens à dessiner (chaînes, ailes, poissons)
//   pattern       description courte du motif
//   text          raisonnement complet (pourquoi la conclusion est sûre)
import {
  UNITS, ROWS, COLS, BOXES, PEERS, rowOf, colOf, boxOf, bit, popcount, digitsOf,
  singleDigit, sees, computeCandidates,
} from './core.js';

/** Catalogue des techniques, par difficulté croissante. */
export const TECHNIQUES = {
  fullHouse: { level: 1 },
  hiddenSingle: { level: 1 },
  nakedSingle: { level: 1 },
  pointing: { level: 2 },
  claiming: { level: 2 },
  nakedPair: { level: 2 },
  hiddenPair: { level: 2 },
  nakedTriple: { level: 3 },
  hiddenTriple: { level: 3 },
  xWing: { level: 3 },
  skyscraper: { level: 3 },
  twoStringKite: { level: 3 },
  xyWing: { level: 3 },
  nakedQuad: { level: 4 },
  hiddenQuad: { level: 4 },
  swordfish: { level: 4 },
  wWing: { level: 4 },
  uniqueRectangle: { level: 4 },
  xyzWing: { level: 4 },
  simpleColoring: { level: 4 },
  jellyfish: { level: 4 },
  xChain: { level: 4 },
};
export const TECHNIQUE_KEYS = Object.keys(TECHNIQUES);

const mk = (tech, data) => ({
  technique: tech, level: TECHNIQUES[tech].level,
  place: null, eliminations: [], cells: [], units: [], pcands: [], links: [], pattern: '', text: '', ...data,
});
// Messages indépendants de la langue : { k: clé, p: paramètres typés } (voir src/i18n.js).
const M = (k, p) => ({ k: `tech.${k}`, p });
const $C = (i) => ({ $c: i });
const $CS = (a) => ({ $cs: a });
const $U = (u) => ({ $u: u });
const $UC = (u) => ({ $U: u });
const $D = (a) => ({ $d: a });
/** Message « conséquence » d'une étape. */
export function consequence(s) {
  if (s.place) return { k: 'learn.conseqPlace', p: { d: s.place.digit, cell: $C(s.place.cell) } };
  const byDigit = new Map();
  for (const { cell, digit } of s.eliminations) { if (!byDigit.has(digit)) byDigit.set(digit, []); byDigit.get(digit).push(cell); }
  const parts = [...byDigit].map(([d, cs]) => ({ $t: 'learn.conseqPart', p: { d, cells: $CS(cs) } }));
  return { k: 'learn.conseqElim', p: { parts } };
}

function* combinations(arr, k, start = 0, acc = []) {
  if (acc.length === k) { yield acc.slice(); return; }
  for (let i = start; i <= arr.length - (k - acc.length); i++) {
    acc.push(arr[i]);
    yield* combinations(arr, k, i + 1, acc);
    acc.pop();
  }
}
const withDigit = (vals, cands, cells, d) => cells.filter((i) => !vals[i] && cands[i] & bit(d));
/** Cases (hors exclusions) qui ont le candidat d et voient toutes les cases données. */
function seeingAll(vals, cands, d, targets, exclude = targets) {
  const ex = new Set(exclude);
  const out = [];
  for (let i = 0; i < 81; i++) {
    if (vals[i] || ex.has(i) || !(cands[i] & bit(d))) continue;
    if (targets.every((t) => sees(i, t))) out.push(i);
  }
  return out;
}
/** Paires conjuguées du chiffre d : unités où d n'a que 2 places. */
function conjugates(vals, cands, d) {
  const pairs = [];
  for (let u = 0; u < 27; u++) {
    const c = withDigit(vals, cands, UNITS[u], d);
    if (c.length === 2) pairs.push({ a: c[0], b: c[1], u });
  }
  return pairs;
}

// Collecteur : `max` = nombre d'occurrences voulues ; renvoie true quand c'est plein.
function push(out, s, max) {
  const key = s.technique + '|' + (s.place ? `p${s.place.cell}-${s.place.digit}` : s.eliminations.map((e) => `${e.cell}-${e.digit}`).sort().join(','));
  if (out.keys.has(key)) return out.length >= max;
  out.keys.add(key);
  out.push(s);
  return out.length >= max;
}

// ================================================================ Singletons
function fullHouse(vals, cands, out, max) {
  for (let u = 0; u < 27; u++) {
    const empty = UNITS[u].filter((i) => !vals[i]);
    if (empty.length === 1 && popcount(cands[empty[0]]) === 1) {
      const cell = empty[0], digit = singleDigit(cands[cell]);
      if (push(out, mk('fullHouse', { place: { cell, digit }, cells: [cell], units: [u], pcands: [{ cell, digit }],
        pattern: M('fullHouse.pattern', { U: $UC(u), cell: $C(cell) }),
        text: M('fullHouse.why', { u: $U(u), d: digit }) }), max)) return true;
    }
  }
  return false;
}
function hiddenSingle(vals, cands, out, max) {
  const order = [...Array(9)].map((_, i) => 18 + i).concat([...Array(18)].map((_, i) => i));
  for (const u of order) {
    for (let d = 1; d <= 9; d++) {
      if (UNITS[u].some((i) => vals[i] === d)) continue;
      const c = withDigit(vals, cands, UNITS[u], d);
      if (c.length !== 1) continue;
      const pos = c[0];
      if (popcount(cands[pos]) === 1) continue; // c'est un singleton nu, plus simple à voir ainsi
      if (push(out, mk('hiddenSingle', { place: { cell: pos, digit: d }, cells: [pos], units: [u], pcands: [{ cell: pos, digit: d }], digit: d,
        pattern: M('hiddenSingle.pattern', { u: $U(u), d }),
        text: M('hiddenSingle.why', { d, u: $U(u), cell: $C(pos) }) }), max)) return true;
    }
  }
  return false;
}
function nakedSingle(vals, cands, out, max) {
  for (let i = 0; i < 81; i++) {
    if (vals[i] || popcount(cands[i]) !== 1) continue;
    const d = singleDigit(cands[i]);
    if (push(out, mk('nakedSingle', { place: { cell: i, digit: d }, cells: [i], pcands: [{ cell: i, digit: d }],
      units: [rowOf(i), 9 + colOf(i), 18 + boxOf(i)],
      pattern: M('nakedSingle.pattern', { cell: $C(i) }),
      text: M('nakedSingle.why', { cell: $C(i), d }) }), max)) return true;
  }
  return false;
}

// ================================================================ Intersections
function pointing(vals, cands, out, max) {
  for (let b = 0; b < 9; b++) {
    for (let d = 1; d <= 9; d++) {
      const cells = withDigit(vals, cands, BOXES[b], d);
      if (cells.length < 2 || cells.length > 3) continue;
      for (const [of, units, base] of [[rowOf, ROWS, 0], [colOf, COLS, 9]]) {
        const l = of(cells[0]);
        if (!cells.every((i) => of(i) === l)) continue;
        const elim = units[l].filter((i) => boxOf(i) !== b && !vals[i] && cands[i] & bit(d));
        if (!elim.length) continue;
        if (push(out, mk('pointing', { eliminations: elim.map((cell) => ({ cell, digit: d })), cells, units: [18 + b, base + l],
          pcands: cells.map((cell) => ({ cell, digit: d })),
          pattern: M('pointing.pattern', { b: b + 1, d, line: $U(base + l) }),
          text: M('pointing.why', { b: b + 1, d, cells: $CS(cells), line: $U(base + l) }) }), max)) return true;
      }
    }
  }
  return false;
}
function claiming(vals, cands, out, max) {
  for (let u = 0; u < 18; u++) {
    for (let d = 1; d <= 9; d++) {
      const cells = withDigit(vals, cands, UNITS[u], d);
      if (cells.length < 2 || cells.length > 3) continue;
      const b = boxOf(cells[0]);
      if (!cells.every((i) => boxOf(i) === b)) continue;
      const elim = BOXES[b].filter((i) => !UNITS[u].includes(i) && !vals[i] && cands[i] & bit(d));
      if (!elim.length) continue;
      if (push(out, mk('claiming', { eliminations: elim.map((cell) => ({ cell, digit: d })), cells, units: [u, 18 + b],
        pcands: cells.map((cell) => ({ cell, digit: d })),
        pattern: M('claiming.pattern', { u: $U(u), d, b: b + 1 }),
        text: M('claiming.why', { U: $UC(u), d, cells: $CS(cells), b: b + 1 }) }), max)) return true;
    }
  }
  return false;
}

// ================================================================ Sous-ensembles
function nakedSubset(k, tech) {
  return (vals, cands, out, max) => {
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
        if (!elim.length) continue;
        if (push(out, mk(tech, { eliminations: elim, cells: combo, units: [u],
          pcands: combo.flatMap((cell) => digitsOf(cands[cell]).map((digit) => ({ cell, digit }))),
          pattern: M(`${tech}.pattern`, { u: $U(u), cells: $CS(combo), digits: $D(digitsOf(m)) }),
          text: M(`${tech}.why`, { u: $U(u), digits: $D(digitsOf(m)) }) }), max)) return true;
      }
    }
    return false;
  };
}
function hiddenSubset(k, tech) {
  return (vals, cands, out, max) => {
    for (let u = 0; u < 27; u++) {
      const where = {}, digits = [];
      for (let d = 1; d <= 9; d++) {
        if (UNITS[u].some((i) => vals[i] === d)) continue;
        const c = withDigit(vals, cands, UNITS[u], d);
        if (c.length >= 2 && c.length <= k) { where[d] = c; digits.push(d); }
      }
      if (digits.length < k) continue;
      for (const combo of combinations(digits, k)) {
        const cells = [...new Set(combo.flatMap((d) => where[d]))].sort((a, b) => a - b);
        if (cells.length !== k) continue;
        let m = 0;
        for (const d of combo) m |= bit(d);
        const elim = [];
        for (const i of cells) for (const d of digitsOf(cands[i] & ~m)) elim.push({ cell: i, digit: d });
        if (!elim.length) continue;
        if (push(out, mk(tech, { eliminations: elim, cells, units: [u],
          pcands: cells.flatMap((cell) => combo.filter((d) => cands[cell] & bit(d)).map((digit) => ({ cell, digit }))),
          pattern: M(`${tech}.pattern`, { u: $U(u), digits: $D(combo), cells: $CS(cells) }),
          text: M(`${tech}.why`, { U: $UC(u), digits: $D(combo) }) }), max)) return true;
      }
    }
    return false;
  };
}

// ================================================================ Poissons
const FISH_NAME = { 2: 'X-Wing', 3: 'Swordfish', 4: 'Jellyfish' }; // noms propres, identiques dans toutes les langues
function fish(k, tech) {
  return (vals, cands, out, max) => {
    for (const [base, cover, baseName, coverName, coverOf, baseOf, bOff, cOff] of [
      [ROWS, COLS, 'rows', 'cols', colOf, rowOf, 0, 9],
      [COLS, ROWS, 'cols', 'rows', rowOf, colOf, 9, 0],
    ]) {
      for (let d = 1; d <= 9; d++) {
        const lines = [];
        for (let l = 0; l < 9; l++) {
          const cells = withDigit(vals, cands, base[l], d);
          if (cells.length >= 2 && cells.length <= k) lines.push({ l, cells });
        }
        if (lines.length < k) continue;
        for (const combo of combinations(lines, k)) {
          const coverSet = new Set(combo.flatMap((x) => x.cells.map(coverOf)));
          if (coverSet.size !== k) continue;
          const baseIdx = new Set(combo.map((x) => x.l));
          const elim = [];
          for (const c of coverSet) for (const i of cover[c]) if (!baseIdx.has(baseOf(i)) && !vals[i] && cands[i] & bit(d)) elim.push({ cell: i, digit: d });
          if (!elim.length) continue;
          const cells = combo.flatMap((x) => x.cells);
          const bl = [...baseIdx].map((x) => x + 1).join(', '), cl = [...coverSet].sort((a, b) => a - b).map((x) => x + 1).join(', ');
          if (push(out, mk(tech, { eliminations: elim, cells, units: [...[...baseIdx].map((x) => bOff + x), ...[...coverSet].map((x) => cOff + x)],
            pcands: cells.map((cell) => ({ cell, digit: d })),
            links: k === 2 ? combo.map((x) => ({ a: x.cells[0], b: x.cells[1], digit: d, strong: true })) : [],
            pattern: M('fish.pattern', { name: FISH_NAME[k], d, base: { $t: `unit.${baseName}` }, bl: $D([...baseIdx].map((x) => x + 1)), cover: { $t: `unit.${coverName}` }, cl: $D([...coverSet].sort((a, b) => a - b).map((x) => x + 1)) }),
            text: M('fish.why', { d, k, base: { $t: `unit.${baseName}` }, bl: $D([...baseIdx].map((x) => x + 1)), cover: { $t: `unit.${coverName}` }, cl: $D([...coverSet].sort((a, b) => a - b).map((x) => x + 1)), one: { $t: `unit.${coverName}One` } }) }), max)) return true;
        }
      }
    }
    return false;
  };
}

// ================================================================ Motifs à un chiffre (Gratte-ciel, Cerf-volant)
function skyscraper(vals, cands, out, max) {
  for (const [lines, other, kind, otherKind, off] of [[ROWS, colOf, 'rows', 'cols', 0], [COLS, rowOf, 'cols', 'rows', 9]]) {
    for (let d = 1; d <= 9; d++) {
      const pairs = [];
      for (let l = 0; l < 9; l++) { const c = withDigit(vals, cands, lines[l], d); if (c.length === 2) pairs.push({ l, c }); }
      for (const [p, q] of combinations(pairs, 2)) {
        for (const [pa, pb] of [[p.c[0], p.c[1]], [p.c[1], p.c[0]]]) {
          for (const [qa, qb] of [[q.c[0], q.c[1]], [q.c[1], q.c[0]]]) {
            if (other(pa) !== other(qa) || other(pb) === other(qb)) continue;
            const elim = seeingAll(vals, cands, d, [pb, qb], [pa, pb, qa, qb]);
            if (!elim.length) continue;
            if (push(out, mk('skyscraper', { eliminations: elim.map((cell) => ({ cell, digit: d })), cells: [pa, pb, qa, qb], units: [off + p.l, off + q.l],
              pcands: [pa, pb, qa, qb].map((cell) => ({ cell, digit: d, color: cell === pb || cell === qb ? 'b' : 'a' })),
              links: [{ a: pa, b: pb, digit: d, strong: true }, { a: qa, b: qb, digit: d, strong: true }, { a: pa, b: qa, digit: d, strong: false }],
              pattern: M('skyscraper.pattern', { d, kind: { $t: `unit.${kind}` }, a: $C(pa), b: $C(qa), other: { $t: `unit.${otherKind}One` } }),
              text: M('skyscraper.why', { d, a: $C(pa), b: $C(qa), ta: $C(pb), tb: $C(qb), other: { $t: `unit.${otherKind}One` } }) }), max)) return true;
          }
        }
      }
    }
  }
  return false;
}
function twoStringKite(vals, cands, out, max) {
  for (let d = 1; d <= 9; d++) {
    for (let r = 0; r < 9; r++) {
      const rc = withDigit(vals, cands, ROWS[r], d);
      if (rc.length !== 2) continue;
      for (let c = 0; c < 9; c++) {
        const cc = withDigit(vals, cands, COLS[c], d);
        if (cc.length !== 2) continue;
        for (const [A, B] of [[rc[0], rc[1]], [rc[1], rc[0]]]) {
          for (const [D, C] of [[cc[0], cc[1]], [cc[1], cc[0]]]) {
            if (new Set([A, B, C, D]).size !== 4) continue;
            if (boxOf(B) !== boxOf(C) || boxOf(A) === boxOf(B) || boxOf(D) === boxOf(C)) continue;
            const elim = seeingAll(vals, cands, d, [A, D], [A, B, C, D]);
            if (!elim.length) continue;
            if (push(out, mk('twoStringKite', { eliminations: elim.map((cell) => ({ cell, digit: d })), cells: [A, B, C, D], units: [r, 9 + c, 18 + boxOf(B)],
              pcands: [A, B, C, D].map((cell) => ({ cell, digit: d, color: cell === A || cell === D ? 'b' : 'a' })),
              links: [{ a: A, b: B, digit: d, strong: true }, { a: C, b: D, digit: d, strong: true }, { a: B, b: C, digit: d, strong: false }],
              pattern: M('twoStringKite.pattern', { d, r: r + 1, c: c + 1, box: boxOf(B) + 1 }),
              text: M('twoStringKite.why', { d, A: $C(A), B: $C(B), C: $C(C), D: $C(D), r: r + 1, c: c + 1 }) }), max)) return true;
          }
        }
      }
    }
  }
  return false;
}

// ================================================================ Ailes
function xyWing(vals, cands, out, max) {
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
        const elim = seeingAll(vals, cands, c, [w1, w2], [pivot, w1, w2]);
        if (!elim.length) continue;
        if (push(out, mk('xyWing', { eliminations: elim.map((cell) => ({ cell, digit: c })), cells: [pivot, w1, w2],
          pcands: [{ cell: pivot, digit: a }, { cell: pivot, digit: b }, { cell: w1, digit: a }, { cell: w1, digit: c, color: 'b' }, { cell: w2, digit: b }, { cell: w2, digit: c, color: 'b' }],
          links: [{ a: pivot, b: w1, digit: a, strong: false }, { a: pivot, b: w2, digit: b, strong: false }],
          pattern: M('xyWing.pattern', { p: $C(pivot), a, b, c, w1: $C(w1), w2: $C(w2) }),
          text: M('xyWing.why', { a, b, c, w1: $C(w1), w2: $C(w2) }) }), max)) return true;
      }
    }
  }
  return false;
}
function xyzWing(vals, cands, out, max) {
  for (let pivot = 0; pivot < 81; pivot++) {
    if (vals[pivot] || popcount(cands[pivot]) !== 3) continue;
    const pm = cands[pivot];
    const wings = PEERS[pivot].filter((p) => !vals[p] && popcount(cands[p]) === 2 && (cands[p] & pm) === cands[p]);
    for (const [w1, w2] of combinations(wings, 2)) {
      if ((cands[w1] | cands[w2]) !== pm || cands[w1] === cands[w2]) continue;
      const zMask = cands[w1] & cands[w2];
      if (popcount(zMask) !== 1) continue;
      const z = singleDigit(zMask);
      const elim = seeingAll(vals, cands, z, [pivot, w1, w2]);
      if (!elim.length) continue;
      if (push(out, mk('xyzWing', { eliminations: elim.map((cell) => ({ cell, digit: z })), cells: [pivot, w1, w2],
        pcands: [pivot, w1, w2].flatMap((cell) => digitsOf(cands[cell]).map((digit) => ({ cell, digit, color: digit === z ? 'b' : undefined }))),
        links: [{ a: pivot, b: w1, digit: z, strong: false }, { a: pivot, b: w2, digit: z, strong: false }],
        pattern: M('xyzWing.pattern', { p: $C(pivot), pm: digitsOf(pm).join(','), w1: $C(w1), m1: digitsOf(cands[w1]).join(','), w2: $C(w2), m2: digitsOf(cands[w2]).join(',') }),
        text: M('xyzWing.why', { z }) }), max)) return true;
    }
  }
  return false;
}
function wWing(vals, cands, out, max) {
  const bivalue = [];
  for (let i = 0; i < 81; i++) if (!vals[i] && popcount(cands[i]) === 2) bivalue.push(i);
  for (const [X, Y] of combinations(bivalue, 2)) {
    if (cands[X] !== cands[Y] || sees(X, Y)) continue;
    const [a, b] = digitsOf(cands[X]);
    for (const [x, e] of [[a, b], [b, a]]) {
      const elim = seeingAll(vals, cands, e, [X, Y]);
      if (!elim.length) continue;
      for (const { a: P, b: Q, u } of conjugates(vals, cands, x)) {
        if ([P, Q].includes(X) || [P, Q].includes(Y)) continue;
        for (const [p, q] of [[P, Q], [Q, P]]) {
          if (!sees(p, X) || !sees(q, Y)) continue;
          if (push(out, mk('wWing', { eliminations: elim.map((cell) => ({ cell, digit: e })), cells: [X, p, q, Y], units: [u],
            pcands: [{ cell: X, digit: x }, { cell: X, digit: e, color: 'b' }, { cell: Y, digit: x }, { cell: Y, digit: e, color: 'b' }, { cell: p, digit: x, color: 'a' }, { cell: q, digit: x, color: 'a' }],
            links: [{ a: X, b: p, digit: x, strong: false }, { a: p, b: q, digit: x, strong: true }, { a: q, b: Y, digit: x, strong: false }],
            pattern: M('wWing.pattern', { a, b, X: $C(X), Y: $C(Y), x, u: $U(u) }),
            text: M('wWing.why', { X: $C(X), Y: $C(Y), e, x, p: $C(p), q: $C(q), u: $U(u) }) }), max)) return true;
        }
      }
    }
  }
  return false;
}

// ================================================================ Rectangle unique (type 1)
function uniqueRectangle(vals, cands, out, max) {
  for (const [r1, r2] of combinations([0, 1, 2, 3, 4, 5, 6, 7, 8], 2)) {
    for (const [c1, c2] of combinations([0, 1, 2, 3, 4, 5, 6, 7, 8], 2)) {
      const cells = [r1 * 9 + c1, r1 * 9 + c2, r2 * 9 + c1, r2 * 9 + c2];
      if (cells.some((i) => vals[i])) continue;
      if (new Set(cells.map(boxOf)).size !== 2) continue;
      const bi = cells.filter((i) => popcount(cands[i]) === 2);
      if (bi.length !== 3 || cands[bi[0]] !== cands[bi[1]] || cands[bi[0]] !== cands[bi[2]]) continue;
      const m = cands[bi[0]];
      const roof = cells.find((i) => !bi.includes(i));
      if ((cands[roof] & m) !== m) continue;
      const [a, b] = digitsOf(m);
      if (push(out, mk('uniqueRectangle', { eliminations: [{ cell: roof, digit: a }, { cell: roof, digit: b }], cells,
        pcands: cells.flatMap((cell) => [a, b].map((digit) => ({ cell, digit, color: cell === roof ? 'b' : 'a' }))),
        pattern: M('uniqueRectangle.pattern', { a, b, roof: $C(roof) }),
        text: M('uniqueRectangle.why', { a, b, roof: $C(roof) }) }), max)) return true;
    }
  }
  return false;
}

// ================================================================ Coloriage simple
function simpleColoring(vals, cands, out, max) {
  for (let d = 1; d <= 9; d++) {
    const pairs = conjugates(vals, cands, d);
    const adj = new Map();
    for (const { a, b } of pairs) {
      if (!adj.has(a)) adj.set(a, new Set());
      if (!adj.has(b)) adj.set(b, new Set());
      adj.get(a).add(b); adj.get(b).add(a);
    }
    const seen = new Set();
    for (const start of adj.keys()) {
      if (seen.has(start)) continue;
      const color = new Map([[start, 0]]);
      const queue = [start];
      seen.add(start);
      while (queue.length) {
        const x = queue.shift();
        for (const y of adj.get(x)) if (!color.has(y)) { color.set(y, 1 - color.get(x)); seen.add(y); queue.push(y); }
      }
      if (color.size < 4) continue;
      const nodes = [...color.keys()];
      const links = [];
      for (const { a, b } of pairs) if (color.has(a) && color.has(b) && !links.some((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a))) links.push({ a, b, digit: d, strong: true });
      const pcands = nodes.map((cell) => ({ cell, digit: d, color: color.get(cell) ? 'b' : 'a' }));
      const base = { cells: nodes, pcands, links };
      // Règle 2 (« color wrap ») : deux cases de même couleur se voient.
      for (const k of [0, 1]) {
        const same = nodes.filter((n) => color.get(n) === k);
        const clash = [...combinations(same, 2)].find(([p, q]) => sees(p, q));
        if (clash) {
          const nm = k ? 'orange' : 'bleue';
          if (push(out, mk('simpleColoring', { ...base, eliminations: same.map((cell) => ({ cell, digit: d })),
            pattern: M('simpleColoring.pattern', { d }),
            text: M('simpleColoring.whyWrap', { d, c1: $C(clash[0]), c2: $C(clash[1]), color: { $t: k ? 'color.orange' : 'color.blue' } }) }), max)) return true;
        }
      }
      // Règle 4 (« color trap ») : case extérieure qui voit les deux couleurs.
      const elim = [];
      for (let i = 0; i < 81; i++) {
        if (vals[i] || color.has(i) || !(cands[i] & bit(d))) continue;
        const sA = nodes.some((n) => color.get(n) === 0 && sees(i, n)), sB = nodes.some((n) => color.get(n) === 1 && sees(i, n));
        if (sA && sB) elim.push({ cell: i, digit: d });
      }
      if (elim.length && push(out, mk('simpleColoring', { ...base, eliminations: elim,
        pattern: M('simpleColoring.pattern', { d }),
        text: M('simpleColoring.whyTrap', { d }) }), max)) return true;
    }
  }
  return false;
}

// ================================================================ Chaîne X
function xChain(vals, cands, out, max) {
  const MAX_LINKS = 7;
  for (let d = 1; d <= 9; d++) {
    const nodes = [];
    for (let i = 0; i < 81; i++) if (!vals[i] && cands[i] & bit(d)) nodes.push(i);
    const strong = new Map(nodes.map((n) => [n, new Set()]));
    for (const { a, b } of conjugates(vals, cands, d)) { strong.get(a).add(b); strong.get(b).add(a); }
    const path = [];
    const onPath = new Set();
    let full = false;
    const dfs = (cur, links) => {
      if (full) return;
      // links impair = on vient de faire un lien fort : extrémité possible.
      if (links % 2 === 1) {
        if (links >= 5) {
          const s = path[0];
          const elim = seeingAll(vals, cands, d, [s, cur], path);
          if (elim.length) {
            const ls = [];
            for (let k = 0; k < path.length - 1; k++) ls.push({ a: path[k], b: path[k + 1], digit: d, strong: k % 2 === 0 });
            if (push(out, mk('xChain', { eliminations: elim.map((cell) => ({ cell, digit: d })), cells: path.slice(),
              pcands: path.map((cell, k) => ({ cell, digit: d, color: k % 2 ? 'b' : 'a' })), links: ls,
              pattern: M('xChain.pattern', { d, s: $C(s), e: $C(cur) }),
              text: M('xChain.why', { d, s: $C(s), e: $C(cur) }) }), max)) { full = true; return; }
          }
        }
        if (links >= MAX_LINKS) return;
        for (const n of nodes) { // lien faible : n'importe quelle case qui voit
          if (onPath.has(n) || !sees(cur, n)) continue;
          path.push(n); onPath.add(n); dfs(n, links + 1); path.pop(); onPath.delete(n);
          if (full) return;
        }
      } else {
        if (links >= MAX_LINKS) return;
        for (const n of strong.get(cur)) {
          if (onPath.has(n)) continue;
          path.push(n); onPath.add(n); dfs(n, links + 1); path.pop(); onPath.delete(n);
          if (full) return;
        }
      }
    };
    for (const s of nodes) {
      if (!strong.get(s).size) continue;
      path.push(s); onPath.add(s); dfs(s, 0); path.pop(); onPath.delete(s);
      if (full) return true;
    }
  }
  return false;
}

// ================================================================ Registre
export const FINDERS = {
  fullHouse, hiddenSingle, nakedSingle, pointing, claiming,
  nakedPair: nakedSubset(2, 'nakedPair'), hiddenPair: hiddenSubset(2, 'hiddenPair'),
  nakedTriple: nakedSubset(3, 'nakedTriple'), hiddenTriple: hiddenSubset(3, 'hiddenTriple'),
  xWing: fish(2, 'xWing'), skyscraper, twoStringKite, xyWing,
  nakedQuad: nakedSubset(4, 'nakedQuad'), hiddenQuad: hiddenSubset(4, 'hiddenQuad'),
  swordfish: fish(3, 'swordfish'), wWing, uniqueRectangle, xyzWing, simpleColoring,
  jellyfish: fish(4, 'jellyfish'), xChain,
};
const ORDER = TECHNIQUE_KEYS;
const collector = () => Object.assign([], { keys: new Set() });

/** Toutes les occurrences d'une technique (au plus `max`). */
export function findTechnique(tech, vals, cands, max = 50) {
  const out = collector();
  FINDERS[tech](vals, cands, out, max);
  return out.slice();
}
/** Toutes les techniques applicables : { tech: [étapes] } (seules les présentes). */
export function findAll(vals, cands, { maxPer = 20 } = {}) {
  const res = {};
  for (const t of ORDER) {
    const s = findTechnique(t, vals, cands, maxPer);
    if (s.length) res[t] = s;
  }
  return res;
}
/** Prochaine déduction la plus simple, ou null. */
export function nextStep(vals, cands) {
  for (const t of ORDER) {
    const out = collector();
    FINDERS[t](vals, cands, out, 1);
    if (out.length) return out[0];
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
 * @returns {{solved:boolean, maxLevel:number, steps:number, used:Object<string,number>, values:number[], trace?:Array}}
 */
export function rate(grid, { trace = false } = {}) {
  const vals = grid.slice();
  const cands = computeCandidates(vals);
  let maxLevel = 0, steps = 0;
  const used = {};
  const tr = trace ? [] : null;
  for (;;) {
    if (vals.every((v) => v)) return { solved: true, maxLevel, steps, used, values: vals, trace: tr };
    const s = nextStep(vals, cands);
    if (!s) return { solved: false, maxLevel: 5, steps, used, values: vals, trace: tr };
    if (tr) tr.push({ step: s, vals: vals.slice(), cands: cands.slice() });
    maxLevel = Math.max(maxLevel, s.level);
    used[s.technique] = (used[s.technique] || 0) + 1;
    steps++;
    applyStep(vals, cands, s);
  }
}
