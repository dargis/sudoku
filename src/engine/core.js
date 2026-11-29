// Géométrie de la grille et utilitaires partagés par tout le moteur.
// Cellules indexées 0..80 (ligne * 9 + colonne). Candidats en masque de bits :
// le chiffre d (1..9) correspond au bit (1 << (d - 1)).

export const ALL = 0x1ff;

export const rowOf = (i) => (i / 9) | 0;
export const colOf = (i) => i % 9;
export const boxOf = (i) => ((rowOf(i) / 3) | 0) * 3 + ((colOf(i) / 3) | 0);

/** 27 unités : 0..8 lignes, 9..17 colonnes, 18..26 blocs. */
export const UNITS = [];
for (let r = 0; r < 9; r++) UNITS.push([...Array(9)].map((_, c) => r * 9 + c));
for (let c = 0; c < 9; c++) UNITS.push([...Array(9)].map((_, r) => r * 9 + c));
for (let b = 0; b < 9; b++) {
  const r0 = ((b / 3) | 0) * 3, c0 = (b % 3) * 3;
  const cells = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) cells.push((r0 + r) * 9 + c0 + c);
  UNITS.push(cells);
}
export const ROWS = UNITS.slice(0, 9);
export const COLS = UNITS.slice(9, 18);
export const BOXES = UNITS.slice(18, 27);

/** Pour chaque cellule : ses 20 « pairs » (même ligne, colonne ou bloc). */
export const PEERS = [...Array(81)].map((_, i) => {
  const s = new Set([...ROWS[rowOf(i)], ...COLS[colOf(i)], ...BOXES[boxOf(i)]]);
  s.delete(i);
  return [...s];
});
const PEER_SET = PEERS.map((p) => new Set(p));
export const sees = (a, b) => a !== b && PEER_SET[a].has(b);

export const bit = (d) => 1 << (d - 1);
export const popcount = (m) => {
  let n = 0;
  while (m) { m &= m - 1; n++; }
  return n;
};
/** Liste des chiffres d'un masque. */
export const digitsOf = (m) => {
  const out = [];
  for (let d = 1; d <= 9; d++) if (m & bit(d)) out.push(d);
  return out;
};
export const singleDigit = (m) => 32 - Math.clz32(m); // valable si popcount(m) === 1

/** Nom lisible d'une cellule : « L3C5 ». */
export const cellName = (i) => `L${rowOf(i) + 1}C${colOf(i) + 1}`;
export const unitName = (u) =>
  u < 9 ? `la ligne ${u + 1}` : u < 18 ? `la colonne ${u - 8}` : `le bloc ${u - 17}`;

/** Analyse une chaîne de 81 caractères (chiffres, « . », « 0 »). */
export function parseGrid(str) {
  const clean = String(str).replace(/[^0-9.]/g, '');
  if (clean.length !== 81) return null;
  return [...clean].map((ch) => (ch === '.' ? 0 : +ch));
}
export const gridToString = (g) => g.map((v) => (v ? v : '.')).join('');

/** Candidats de chaque cellule vide d'après les valeurs posées. */
export function computeCandidates(values) {
  const cands = new Array(81).fill(0);
  for (let i = 0; i < 81; i++) {
    if (values[i]) continue;
    let m = ALL;
    for (const p of PEERS[i]) if (values[p]) m &= ~bit(values[p]);
    cands[i] = m;
  }
  return cands;
}

/** Liste des cellules en conflit (même chiffre deux fois dans une unité). */
export function findConflicts(values) {
  const bad = new Set();
  for (const unit of UNITS) {
    const seen = new Map();
    for (const i of unit) {
      const v = values[i];
      if (!v) continue;
      if (seen.has(v)) { bad.add(i); bad.add(seen.get(v)); } else seen.set(v, i);
    }
  }
  return [...bad];
}

/** Générateur pseudo-aléatoire déterministe (mulberry32). */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffle(arr, rand) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
export function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
