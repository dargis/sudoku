// Solveur exhaustif par retour arrière (masques de bits + heuristique MRV).
// Sert à vérifier l'unicité de la solution et à résoudre les grilles saisies.
import { ALL, PEERS, bit, popcount, rng, shuffle } from './core.js';

/**
 * Compte les solutions (jusqu'à `limit`) et renvoie la première trouvée.
 * @param {number[]} grid 81 valeurs (0 = vide)
 * @param {{limit?: number, rand?: () => number}} opts
 * @returns {{count: number, solution: number[] | null}}
 */
export function solve(grid, { limit = 2, rand = null } = {}) {
  const vals = grid.slice();
  const cands = new Array(81).fill(ALL);
  // Initialisation + détection de contradictions évidentes.
  for (let i = 0; i < 81; i++) {
    const v = vals[i];
    if (!v) continue;
    for (const p of PEERS[i]) if (vals[p] === v) return { count: 0, solution: null };
  }
  for (let i = 0; i < 81; i++) {
    if (vals[i]) continue;
    let m = ALL;
    for (const p of PEERS[i]) if (vals[p]) m &= ~bit(vals[p]);
    if (!m) return { count: 0, solution: null };
    cands[i] = m;
  }

  let count = 0;
  let solution = null;
  const order = [1, 2, 3, 4, 5, 6, 7, 8, 9];

  function search() {
    // Choisit la case vide la plus contrainte.
    let best = -1, bestN = 10;
    for (let i = 0; i < 81; i++) {
      if (vals[i]) continue;
      let m = ALL;
      for (const p of PEERS[i]) if (vals[p]) m &= ~bit(vals[p]);
      const n = popcount(m);
      if (n === 0) return false;
      if (n < bestN) { bestN = n; best = i; cands[i] = m; if (n === 1) break; }
    }
    if (best === -1) {
      count++;
      if (!solution) solution = vals.slice();
      return count >= limit;
    }
    const m = cands[best];
    const digits = rand ? shuffle(order.slice(), rand) : order;
    for (const d of digits) {
      if (!(m & bit(d))) continue;
      vals[best] = d;
      if (search()) return true;
    }
    vals[best] = 0;
    return false;
  }
  search();
  return { count, solution };
}

export const countSolutions = (grid, limit = 2) => solve(grid, { limit }).count;
export const hasUniqueSolution = (grid) => countSolutions(grid, 2) === 1;

/** Grille complète aléatoire (valide). */
export function randomSolvedGrid(rand = Math.random) {
  const empty = new Array(81).fill(0);
  // Remplir les trois blocs diagonaux (indépendants) accélère la recherche.
  for (const b of [0, 4, 8]) {
    const digits = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], rand);
    const r0 = ((b / 3) | 0) * 3, c0 = (b % 3) * 3;
    let k = 0;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) empty[(r0 + r) * 9 + c0 + c] = digits[k++];
  }
  return solve(empty, { limit: 1, rand: rng(Math.floor(rand() * 2 ** 32)) }).solution;
}
