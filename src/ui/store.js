// Persistance locale (localStorage) avec repli en mémoire si indisponible.
const PREFIX = 'sudoku:';
const memory = new Map();
let ls = null;
try {
  ls = window.localStorage;
  ls.setItem(PREFIX + 'probe', '1');
  ls.removeItem(PREFIX + 'probe');
} catch { ls = null; }

export function load(key, fallback = null) {
  try {
    const raw = ls ? ls.getItem(PREFIX + key) : memory.get(key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch { return fallback; }
}
export function save(key, value) {
  const raw = JSON.stringify(value);
  try { if (ls) ls.setItem(PREFIX + key, raw); else memory.set(key, raw); } catch { memory.set(key, raw); }
}
export function remove(key) {
  try { if (ls) ls.removeItem(PREFIX + key); } catch { /* ignore */ }
  memory.delete(key);
}

// ---------- Réglages ----------
export const DEFAULT_SETTINGS = {
  theme: 'auto', // auto | light | dark | contrast
  mistakeLimit: true,
  highlightUnits: true,
  highlightSame: true,
  highlightNotes: true,
  autoRemoveNotes: true,
  hideCompleted: true,
  digitFirst: false,
  showTimer: true,
  sound: false,
  haptics: true,
  reduceMotion: false,
  lastLevel: 'medium',
};
export function loadSettings() { return { ...DEFAULT_SETTINGS, ...load('settings', {}) }; }
export const saveSettings = (s) => save('settings', s);

// ---------- Statistiques ----------
const emptyLevelStats = () => ({ played: 0, won: 0, lost: 0, best: null, totalTime: 0, streak: 0, bestStreak: 0, noMistake: 0 });
export function loadStats() {
  const s = load('stats', {});
  return { levels: s.levels || {}, daily: s.daily || {}, dailyStreak: s.dailyStreak || 0, lastDaily: s.lastDaily || null };
}
export function levelStats(stats, level) {
  return (stats.levels[level] ||= emptyLevelStats());
}
export function recordStart(level) {
  const stats = loadStats();
  levelStats(stats, level).played++;
  save('stats', stats);
}
/** Enregistre une fin de partie, renvoie {record:boolean, stats}. */
export function recordEnd(game, won) {
  const stats = loadStats();
  const ls = levelStats(stats, game.level);
  let record = false;
  if (won) {
    ls.won++;
    ls.totalTime += game.elapsed;
    if (ls.best == null || game.elapsed < ls.best) { record = ls.best != null; ls.best = game.elapsed; }
    ls.streak++;
    ls.bestStreak = Math.max(ls.bestStreak, ls.streak);
    if (game.mistakes === 0) ls.noMistake++;
    if (game.mode === 'daily') {
      const key = game.label;
      if (!stats.daily[key]) {
        stats.daily[key] = { time: game.elapsed, mistakes: game.mistakes };
        const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1);
        stats.dailyStreak = stats.lastDaily === dateKey(yesterday) ? stats.dailyStreak + 1 : 1;
        stats.lastDaily = key;
      }
    }
  } else {
    ls.lost++;
    ls.streak = 0;
  }
  save('stats', stats);
  return { record, stats };
}
export function dateKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
