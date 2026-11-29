// Générateur de grilles à solution unique, calibrées par niveau.
import { rng, shuffle, hashString } from './core.js';
import { solve, randomSolvedGrid } from './solver.js';
import { rate, findTechnique, TECHNIQUES } from './logic.js';

/**
 * Définition des niveaux. `levels` = niveaux de technique acceptés
 * (1 singletons, 2 intersections/paires, 3 triplets/X-Wing/XY-Wing,
 * 4 Swordfish/XYZ-Wing, 5 au-delà des techniques connues).
 */
export const LEVELS = {
  easy: { label: 'Facile', levels: [1], minClues: 38, maxClues: 44, maxSingleSteps: Infinity, icon: '●○○○○' },
  medium: { label: 'Moyen', levels: [1], minClues: 28, maxClues: 34, icon: '●●○○○' },
  hard: { label: 'Difficile', levels: [2], minClues: 24, maxClues: 32, icon: '●●●○○' },
  expert: { label: 'Expert', levels: [3], minClues: 22, maxClues: 30, icon: '●●●●○' },
  extreme: { label: 'Extrême', levels: [4, 5], minClues: 17, maxClues: 28, icon: '●●●●●' },
};
export const LEVEL_KEYS = Object.keys(LEVELS);

/** Retire des indices un à un (symétrie centrale) tant que la solution reste unique. */
function dig(solution, rand, minClues) {
  const puzzle = solution.slice();
  const order = shuffle([...Array(41)].map((_, i) => i), rand); // 0..40 : moitiés symétriques
  let clues = 81;
  for (const i of order) {
    const j = 80 - i;
    const removed = i === j ? 1 : 2;
    if (clues - removed < minClues) continue;
    const a = puzzle[i], b = puzzle[j];
    puzzle[i] = 0; puzzle[j] = 0;
    if (solve(puzzle, { limit: 2 }).count !== 1) { puzzle[i] = a; puzzle[j] = b; }
    else clues -= removed;
  }
  return { puzzle, clues };
}

/**
 * Génère une grille pour un niveau donné.
 * Déterministe si `seed` est fourni (défi du jour).
 * @returns {{puzzle: number[], solution: number[], level: string, rating: object, clues: number}}
 */
export function generate(levelKey = 'medium', { seed = null, maxAttempts = 400 } = {}) {
  const level = LEVELS[levelKey];
  const rand = rng(seed ?? (Math.random() * 2 ** 32) >>> 0);
  let best = null, bestScore = -Infinity;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const solution = randomSolvedGrid(rand);
    // Plusieurs creusages par solution : bien moins cher qu'une nouvelle grille.
    for (let k = 0; k < 4; k++) {
      const { puzzle, clues } = dig(solution, rand, level.minClues);
      const rating = rate(puzzle);
      const target = level.levels;
      const ok = target.includes(rating.maxLevel) && clues <= level.maxClues;
      if (ok) return { puzzle, solution, level: levelKey, rating, clues };
      // Garde la plus proche en secours.
      const dist = Math.min(...target.map((t) => Math.abs(t - rating.maxLevel)));
      const score = -dist * 100 - Math.abs(clues - level.maxClues);
      if (score > bestScore) { bestScore = score; best = { puzzle, solution, level: levelKey, rating, clues }; }
    }
  }
  return best;
}

/** Graine du défi du jour (même grille pour tout le monde à une date donnée). */
export function dailySeed(date = new Date()) {
  const key = `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
  return hashString(`sudoku-${key}`);
}
/** Niveau du défi du jour : monte en difficulté au fil de la semaine. */
export function dailyLevel(date = new Date()) {
  return ['hard', 'easy', 'medium', 'medium', 'hard', 'hard', 'expert'][date.getDay()];
}

/** Classe une grille quelconque (mode éditeur). */
export function classify(puzzle) {
  const r = rate(puzzle);
  const clues = puzzle.filter(Boolean).length;
  let key;
  if (r.maxLevel <= 1) key = clues >= 36 ? 'easy' : 'medium';
  else if (r.maxLevel === 2) key = 'hard';
  else if (r.maxLevel === 3) key = 'expert';
  else key = 'extreme';
  return { key, rating: r, clues };
}

/**
 * Exercice ciblé : une grille et une position de jeu où la technique `tech` s'applique.
 * On préfère une position où elle est la déduction la plus simple disponible.
 * @returns {{puzzle:number[], solution:number[], level:string, values:number[], cands:number[], exact:boolean} | null}
 */
export function generateExercise(tech, { seed = null, maxAttempts = 60 } = {}) {
  const lvl = TECHNIQUES[tech].level;
  const levelKey = ['medium', 'medium', 'hard', 'expert', 'extreme'][lvl];
  const rand = rng(seed ?? (Math.random() * 2 ** 32) >>> 0);
  let fallback = null;
  for (let k = 0; k < maxAttempts; k++) {
    const g = generate(levelKey, { seed: Math.floor(rand() * 2 ** 32), maxAttempts: 40 });
    const r = rate(g.puzzle, { trace: true });
    const exact = r.trace.find((t) => t.step.technique === tech);
    if (exact) return { puzzle: g.puzzle, solution: g.solution, level: g.level, values: exact.vals, cands: exact.cands, exact: true };
    if (!fallback) {
      const any = r.trace.find((t) => findTechnique(tech, t.vals, t.cands, 1).length);
      if (any) fallback = { puzzle: g.puzzle, solution: g.solution, level: g.level, values: any.vals, cands: any.cands, exact: false };
    }
    if (fallback && k >= 15) break;
  }
  return fallback;
}
