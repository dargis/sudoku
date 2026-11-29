// Génération en arrière-plan pour garder l'interface fluide.
import { generate, generateExercise } from './engine/generator.js';

self.onmessage = (e) => {
  const { id, level, seed, exercise } = e.data;
  if (exercise) {
    self.postMessage({ id, ...(generateExercise(exercise, { seed }) || { failed: true }) });
    return;
  }
  const g = generate(level, { seed });
  self.postMessage({ id, puzzle: g.puzzle, solution: g.solution, level: g.level, maxLevel: g.rating.maxLevel, used: g.rating.used, clues: g.clues });
};
