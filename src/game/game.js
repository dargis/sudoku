// Modèle de partie : état, règles, historique (annuler/rétablir), indices.
// Pur JavaScript, sans DOM : entièrement testable.
import { PEERS, UNITS, rowOf, colOf, boxOf, bit, popcount, computeCandidates } from '../engine/core.js';
import { nextStep, applyStep } from '../engine/logic.js';

export const DEFAULT_MAX_MISTAKES = 3;
const HISTORY_LIMIT = 1000;

/** Techniques dont la validité ne dépend que des notes des cases du motif. */
const NOTES_OF_CELLS_ONLY = new Set(['nakedSingle', 'nakedPair', 'nakedTriple', 'nakedQuad', 'xyWing', 'xyzWing', 'uniqueRectangle']);

/**
 * Contradictions visibles dans les notes du joueur, établies sans la solution (seulement ce qu'il voit) :
 * - 'twin' : deux cases d'une même unité n'ont plus qu'un seul et même candidat (elles ne peuvent pas
 *   valoir toutes deux ce chiffre) ;
 * - 'nowhere' : dans une unité dont toutes les cases vides sont notées, un chiffre manquant n'apparaît
 *   dans aucune note (il n'a plus aucune place).
 * Une case qui a des notes ne garde comme candidats que ses notes non contredites par un chiffre posé.
 * @returns {{type:'twin'|'nowhere', unit:number, digit:number, cells:number[]}[]}
 */
export function noteContradictions(vals, shown) {
  const live = shown.map((m, i) => {
    if (vals[i] || !m) return m;
    let r = m;
    for (const p of PEERS[i]) if (vals[p]) r &= ~bit(vals[p]);
    return r;
  });
  const out = [];
  UNITS.forEach((unit, u) => {
    const empties = unit.filter((c) => !vals[c]);
    const singles = new Map();
    for (const c of empties) {
      if (!shown[c] || popcount(live[c]) !== 1) continue;
      const d = Math.log2(live[c]) + 1;
      if (!singles.has(d)) singles.set(d, []);
      singles.get(d).push(c);
    }
    for (const [d, cells] of singles) if (cells.length > 1) out.push({ type: 'twin', unit: u, digit: d, cells });
    if (empties.length && empties.every((c) => shown[c])) {
      const placed = unit.reduce((m, c) => (vals[c] ? m | bit(vals[c]) : m), 0);
      const noted = empties.reduce((m, c) => m | live[c], 0);
      for (let d = 1; d <= 9; d++) {
        if (!(placed & bit(d)) && !(noted & bit(d))) out.push({ type: 'nowhere', unit: u, digit: d, cells: empties });
      }
    }
  });
  return out;
}

export class Game {
  /**
   * @param {{puzzle:number[], solution:number[], level:string, mode?:string, maxMistakes?:number, id?:string, label?:string}} init
   */
  constructor({ puzzle, solution, level, mode = 'classic', maxMistakes = DEFAULT_MAX_MISTAKES, id = null, label = '' }) {
    this.id = id || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    this.mode = mode;
    this.level = level;
    this.label = label;
    this.puzzle = puzzle.slice();
    this.solution = solution.slice();
    this.values = puzzle.slice();
    this.corner = new Array(81).fill(0); // notes positionnelles (petite grille 3x3)
    this.center = new Array(81).fill(0); // notes centrales
    this.mistakes = 0;
    this.maxMistakes = maxMistakes; // 0 = illimité (mode zen)
    this.hintsUsed = 0;
    this.elapsed = 0; // ms
    this.status = 'playing'; // playing | won | lost
    this.history = [];
    this.future = [];
    this.secondChances = 0;
  }

  // ---------- Requêtes ----------
  isGiven(i) { return this.puzzle[i] !== 0; }
  isWrong(i) { return this.values[i] !== 0 && this.values[i] !== this.solution[i]; }
  isSolved() { return this.values.every((v, i) => v === this.solution[i]); }
  /** Nombre de chiffres d correctement placés. */
  countOf(d) { let n = 0; for (let i = 0; i < 81; i++) if (this.values[i] === d && !this.isWrong(i)) n++; return n; }
  remaining(d) { return 9 - this.countOf(d); }
  progress() {
    const empty = this.puzzle.filter((v) => !v).length;
    const filled = this.values.filter((v, i) => !this.puzzle[i] && v && v === this.solution[i]).length;
    return empty ? filled / empty : 1;
  }

  // ---------- Historique ----------
  snapshot() { return { v: this.values.slice(), c: this.corner.slice(), m: this.center.slice() }; }
  restore(s) { this.values = s.v.slice(); this.corner = s.c.slice(); this.center = s.m.slice(); }
  record() {
    this.history.push(this.snapshot());
    if (this.history.length > HISTORY_LIMIT) this.history.shift();
    this.future = [];
  }
  canUndo() { return this.history.length > 0 && this.status === 'playing'; }
  canRedo() { return this.future.length > 0 && this.status === 'playing'; }
  undo() {
    if (!this.canUndo()) return false;
    this.future.push(this.snapshot());
    this.restore(this.history.pop());
    return true;
  }
  redo() {
    if (!this.canRedo()) return false;
    this.history.push(this.snapshot());
    this.restore(this.future.pop());
    return true;
  }

  // ---------- Actions ----------
  /**
   * Pose un chiffre. Renvoie un résultat décrivant ce qui s'est passé (pour l'interface).
   * @returns {{type:'ignored'|'placed'|'mistake'|'cleared', cell:number, digit:number, completed?:number[], won?:boolean, lost?:boolean}}
   */
  place(i, d, { autoRemoveNotes = true } = {}) {
    if (this.status !== 'playing' || this.isGiven(i)) return { type: 'ignored', cell: i, digit: d };
    if (this.values[i] === d) {
      // Re-taper le même chiffre l'efface (comportement habituel).
      if (this.isWrong(i)) return this.erase(i);
      return { type: 'ignored', cell: i, digit: d };
    }
    if (this.values[i] && !this.isWrong(i)) return { type: 'ignored', cell: i, digit: d }; // case correcte : verrouillée
    this.record();
    this.values[i] = d;
    this.corner[i] = 0;
    this.center[i] = 0;
    if (d !== this.solution[i]) {
      this.mistakes++;
      const lost = this.maxMistakes > 0 && this.mistakes >= this.maxMistakes;
      if (lost) this.status = 'lost';
      return { type: 'mistake', cell: i, digit: d, lost };
    }
    if (autoRemoveNotes) {
      for (const p of PEERS[i]) { this.corner[p] &= ~bit(d); this.center[p] &= ~bit(d); }
    }
    const completed = this.completedUnitsAt(i);
    const won = this.isSolved();
    if (won) this.status = 'won';
    return { type: 'placed', cell: i, digit: d, completed, won };
  }

  /** Unités (0..26) complètes et correctes contenant la case i. */
  completedUnitsAt(i) {
    const out = [];
    for (const u of [rowOf(i), 9 + colOf(i), 18 + boxOf(i)]) {
      if (UNITS[u].every((c) => this.values[c] === this.solution[c])) out.push(u);
    }
    return out;
  }

  /** Bascule une note. kind = 'corner' | 'center'. */
  toggleNote(i, d, kind = 'corner') {
    if (this.status !== 'playing' || this.values[i]) return false;
    this.record();
    const arr = kind === 'center' ? this.center : this.corner;
    arr[i] ^= bit(d);
    return true;
  }

  /**
   * Bascule une note dans plusieurs cases d'un coup (une seule étape d'annulation).
   * Si au moins une case vide n'a pas la note, on l'ajoute partout ; si toutes l'ont, on la retire partout.
   * Les cases remplies sont ignorées.
   * @returns {{cells:number[], added:boolean}|null} cases modifiées, ou null si rien n'a changé
   */
  toggleNoteMany(indices, d, kind = 'corner') {
    if (this.status !== 'playing') return null;
    const arr = kind === 'center' ? this.center : this.corner;
    const b = bit(d);
    const empty = [...new Set(indices)].filter((i) => i >= 0 && i < 81 && !this.values[i]);
    if (!empty.length) return null;
    const added = empty.some((i) => !(arr[i] & b));
    const cells = empty.filter((i) => !!(arr[i] & b) !== added);
    this.record();
    for (const i of cells) arr[i] ^= b;
    return { cells, added };
  }

  /** Efface plusieurs cases d'un coup (une seule étape d'annulation). Renvoie les cases effacées. */
  eraseMany(indices) {
    if (this.status !== 'playing') return [];
    const cells = [...new Set(indices)].filter((i) => i >= 0 && i < 81 && !this.isGiven(i)
      && !(this.values[i] && !this.isWrong(i)) && (this.values[i] || this.corner[i] || this.center[i]));
    if (!cells.length) return [];
    this.record();
    for (const i of cells) { this.values[i] = 0; this.corner[i] = 0; this.center[i] = 0; }
    return cells;
  }

  erase(i) {
    if (this.status !== 'playing' || this.isGiven(i)) return { type: 'ignored', cell: i };
    if (this.values[i] && !this.isWrong(i)) return { type: 'ignored', cell: i };
    if (!this.values[i] && !this.corner[i] && !this.center[i]) return { type: 'ignored', cell: i };
    this.record();
    this.values[i] = 0;
    this.corner[i] = 0;
    this.center[i] = 0;
    return { type: 'cleared', cell: i };
  }

  /** Notes rapides : remplit toutes les notes positionnelles possibles. */
  fastNotes() {
    if (this.status !== 'playing') return 0;
    const vals = this.values.map((v, i) => (this.isWrong(i) ? 0 : v));
    const cands = computeCandidates(vals);
    let changed = 0;
    const next = this.corner.slice();
    for (let i = 0; i < 81; i++) {
      if (this.values[i]) continue;
      if (next[i] !== cands[i]) { next[i] = cands[i]; changed++; }
    }
    if (!changed) return 0;
    this.record();
    this.corner = next;
    return changed;
  }

  clearAllNotes() {
    if (!this.corner.some(Boolean) && !this.center.some(Boolean)) return false;
    this.record();
    this.corner.fill(0);
    this.center.fill(0);
    return true;
  }

  /** Reprend après une défaite : remet une erreur de marge. */
  secondChance() {
    if (this.status !== 'lost') return false;
    this.status = 'playing';
    this.mistakes = this.maxMistakes - 1;
    this.secondChances++;
    return true;
  }

  restart() {
    this.values = this.puzzle.slice();
    this.corner.fill(0);
    this.center.fill(0);
    this.mistakes = 0;
    this.hintsUsed = 0;
    this.elapsed = 0;
    this.status = 'playing';
    this.history = [];
    this.future = [];
  }

  // ---------- Indices ----------
  /**
   * Calcule un indice expliqué.
   * @returns {{kind:'error', cell:number, text:string} | {kind:'step', step:object, reveal:{cell:number,digit:number}|null, notesAffected:boolean} | {kind:'reveal', reveal:{cell:number,digit:number}, text:string} | null}
   */
  hint() {
    if (this.status !== 'playing') return null;
    const wrong = [];
    for (let i = 0; i < 81; i++) if (this.isWrong(i)) wrong.push(i);
    if (wrong.length) {
      return { kind: 'error', cell: wrong[0], msg: { k: 'hint.wrongValue', p: { cell: { $c: wrong[0] } } } };
    }
    // Si une note contredit la solution, on le signale.
    for (let i = 0; i < 81; i++) {
      if (this.values[i]) continue;
      const notes = this.corner[i] | this.center[i];
      if (notes && !(notes & bit(this.solution[i]))) {
        return { kind: 'error', cell: i, msg: { k: 'hint.wrongNotes', p: { cell: { $c: i } } } };
      }
    }
    const vals = this.values.slice();
    const cands = computeCandidates(vals);
    const s = nextStep(vals, cands);
    if (!s) {
      const cell = this.bestRevealCell(cands);
      return { kind: 'reveal', reveal: { cell, digit: this.solution[cell] },
        msg: { k: 'hint.stuck', p: { cell: { $c: cell } } } };
    }
    if (s.place) return { kind: 'step', step: s, reveal: s.place, notesAffected: false };
    // Élimination : on cherche la prochaine case qu'elle permet de remplir.
    const v2 = vals.slice(), c2 = cands.slice();
    applyStep(v2, c2, s);
    let reveal = null;
    for (let k = 0; k < 200 && !reveal; k++) {
      const n = nextStep(v2, c2);
      if (!n) break;
      if (n.place) reveal = n.place;
      else applyStep(v2, c2, n);
    }
    if (!reveal) { const cell = this.bestRevealCell(cands); reveal = { cell, digit: this.solution[cell] }; }
    const notesAffected = s.eliminations.some(({ cell, digit }) => (this.corner[cell] | this.center[cell]) & bit(digit));
    return { kind: 'step', step: s, reveal, notesAffected };
  }

  bestRevealCell(cands) {
    let best = -1, n = 10;
    for (let i = 0; i < 81; i++) {
      if (this.values[i]) continue;
      const k = popcount(cands[i]);
      if (k < n) { n = k; best = i; }
    }
    return best;
  }

  /** Applique les éliminations d'un indice dans les notes du joueur. */
  applyEliminations(step) {
    this.record();
    for (const { cell, digit } of step.eliminations) { this.corner[cell] &= ~bit(digit); this.center[cell] &= ~bit(digit); }
    this.hintsUsed++;
  }
  /** Révèle (pose) un chiffre au titre d'un indice. */
  reveal({ cell, digit }, opts) {
    this.hintsUsed++;
    return this.place(cell, digit, opts);
  }

  // ---------- Apprentissage ----------
  /**
   * Candidats utilisés par le mode Apprentissage : calculés d'après les chiffres posés
   * (erreurs ignorées), affinés par les notes positionnelles du joueur quand elles
   * existent et contiennent bien la solution.
   */
  /**
   * État analysé par le mode Apprentissage : uniquement ce que le joueur voit.
   * - vals : chiffres posés (les chiffres faux, affichés en rouge, sont traités comme des cases vides inconnues) ;
   * - shown : notes visibles (positionnelles + centrales), 0 pour une case sans notes ;
   * - cands : état passé au moteur ; une case sans notes y vaut « tous les chiffres » (inconnu), ce qui ne
   *   permet aucune déduction fausse, et les étapes qui s'appuieraient dessus sont ensuite écartées
   *   (voir visibleSteps) ;
   * - info : notes absentes, notes en conflit avec un chiffre posé, notes qui excluent le bon chiffre,
   *   notes qui se contredisent entre elles (noteContradictions).
   * La solution ne sert jamais à construire l'état ; elle sert seulement de garde-fou (visibleSteps).
   */
  learningCandidates() {
    const vals = this.values.map((v, i) => (this.isWrong(i) ? 0 : v));
    const shown = new Array(81).fill(0);
    const cands = new Array(81).fill(0);
    const info = { empty: 0, noted: 0, missingNotes: 0, wrongValues: 0, conflicts: [], excludesSolution: 0 };
    for (let i = 0; i < 81; i++) {
      if (vals[i]) continue;
      if (this.values[i]) info.wrongValues++;
      info.empty++;
      const m = (this.corner[i] | this.center[i]) & 0x1ff;
      if (!m) { cands[i] = 0x1ff; info.missingNotes++; continue; }
      info.noted++;
      shown[i] = m; cands[i] = m;
      for (const p of PEERS[i]) if (vals[p] && (m & bit(vals[p]))) info.conflicts.push({ cell: i, digit: vals[p] });
      if (!(m & bit(this.solution[i]))) info.excludesSolution++;
    }
    // Doublons (une même note peut contredire plusieurs chiffres identiques).
    info.conflicts = info.conflicts.filter((c, k, a) => a.findIndex((x) => x.cell === c.cell && x.digit === c.digit) === k);
    info.contradictions = noteContradictions(vals, shown);
    return { vals, cands, shown, info };
  }
  /**
   * Garde seulement les étapes entièrement visibles : cases du motif et candidats utilisés présents dans les
   * notes du joueur, éliminations limitées aux notes affichées. Écarte aussi toute étape qui serait fausse
   * (notes erronées du joueur), sans rien révéler de la solution.
   */
  visibleSteps(all, shown) {
    const out = {};
    // Cases dont les notes excluent le bon chiffre : tout raisonnement qui s'appuie sur elles est faux,
    // même si sa conclusion tombe juste par hasard. On écarte donc chaque étape qui les utilise.
    const bad = new Set();
    for (let i = 0; i < 81; i++) if (shown[i] && !(shown[i] & bit(this.solution[i]))) bad.add(i);
    const unitsOf = (i) => [rowOf(i), 9 + colOf(i), 18 + boxOf(i)];
    // Notes qui se contredisent (ex. deux cases d'une ligne réduites au même seul candidat) : aucune
    // technique ne doit s'appuyer sur la zone touchée, même si sa conclusion est juste par hasard.
    // Établi sans la solution, pour que l'indice ne soit jamais logiquement impossible à l'écran.
    const vals = this.values.map((v, i) => (this.isWrong(i) ? 0 : v));
    const contradicted = new Set();
    for (const { unit } of noteContradictions(vals, shown)) for (const c of UNITS[unit]) contradicted.add(c);
    const touchesContradiction = (s) => contradicted.size > 0 && [
      ...s.cells, ...s.pcands.map((p) => p.cell), ...s.eliminations.map((e) => e.cell), ...(s.place ? [s.place.cell] : []),
    ].some((c) => contradicted.has(c));
    const relies = (s) => {
      if (!bad.size) return false;
      const used = new Set([...s.cells, ...s.pcands.map((p) => p.cell)]);
      // Les sous-ensembles « nus », ailes et rectangles ne dépendent que des notes de leurs propres cases :
      // une note manquante ailleurs dans l'unité ne les rend pas faux.
      if (!NOTES_OF_CELLS_ONLY.has(s.technique)) {
        // Pointage / réduction : seule la première unité (bloc, ou ligne) porte le raisonnement.
        const units = ['pointing', 'claiming'].includes(s.technique) ? s.units.slice(0, 1) : s.units || [];
        for (const u of units) for (const c of UNITS[u]) used.add(c);
      }
      // Un lien fort (deux seules places dans une unité) dépend de toutes les cases de cette unité.
      for (const l of s.links || []) {
        if (!l.strong) continue;
        const ub = unitsOf(l.b);
        for (const u of unitsOf(l.a)) if (ub.includes(u)) for (const c of UNITS[u]) used.add(c);
      }
      for (const c of used) if (bad.has(c)) return true;
      return false;
    };
    for (const [k, steps] of Object.entries(all)) {
      const ok = [];
      for (const s of steps) {
        // La case d'un placement peut être sans notes (dernière case libre, singleton caché) : la déduction
        // ne repose alors que sur les chiffres posés et les notes des autres cases.
        const free = (c) => s.place && s.place.cell === c && !shown[c];
        if (s.cells.some((c) => (!this.values[c] || this.isWrong(c)) && !shown[c] && !free(c))) continue;
        if (s.pcands.some(({ cell, digit }) => !(shown[cell] & bit(digit)) && !free(cell))) continue;
        if (s.place) {
          if (this.solution[s.place.cell] !== s.place.digit) continue;
          if (shown[s.place.cell] && !(shown[s.place.cell] & bit(s.place.digit))) continue;
        }
        if (relies(s) || touchesContradiction(s)) continue;
        const eliminations = s.eliminations.filter(({ cell, digit }) => shown[cell] & bit(digit));
        if (!s.place && !eliminations.length) continue;
        if (eliminations.some(({ cell, digit }) => this.solution[cell] === digit)) continue;
        ok.push(eliminations.length === s.eliminations.length ? s : { ...s, eliminations });
      }
      if (ok.length) out[k] = ok;
    }
    return out;
  }
  /** Applique une étape du mode Apprentissage (annulable) : exactement ce qui a été montré. */
  applyLearningStep(step, cands, opts) {
    if (this.status !== 'playing') return { type: 'ignored' };
    if (step.place) return this.place(step.place.cell, step.place.digit, opts);
    this.record();
    let count = 0;
    for (const { cell, digit } of step.eliminations) {
      if ((this.corner[cell] | this.center[cell]) & bit(digit)) count++;
      this.corner[cell] &= ~bit(digit); this.center[cell] &= ~bit(digit);
    }
    return { type: 'eliminated', count };
  }

  // ---------- Sérialisation ----------
  toJSON() {
    return {
      v: 2, id: this.id, mode: this.mode, level: this.level, label: this.label,
      puzzle: this.puzzle, solution: this.solution, values: this.values, corner: this.corner, center: this.center,
      mistakes: this.mistakes, maxMistakes: this.maxMistakes, hintsUsed: this.hintsUsed, elapsed: this.elapsed,
      status: this.status, history: this.history.slice(-200), future: this.future.slice(-200), secondChances: this.secondChances,
    };
  }
  static fromJSON(o) {
    const g = new Game(o);
    for (const k of ['values', 'corner', 'center', 'mistakes', 'hintsUsed', 'elapsed', 'status', 'history', 'future', 'secondChances']) {
      if (o[k] !== undefined) g[k] = Array.isArray(o[k]) ? o[k].slice() : o[k];
    }
    return g;
  }
}

