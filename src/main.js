// Sudoku : contrôleur principal de l'interface.
import { PEERS, UNITS, rowOf, colOf, bit, parseGrid, gridToString, findConflicts } from './engine/core.js';
import { solve } from './engine/solver.js';
import { TECHNIQUES, TECHNIQUE_KEYS, findAll, consequence } from './engine/logic.js';
import { t, tm, initI18n, setLanguage, getLanguage, getLanguages, onLanguageChange, fmtDate, has } from './i18n.js';
import { generate, generateExercise, LEVELS, LEVEL_KEYS, dailySeed, dailyLevel, classify } from './engine/generator.js';
import { Game, DEFAULT_MAX_MISTAKES } from './game/game.js';
import { createBoard, renderBoard, animateCells } from './ui/board.js';
import { icon, hydrateIcons } from './ui/icons.js';
import { feedback, configureFeedback } from './ui/feedback.js';
import { confetti } from './ui/confetti.js';
import * as store from './ui/store.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const app = $('#app');

// ---------------------------------------------------------------- État
const S = {
  settings: store.loadSettings(),
  game: null,
  selected: -1,
  multi: new Set(), // sélection multiple (PC) : contient aussi la case active quand elle sert
  anchor: -1, // point de départ des sélections rectangulaires (Maj+clic, Maj+flèches)
  paint: null, // glisser en « chiffre d'abord » : { d, mode, on }
  mode: 'pen', // pen | corner | center
  locked: 0, // chiffre verrouillé (saisie « chiffre d'abord »)
  paused: false,
  hint: null,
  screen: 'home',
  level: null,
  editor: { values: new Array(81).fill(0), selected: 0, showSolution: false, solution: null, verdict: null },
  lastTick: 0,
  sheetClose: null,
  learn: { on: false, view: 'list', mode: 'show', tech: null, idx: 0, step: 1, picked: new Set(), hintLevel: 0, key: '', res: {}, vals: null, cands: null },
};
S.level = S.settings.lastLevel in LEVELS ? S.settings.lastLevel : 'medium';

const reducedMotion = () => S.settings.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------------------------------------------------------------- Utilitaires
export function fmtTime(ms) {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const p = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(r)}` : `${p(m)}:${p(r)}`;
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let toastTimer = 0;
function toast(msg, ms = 2200) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  t.classList.remove('show'); void t.offsetWidth; t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.classList.remove('show'); setTimeout(() => (t.hidden = true), 250); }, ms);
}

// ---------------------------------------------------------------- Thème
function applyTheme() {
  const t = S.settings.theme;
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  const theme = t === 'contrast' ? 'contrast' : dark ? 'dark' : 'light';
  document.documentElement.dataset.theme = theme;
  document.documentElement.classList.toggle('reduce-motion', reducedMotion());
  $('#meta-theme').setAttribute('content', { light: '#f4f5fb', dark: '#0e1120', contrast: '#000000' }[theme]);
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);

/** Titre lisible d'une partie (accueil, en-tête). */
function gameTitle(g) {
  if (g.mode === 'daily') return t('game.titleDaily', { level: t(`level.${g.level}`) });
  if (g.mode === 'custom') return t('game.custom');
  if (g.mode === 'exercise') return t('game.exercise');
  return t(`level.${g.level}`);
}

// ---------------------------------------------------------------- Écrans
function show(screen) {
  S.screen = screen;
  app.dataset.screen = screen;
  closeSheet();
  if (screen === 'home') renderHome();
  if (screen === 'game') renderGame();
  if (screen === 'editor') renderEditor();
  window.scrollTo(0, 0);
}

// ---------------------------------------------------------------- Accueil
function buildLevels() {
  const wrap = $('#levels');
  wrap.innerHTML = LEVEL_KEYS.map((k) => `
    <button class="level" role="radio" data-level="${k}" aria-checked="${k === S.level}">
      <span class="level-dots" aria-hidden="true">${[0, 1, 2, 3, 4].map((n) => `<i class="${n <= LEVEL_KEYS.indexOf(k) ? 'on' : ''}"></i>`).join('')}</span>
      <span class="level-name">${t(`level.${k}`)}</span>
      <span class="level-best" data-best="${k}"></span>
    </button>`).join('');
  wrap.addEventListener('click', (e) => {
    const b = e.target.closest('.level');
    if (!b) return;
    S.level = b.dataset.level;
    S.settings.lastLevel = S.level;
    store.saveSettings(S.settings);
    feedback.tap();
    renderHome();
  });
}

function renderHome() {
  const stats = store.loadStats();
  for (const b of $$('.level')) {
    const k = b.dataset.level;
    b.setAttribute('aria-checked', k === S.level);
    const st = stats.levels[k];
    b.querySelector('.level-name').textContent = t(`level.${k}`);
    b.querySelector('.level-best').textContent = st?.best != null ? t('home.best', { time: fmtTime(st.best) }) : st?.played ? t('home.wonOf', { won: st.won, played: st.played }) : t('home.neverPlayed');
  }
  const saved = store.load('game');
  const card = $('#continue-card');
  if (saved && saved.status === 'playing') {
    const g = Game.fromJSON(saved);
    card.hidden = false;
    $('#continue-title').textContent = gameTitle(g);
    $('#continue-meta').textContent = t('home.continueMeta', { time: fmtTime(g.elapsed), pct: Math.round(g.progress() * 100), count: g.mistakes });
    $('#continue-progress').style.width = `${Math.round(g.progress() * 100)}%`;
  } else card.hidden = true;

  const now = new Date();
  const key = store.dateKey(now);
  $('#daily-day').textContent = now.getDate();
  $('#daily-month').textContent = fmtDate(now, { month: 'short' });
  $('#daily-date').textContent = fmtDate(now, { weekday: 'long', day: 'numeric', month: 'long' });
  $('#daily-level').textContent = t(`level.${dailyLevel(now)}`);
  const done = stats.daily[key];
  $('#daily-card').classList.toggle('done', !!done);
  $('#daily-meta').textContent = done
    ? t('daily.done', { time: fmtTime(done.time), count: stats.dailyStreak })
    : stats.dailyStreak ? t('daily.streak', { count: stats.dailyStreak }) : t('daily.same');
  $('#daily-btn').textContent = done ? t('daily.replay') : t('daily.play');
}

// ---------------------------------------------------------------- Génération
let worker = null, workerOk = true, reqId = 0;
function generateAsync(level, seed, exercise = null) {
  const fallback = () => new Promise((res) => setTimeout(() => {
    if (exercise) { res(generateExercise(exercise, { seed }) || { failed: true }); return; }
    const g = generate(level, { seed });
    res({ puzzle: g.puzzle, solution: g.solution, level: g.level });
  }, 30));
  if (!workerOk || typeof Worker === 'undefined') return fallback();
  return new Promise((resolve) => {
    try {
      worker ||= new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    } catch { workerOk = false; resolve(fallback()); return; }
    const id = ++reqId;
    const onMsg = (e) => { if (e.data.id !== id) return; cleanup(); resolve(e.data); };
    const onErr = () => { cleanup(); workerOk = false; worker = null; resolve(fallback()); };
    const cleanup = () => { worker?.removeEventListener('message', onMsg); worker?.removeEventListener('error', onErr); };
    worker.addEventListener('message', onMsg);
    worker.addEventListener('error', onErr);
    worker.postMessage({ id, level, seed, exercise });
  });
}

async function newGame(level, { seed = null, mode = 'classic', label = '' } = {}) {
  const loading = $('#loading');
  loading.hidden = false;
  const t0 = performance.now();
  const g = await generateAsync(level, seed);
  // Laisse l'animation de chargement respirer un instant (évite le flash).
  const wait = Math.max(0, 450 - (performance.now() - t0));
  await new Promise((r) => setTimeout(r, reducedMotion() ? 0 : wait));
  loading.hidden = true;
  startGame(new Game({ puzzle: g.puzzle, solution: g.solution, level: g.level, mode, label, maxMistakes: S.settings.mistakeLimit ? DEFAULT_MAX_MISTAKES : 0 }));
}

function startGame(game, { fresh = true } = {}) {
  S.game = game;
  S.selected = -1;
  S.locked = 0;
  S.hint = null;
  S.paused = false;
  S.mode = 'pen';
  if (fresh && game.mode !== 'exercise') store.recordStart(game.level);
  S.learn.view = 'list'; S.learn.key = '';
  persist();
  show('game');
  if (fresh && !reducedMotion()) {
    const order = [...Array(81).keys()];
    animateCells(gameCells, order.filter((i) => game.puzzle[i]), 'intro', { origin: 40, stagger: 28 });
  }
  // Sélection initiale : première case vide au centre, pour un départ immédiat au clavier.
  S.selected = game.values.findIndex((v) => !v);
  renderGame();
}

function startDaily() {
  const now = new Date();
  const key = store.dateKey(now);
  const saved = store.load('game');
  if (saved && saved.mode === 'daily' && saved.label === key && saved.status === 'playing') {
    startGame(Game.fromJSON(saved), { fresh: false });
    return;
  }
  newGame(dailyLevel(now), { seed: dailySeed(now), mode: 'daily', label: key });
}

function continueGame() {
  const saved = store.load('game');
  if (!saved) return;
  startGame(Game.fromJSON(saved), { fresh: false });
}

function persist() {
  if (S.game) store.save('game', S.game.toJSON());
}

// ---------------------------------------------------------------- Rendu du jeu
let gameCells = [];
function hintModel() {
  if (S.learn.on && S.game) { const lm = learnModel(); if (lm) return lm; }
  const h = S.hint;
  if (!h) return null;
  if (h.kind === 'error') return { focus: [h.cell] };
  if (h.kind === 'reveal') return { reveal: h.reveal.cell };
  const s = h.step;
  const elimMap = new Map();
  for (const { cell, digit } of s.eliminations) {
    if (!elimMap.has(cell)) elimMap.set(cell, new Set());
    elimMap.get(cell).add(digit);
  }
  return {
    focus: s.cells,
    unitCells: s.units.length ? [...new Set(s.units.flatMap((u) => UNITS[u]))] : null,
    elim: new Set(elimMap.keys()),
    elimMap,
    reveal: h.showReveal || s.place ? h.reveal.cell : -1,
  };
}

function currentDigit() {
  const g = S.game;
  const ls = currentLearnStep();
  if (ls && S.learn.view === 'lesson' && ls.digit) return ls.digit;
  if (S.locked) return S.locked;
  if (S.selected >= 0 && g.values[S.selected] && !g.isWrong(S.selected)) return g.values[S.selected];
  return 0;
}

function renderGame() {
  const g = S.game;
  if (!g) return;
  if (!multiActive()) S.multi.clear(); // sélection devenue caduque (case active déplacée ailleurs)
  const lvl = t(`level.${g.level}`);
  $('#game-level').textContent = g.mode === 'daily' ? lvl : gameTitle(g);
  $('#game-sub').textContent = g.mode === 'daily' ? t('game.subDaily') : g.mode === 'custom' ? t('game.subCustom', { level: lvl })
    : g.mode === 'exercise' ? t('game.subExercise', { name: t(`tech.${g.label}.name`) }) : t('game.subClassic');
  renderLearnStrip();
  renderBoard(gameCells, {
    values: g.values, isGiven: (i) => g.isGiven(i), isWrong: (i) => g.isWrong(i),
    corner: g.corner, center: g.center, selected: S.selected, multi: multiActive() ? S.multi : null, digit: currentDigit(),
    settings: S.settings, hint: hintModel(),
  });
  drawLinks();
  // Erreurs.
  const mw = $('#mistakes');
  if (g.maxMistakes > 0) {
    mw.innerHTML = [...Array(g.maxMistakes)].map((_, n) => `<i class="${n < g.mistakes ? 'on' : ''}"></i>`).join('') + `<span class="sr-only">${t('game.mistakesOf', { n: g.mistakes, max: g.maxMistakes })}</span>`;
  } else mw.innerHTML = `<span class="stat-value">${g.mistakes}</span>`;
  $('#mistakes-wrap').classList.toggle('danger', g.maxMistakes > 0 && g.mistakes === g.maxMistakes - 1);
  $('#hints-used').textContent = g.hintsUsed;
  // Chrono.
  $('#timer-btn').hidden = false;
  $('#timer').textContent = S.settings.showTimer ? fmtTime(g.elapsed) : '';
  $('#timer-btn').classList.toggle('no-time', !S.settings.showTimer);
  // Pause.
  $('#pause-overlay').hidden = !S.paused;
  $('#board').classList.toggle('paused', S.paused);
  $('#pause-meta').textContent = t('game.pauseMeta', { level: lvl, time: fmtTime(g.elapsed), pct: Math.round(g.progress() * 100) });
  // Modes.
  for (const b of $$('.mode')) b.setAttribute('aria-checked', b.dataset.mode === S.mode);
  app.dataset.mode = S.mode;
  // Boutons.
  $('#undo-btn').disabled = !g.canUndo();
  $('#redo-btn').disabled = !g.canRedo();
  // Pavé.
  for (const b of $$('#numpad .num')) {
    const d = +b.dataset.d;
    const rem = g.remaining(d);
    b.querySelector('.num-count').textContent = rem;
    b.classList.toggle('done', rem === 0 && S.settings.hideCompleted);
    b.classList.toggle('locked', S.locked === d);
    b.setAttribute('aria-label', t('game.numLabel', { d, count: rem }));
  }
}

// ---------------------------------------------------------------- Saisie (jeu)
function canPlay() { return S.game && S.game.status === 'playing' && !S.paused; }

// Sélection multiple : active seulement si elle compte au moins 2 cases dont la case active.
function multiActive() { return S.multi.size > 1 && S.multi.has(S.selected); }
/** Cases visées par une saisie : la sélection multiple, sinon la case active. */
function targetCells() { return multiActive() ? [...S.multi] : S.selected >= 0 ? [S.selected] : []; }
function rectCells(a, b) {
  const r0 = Math.min(rowOf(a), rowOf(b)), r1 = Math.max(rowOf(a), rowOf(b));
  const c0 = Math.min(colOf(a), colOf(b)), c1 = Math.max(colOf(a), colOf(b));
  const out = [];
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) out.push(r * 9 + c);
  return out;
}
/** Une note en mode Stylo n'a pas de sens sur plusieurs cases : on passe en note de coin. */
const noteModeFor = (mode) => (mode === 'pen' ? 'corner' : mode);

function selectCell(i, e) {
  if (!canPlay()) return;
  if (S.learn.on && S.learn.view === 'find') { togglePick(i); return; }
  S.paint = null;
  const mouse = e && e.pointerType !== 'touch';
  if (mouse && (e.ctrlKey || e.metaKey)) {
    // Ctrl+clic : ajoute ou retire la case.
    if (!multiActive()) { S.multi.clear(); if (S.selected >= 0) S.multi.add(S.selected); }
    if (S.multi.has(i)) {
      S.multi.delete(i);
      if (S.selected === i) S.selected = S.multi.size ? [...S.multi].pop() : -1;
    } else { S.multi.add(i); S.selected = i; }
    if (S.multi.size < 2) S.multi.clear();
    feedback.tap(); renderGame();
    return;
  }
  if (mouse && e.shiftKey && S.selected >= 0) {
    // Maj+clic : rectangle depuis le point d'ancrage.
    if (S.anchor < 0 || !(multiActive() || S.anchor === S.selected)) S.anchor = S.selected;
    S.multi = new Set(rectCells(S.anchor, i));
    S.selected = i;
    feedback.tap(); renderGame();
    return;
  }
  S.multi.clear();
  S.anchor = i;
  S.selected = i;
  if (S.settings.digitFirst && S.locked) {
    const before = S.game.corner[i], beforeC = S.game.center[i];
    applyDigit(i, S.locked);
    // En mode note, glisser ensuite « peint » la même action sur les cases survolées.
    if (S.mode !== 'pen') {
      const arr = S.mode === 'center' ? S.game.center : S.game.corner;
      const changed = S.mode === 'center' ? beforeC !== arr[i] : before !== arr[i];
      if (changed) S.paint = { d: S.locked, mode: S.mode, on: !!(arr[i] & (1 << (S.locked - 1))) };
    }
  } else { feedback.tap(); renderGame(); }
}

/** Glisser (souris ou doigt) : étend la sélection, ou peint la note en « chiffre d'abord ». */
function dragCell(i, e) {
  if (!canPlay() || S.selected < 0) return;
  if (S.learn.on && S.learn.view === 'find') return;
  if (S.settings.digitFirst && S.locked) {
    const p = S.paint;
    if (!p || p.d !== S.locked) return;
    const g = S.game;
    const arr = p.mode === 'center' ? g.center : g.corner;
    if (g.values[i] || !!(arr[i] & (1 << (p.d - 1))) === p.on) return;
    applyNotes([i], p.d, p.mode);
    return;
  }
  if (!multiActive()) { S.multi.clear(); S.multi.add(S.selected); }
  if (S.multi.has(i)) return;
  S.multi.add(i);
  renderGame();
}

/** Bascule une note dans plusieurs cases (une seule étape d'annulation). */
function applyNotes(cells, d, mode) {
  const g = S.game;
  clearHint();
  learnAfterMove();
  const r = g.toggleNoteMany(cells, d, noteModeFor(mode));
  if (!r) { renderGame(); return; }
  feedback.note();
  persist();
  renderGame();
  if (r.cells.length) animateCells(gameCells, r.cells, 'note');
}

/** Saisie d'un chiffre sur la cible courante (case active ou sélection multiple). */
function inputDigit(d, mode) {
  const cells = targetCells();
  if (!cells.length) { toast(t('toast.pickCell')); return; }
  if (cells.length > 1) applyNotes(cells, d, mode);
  else applyDigit(cells[0], d, mode);
}

function onDigit(d, mode = S.mode) {
  if (!canPlay()) return;
  if (multiActive()) { applyNotes(targetCells(), d, mode); return; }
  if (S.settings.digitFirst && mode === S.mode) {
    S.locked = S.locked === d ? 0 : d;
    feedback.tap();
    renderGame();
    return;
  }
  if (S.selected < 0) { toast(t('toast.pickCell')); return; }
  applyDigit(S.selected, d, mode);
}

function applyDigit(i, d, mode = S.mode) {
  const g = S.game;
  clearHint();
  learnAfterMove();
  if (mode === 'pen') {
    const r = g.place(i, d, { autoRemoveNotes: S.settings.autoRemoveNotes });
    handlePlace(r);
  } else {
    if (g.values[i]) { renderGame(); return; }
    if (g.toggleNote(i, d, mode)) {
      feedback.note();
      persist();
      renderGame();
      animateCells(gameCells, [i], 'note');
    }
  }
}

function handlePlace(r) {
  const g = S.game;
  if (r.type === 'ignored') { renderGame(); return; }
  persist();
  renderGame();
  if (r.type === 'cleared') return;
  if (r.type === 'mistake') {
    feedback.error();
    animateCells(gameCells, [r.cell], 'shake');
    // Montre brièvement le conflit avec les chiffres identiques visibles.
    const clash = PEERS[r.cell].filter((p) => g.values[p] === r.digit && !g.isWrong(p));
    if (clash.length) animateCells(gameCells, clash, 'clash');
    $('#mistakes-wrap').classList.remove('bump'); void $('#mistakes-wrap').offsetWidth; $('#mistakes-wrap').classList.add('bump');
    if (r.lost) setTimeout(onLose, 650);
    return;
  }
  feedback.place(r.digit);
  animateCells(gameCells, [r.cell], 'pop');
  if (r.won) { onWin(); return; }
  if (r.completed?.length) {
    setTimeout(() => feedback.complete(), 80);
    const cells = [...new Set(r.completed.flatMap((u) => UNITS[u]))];
    animateCells(gameCells, cells, 'wave', { origin: r.cell, stagger: 35 });
  }
  if (g.remaining(r.digit) === 0) {
    const b = $(`#numpad .num[data-d="${r.digit}"]`);
    b?.classList.add('anim-finish');
    setTimeout(() => b?.classList.remove('anim-finish'), 700);
    if (S.locked === r.digit) { S.locked = 0; renderGame(); }
  }
}

function eraseSelected() {
  if (!canPlay() || S.selected < 0) return;
  clearHint();
  if (multiActive()) {
    const cells = S.game.eraseMany(targetCells());
    if (cells.length) { feedback.tap(); persist(); animateCells(gameCells, cells, 'erase'); }
    renderGame();
    return;
  }
  const r = S.game.erase(S.selected);
  if (r.type === 'cleared') { feedback.tap(); persist(); animateCells(gameCells, [S.selected], 'erase'); }
  else if (S.game.isGiven(S.selected)) toast(t('toast.given'));
  renderGame();
}

function undo() { if (canPlay() && S.game.undo()) { clearHint(); feedback.tap(); persist(); renderGame(); } }
function redo() { if (canPlay() && S.game.redo()) { clearHint(); feedback.tap(); persist(); renderGame(); } }

function fastNotes() {
  if (!canPlay()) return;
  clearHint();
  const n = S.game.fastNotes();
  if (n) {
    feedback.complete();
    persist();
    renderGame();
    const empty = [...Array(81).keys()].filter((i) => !S.game.values[i]);
    animateCells(gameCells, empty, 'note', { origin: S.selected >= 0 ? S.selected : 40, stagger: 18 });
    toast(t('toast.fastNotes', { count: n }));
  } else toast(t('toast.notesUpToDate'));
}

function setMode(m) {
  S.mode = m;
  feedback.tap();
  renderGame();
}
function cycleMode() { setMode({ pen: 'corner', corner: 'center', center: 'pen' }[S.mode]); }

// ---------------------------------------------------------------- Pause et chrono
function pause() {
  if (!S.game || S.game.status !== 'playing' || S.paused) return;
  S.paused = true;
  clearHint();
  persist();
  renderGame();
}
function resume() {
  if (!S.paused) return;
  S.paused = false;
  S.lastTick = performance.now();
  renderGame();
  $('#board').focus({ preventScroll: true });
}
function togglePause() { S.paused ? resume() : pause(); }

function tick() {
  const now = performance.now();
  const dt = now - (S.lastTick || now);
  S.lastTick = now;
  if (S.screen === 'game' && S.game && S.game.status === 'playing' && !S.paused && !document.hidden && $('#loading').hidden) {
    const before = Math.floor(S.game.elapsed / 1000);
    S.game.elapsed += Math.min(dt, 1000);
    if (Math.floor(S.game.elapsed / 1000) !== before) {
      if (S.settings.showTimer) $('#timer').textContent = fmtTime(S.game.elapsed);
      if (before % 5 === 0) persist();
    }
  }
}
setInterval(tick, 250);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (S.screen === 'game') pause(); persist(); }
  S.lastTick = performance.now();
});
window.addEventListener('pagehide', persist);

// ---------------------------------------------------------------- Fin de partie
function onWin() {
  const g = S.game;
  S.selected = -1;
  const { record, stats } = g.mode === 'exercise' ? { record: false, stats: store.loadStats() } : store.recordEnd(g, true);
  stats.levels[g.level] ||= { best: null, streak: 0, won: 0 };
  store.remove('game');
  const st = stats.levels[g.level];
  renderGame();
  feedback.win();
  const order = [...Array(81).keys()];
  animateCells(gameCells, order, 'victory', { origin: 40, stagger: 40 });
  setTimeout(() => confetti($('#confetti'), { reduced: reducedMotion() }), 350);
  setTimeout(() => {
    openSheet(`
      <div class="result result-win">
        <div class="result-badge">${icon('trophy')}</div>
        <h2 id="sheet-title">${t('win.title')}</h2>
        <p class="result-sub">${esc(g.mode === 'daily' ? t('win.daily') : g.mode === 'custom' ? t('win.custom') : g.mode === 'exercise' ? t('win.exercise') : t('win.level', { level: t(`level.${g.level}`) }))}${record ? ` · <strong class="record">${t('win.record')}</strong>` : ''}</p>
        <div class="tiles">
          <div class="tile"><span class="tile-v">${fmtTime(g.elapsed)}</span><span class="tile-l">${t('stats.time')}</span></div>
          <div class="tile"><span class="tile-v">${g.mistakes}</span><span class="tile-l">${t('stats.mistakes', { count: g.mistakes })}</span></div>
          <div class="tile"><span class="tile-v">${g.hintsUsed}</span><span class="tile-l">${t('stats.hints', { count: g.hintsUsed })}</span></div>
          <div class="tile"><span class="tile-v">${st.best != null ? fmtTime(st.best) : '–'}</span><span class="tile-l">${t('stats.record')}</span></div>
          <div class="tile"><span class="tile-v">${st.streak}</span><span class="tile-l">${t('stats.streak')}</span></div>
          <div class="tile"><span class="tile-v">${st.won}</span><span class="tile-l">${t('stats.wins')}</span></div>
        </div>
        <div class="sheet-actions">
          <button class="btn btn-primary btn-wide" data-sheet="again">${icon('sparkle')} ${t('win.again', { level: t(`level.${g.level}`) })}</button>
          <button class="btn btn-ghost btn-wide" data-sheet="home">${icon('home')} ${t('common.home')}</button>
        </div>
      </div>`, {
      onAction: (a) => {
        if (a === 'again') newGame(g.level);
        if (a === 'home') show('home');
      },
    });
  }, reducedMotion() ? 200 : 1700);
}

function onLose() {
  const g = S.game;
  feedback.lose();
  persist();
  openSheet(`
    <div class="result result-lose">
      <div class="result-badge lose">${icon('heart')}</div>
      <h2 id="sheet-title">${t('lose.title')}</h2>
      <p class="result-sub">${t('lose.text', { pct: Math.round(g.progress() * 100), time: fmtTime(g.elapsed) })}</p>
      <div class="sheet-actions">
        <button class="btn btn-primary btn-wide" data-sheet="second">${icon('heart')} ${t('lose.second')}</button>
        <button class="btn btn-ghost btn-wide" data-sheet="restart">${icon('restart')} ${t('menu.restart')}</button>
        <button class="btn btn-ghost btn-wide" data-sheet="new">${icon('sparkle')} ${t('lose.new')}</button>
      </div>
    </div>`, {
    dismissable: false,
    onAction: (a) => {
      if (a === 'second') { g.secondChance(); persist(); closeSheet(); renderGame(); toast(t('toast.lastChance')); }
      if (a === 'restart') { store.recordEnd(g, false); g.restart(); persist(); closeSheet(); S.selected = -1; renderGame(); }
      if (a === 'new') { store.recordEnd(g, false); store.remove('game'); newGame(g.level); }
    },
  });
}

// ---------------------------------------------------------------- Indices
function clearHint() {
  learnAfterMove();
  if (!S.hint) return;
  S.hint = null;
  if ($('#sheet').dataset.kind === 'hint') closeSheet();
}

function showHint() {
  if (!canPlay()) return;
  const g = S.game;
  const h = g.hint();
  if (!h) return;
  S.hint = h;
  feedback.tap();
  let body = '', actions = '';
  if (h.kind === 'error') {
    S.selected = h.cell;
    body = `<span class="chip chip-error">${t('hint.warning')}</span><p>${esc(tm(h.msg))}</p>`;
    actions = g.isWrong(h.cell) ? `<button class="btn btn-primary" data-sheet="erase">${icon('eraser')} ${t('hint.eraseCell')}</button>` : `<button class="btn btn-primary" data-sheet="clear-notes">${icon('eraser')} ${t('hint.clearNotes')}</button>`;
  } else if (h.kind === 'reveal') {
    body = `<span class="chip">${t('hint.keyCell')}</span><p>${esc(tm(h.msg))}</p>`;
    actions = `<button class="btn btn-primary" data-sheet="reveal">${icon('eye')} ${t('hint.reveal', { cell: { $c: h.reveal.cell } })}</button>`;
  } else {
    const s = h.step;
    body = `<div class="hint-head"><span class="chip">${esc(t(`tech.${s.technique}.name`))}</span><span class="chip chip-soft">${t(`learn.levels.${s.level}`)}</span></div><p>${esc(tm(s.text))}</p>`;
    if (!s.place) body += `<p class="hint-next">${t('hint.next', { d: h.reveal.digit, cell: { $c: h.reveal.cell } })}</p>`;
    actions = (h.notesAffected ? `<button class="btn btn-ghost" data-sheet="apply">${icon('notes')} ${t('hint.applyNotes')}</button>` : '') +
      `<button class="btn btn-primary" data-sheet="reveal">${icon('check')} ${t('hint.place', { d: h.reveal.digit, cell: { $c: h.reveal.cell } })}</button>`;
    h.showReveal = true;
  }
  renderGame();
  openSheet(`<div class="hint">${body}<div class="sheet-actions row">${actions}<button class="btn btn-ghost" data-sheet="close">${t('common.close')}</button></div></div>`, {
    kind: 'hint', scrim: false,
    onAction: (a) => {
      const hh = S.hint;
      if (!hh) return;
      if (a === 'close') { S.hint = null; closeSheet(); renderGame(); return; }
      if (a === 'erase') { S.hint = null; closeSheet(); eraseSelected(); return; }
      if (a === 'clear-notes') { g.record(); g.corner[hh.cell] = 0; g.center[hh.cell] = 0; S.hint = null; closeSheet(); persist(); renderGame(); return; }
      if (a === 'apply') { g.applyEliminations(hh.step); S.hint = null; closeSheet(); persist(); renderGame(); toast(t('toast.notesUpdated')); return; }
      if (a === 'reveal') {
        S.hint = null; closeSheet();
        S.selected = hh.reveal.cell;
        handlePlace(g.reveal(hh.reveal, { autoRemoveNotes: S.settings.autoRemoveNotes }));
      }
    },
    onClose: () => { S.hint = null; renderGame(); },
  });
}

// ---------------------------------------------------------------- Apprentissage
// Détection de toutes les techniques applicables, leçons pas à pas sur la grille,
// « Trouve-le toi-même », fiches de cours, maîtrise et exercices ciblés.
const L = S.learn;

function loadMastery() { return store.load('learn', {}); }
function bumpMastery(tech, field) {
  const m = loadMastery();
  m[tech] ||= { seen: 0, applied: 0, found: 0 };
  m[tech][field]++;
  store.save('learn', m);
}
function stars(tech, m = loadMastery()) {
  const f = m[tech]?.found || 0;
  const n = f >= 6 ? 3 : f >= 3 ? 2 : f >= 1 ? 1 : 0;
  return `<span class="stars" aria-label="${t('learn.mastery', { n })}">${[0, 1, 2].map((k) => `<i class="${k < n ? 'on' : ''}"></i>`).join('')}</span>`;
}

/** Met à jour l'analyse si la grille a changé (mise en cache). */
function learnData() {
  const g = S.game;
  const key = g.values.join('') + '|' + g.corner.join(',') + '|' + g.center.join(',');
  if (key !== L.key) {
    // Uniquement ce que le joueur voit : chiffres posés et notes affichées.
    const { vals, cands, shown, info } = g.learningCandidates();
    L.vals = vals; L.cands = cands; L.shown = shown; L.info = info;
    L.res = g.visibleSteps(findAll(vals, cands, { maxPer: 12 }), shown);
    L.key = key;
  }
  return L.res;
}
function currentLearnStep() {
  if (!L.on || !S.game || !L.tech) return null;
  const list = learnData()[L.tech];
  return list?.[Math.min(L.idx, list.length - 1)] || null;
}

function learnModel() {
  if (!L.on || S.paused) return null;
  learnData();
  const ghost = L.shown;
  if (L.view === 'find') {
    const occ = (L.res[L.tech] || [])[0];
    const m = { ghost, picked: L.picked };
    if (occ && L.hintLevel >= 1) m.unitCells = occ.units.length ? [...new Set(occ.units.flatMap((u) => UNITS[u]))] : occ.cells;
    if (occ && L.hintLevel >= 2) m.focus = [occ.cells[0]];
    return m;
  }
  if (L.view !== 'lesson') return null;
  const s = currentLearnStep();
  if (!s) return null;
  const pcMap = new Map();
  for (const { cell, digit, color } of s.pcands) {
    if (!pcMap.has(cell)) pcMap.set(cell, new Map());
    pcMap.get(cell).set(digit, color || 'a');
  }
  const m = {
    ghost, pcMap, focus: s.cells,
    unitCells: s.units.length ? [...new Set(s.units.flatMap((u) => UNITS[u]))] : null,
  };
  if (L.step >= 3) {
    const elimMap = new Map();
    for (const { cell, digit } of s.eliminations) {
      if (!elimMap.has(cell)) elimMap.set(cell, new Set());
      elimMap.get(cell).add(digit);
    }
    m.elimMap = elimMap;
    m.elim = new Set(elimMap.keys());
    if (s.place) m.placeGhost = s.place;
  }
  return m;
}

/** Liens des chaînes et ailes, dessinés en SVG au-dessus de la grille. */
function candPoint(cell, d) {
  const r = rowOf(cell), c = colOf(cell);
  const k = d - 1;
  return [c * 100 + 6 + ((k % 3) + 0.5) * (88 / 3), r * 100 + 6 + (((k / 3) | 0) + 0.5) * (88 / 3)];
}
function drawLinks() {
  const svg = $('#links');
  const s = L.on && L.view === 'lesson' && L.step >= 2 && !S.paused ? currentLearnStep() : null;
  if (!s || !s.links.length) { svg.innerHTML = ''; svg.dataset.k = ''; return; }
  const k = `${s.technique}|${L.idx}|${L.step}|${L.key}`;
  if (svg.dataset.k === k) return;
  svg.dataset.k = k;
  svg.innerHTML = `<defs><marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="arrow-head"/></marker></defs>` +
    s.links.map((l, n, all) => {
      const pace = Math.min(1, 12 / all.length); // longs réseaux (Coloriage 3D) : animation plafonnée
      const [x1, y1] = candPoint(l.a, l.da ?? l.digit), [x2, y2] = candPoint(l.b, l.db ?? l.digit);
      if (l.a === l.b) {
        // Lien entre deux candidats d'une même case (chaînes multi-chiffres) : trait court, sans flèche.
        const len = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / len, uy = (y2 - y1) / len, sh = 8;
        return `<path class="link ${l.strong ? 'strong' : 'weak'}" style="--n:${(n * pace).toFixed(2)}" d="M${(x1 + ux * sh).toFixed(1)} ${(y1 + uy * sh).toFixed(1)} L${(x2 - ux * sh).toFixed(1)} ${(y2 - uy * sh).toFixed(1)}" pathLength="100"/>`;
      }
      // Légère courbe : plus lisible quand plusieurs liens se croisent.
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
      const bend = Math.min(60, len * 0.18);
      const cx = mx - (dy / len) * bend, cy = my + (dx / len) * bend;
      // Raccourcit pour ne pas couvrir les chiffres.
      const sh = 13;
      const a = Math.atan2(cy - y1, cx - x1), b = Math.atan2(cy - y2, cx - x2);
      const p1 = [x1 + Math.cos(a) * sh, y1 + Math.sin(a) * sh], p2 = [x2 + Math.cos(b) * sh, y2 + Math.sin(b) * sh];
      return `<path class="link ${l.strong ? 'strong' : 'weak'}" style="--n:${(n * pace).toFixed(2)}" d="M${p1[0].toFixed(1)} ${p1[1].toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}" marker-end="url(#arr)" pathLength="100"/>`;
    }).join('');
}

function renderLearnStrip() {
  const strip = $('#learn-strip');
  strip.hidden = !L.on;
  $('#learn-btn').setAttribute('aria-pressed', L.on);
  $('#learn-btn').classList.toggle('on', L.on);
  app.dataset.learn = L.on ? 'on' : '';
  if (!L.on || !S.game) return;
  const res = learnData();
  const keys = Object.keys(res);
  $('#learn-count').textContent = t('learn.techCount', { count: keys.length });
  strip.classList.toggle('empty', !keys.length);
  strip.setAttribute('aria-label', keys.length ? t('learn.count', { count: keys.length }) : t('learn.none'));
  if (sheetOpen() && $('#sheet').dataset.kind === 'learn' && L.view === 'list' && L.listKey !== L.key) renderLearnSheet();
}

function toggleLearn() {
  if (!S.game) return;
  L.on = !L.on;
  S.settings.learn = L.on;
  store.saveSettings(S.settings);
  clearHint();
  feedback.tap();
  if (L.on) { L.view = 'list'; L.tech = null; }
  else { if ($('#sheet').dataset.kind === 'learn') closeSheet(); L.view = 'list'; L.tech = null; }
  renderGame();
}
function learnAfterMove() {
  if (!L.on) return;
  if (L.view === 'lesson' || L.view === 'find') { L.view = 'list'; L.tech = null; if ($('#sheet').dataset.kind === 'learn') backToList(); }
}

/** Grand écran : le panneau est à côté de la grille ; sinon il la recouvrirait. */
const wideLayout = () => matchMedia('(min-width: 900px) and (min-aspect-ratio: 5/4)').matches;
/** Retour à la liste : sur téléphone, on referme plutôt le panneau pour libérer la grille. */
function backToList() {
  if (!wideLayout() && sheetOpen() && $('#sheet').dataset.kind === 'learn') { closeSheet(); L.view = 'list'; L.tech = null; renderGame(); return; }
  renderLearnSheet();
}
function openLearn(view = L.view, tech = L.tech) {
  if (!S.game) return;
  if (!L.on) { L.on = true; S.settings.learn = true; store.saveSettings(S.settings); }
  L.view = view;
  L.tech = tech;
  if (view === 'lesson') { L.step = 1; L.idx = Math.min(L.idx, (learnData()[tech]?.length || 1) - 1); bumpMastery(tech, 'seen'); }
  if (view === 'find') { L.picked = new Set(); L.hintLevel = 0; }
  if (!sheetOpen() || $('#sheet').dataset.kind !== 'learn') {
    openSheet('<div id="learn-root"></div>', {
      kind: 'learn', scrim: false,
      onAction: onLearnAction,
      onClose: () => { L.view = 'list'; L.tech = null; renderGame(); },
    });
  }
  renderLearnSheet();
  renderGame();
}

/** Avertissements sur les notes du joueur (l'analyse ne repose que sur elles). */
function learnNotices() {
  const i = L.info;
  if (!i) return '';
  const items = [];
  if (!i.noted && i.empty) items.push(t('learn.noNotes'));
  else if (i.missingNotes) items.push(t('learn.partialNotes', { count: i.missingNotes }));
  if (i.conflicts.length) items.push(t('learn.conflictNotes', { count: i.conflicts.length, d: i.conflicts[0].digit, cell: { $c: i.conflicts[0].cell } }));
  for (const x of (i.contradictions || []).slice(0, 2)) {
    items.push(x.type === 'twin'
      ? t('learn.twinNotes', { cells: { $cs: x.cells }, d: x.digit, unit: { $u: x.unit } })
      : t('learn.nowhereNotes', { d: x.digit, unit: { $u: x.unit } }));
  }
  if (i.excludesSolution) items.push(t('learn.wrongNotes'));
  if (i.wrongValues) items.push(t('learn.wrongValues'));
  if (!items.length) return '';
  const fill = i.missingNotes ? `<button class="btn btn-ghost btn-small" data-sheet="fill-notes">${icon('bolt')} ${t('learn.fillNotes')}</button>` : '';
  return `<div class="learn-notice" role="status">${items.map((x) => `<p>${esc(x)}</p>`).join('')}${fill}</div>`;
}
/** Nom secondaire d'une technique (ex. nom anglais en français), vide s'il n'y en a pas. */
const techAlt = (k) => t(`tech.${k}.alt`);
function techRow(k, res, m) {
  const n = res[k]?.length || 0;
  const alt = techAlt(k);
  return `<div class="tech-row ${n ? 'avail' : ''}">
    <button class="tech-main" data-sheet="${n ? (L.mode === 'find' ? 'find' : 'lesson') : 'fiche'}" data-t="${k}">
      <span class="tech-name">${esc(t(`tech.${k}.name`))}${alt ? `<small>${esc(alt)}</small>` : ''}</span>
      ${stars(k, m)}
      <span class="tech-badge">${n ? n : '–'}</span>
    </button>
    <button class="icon-btn tech-info" data-sheet="fiche" data-t="${k}" aria-label="${esc(t('learn.ficheOf', { name: t(`tech.${k}.name`) }))}">${icon('info')}</button>
  </div>`;
}
/** Sous-titre « nom secondaire · niveau ». */
const techSub = (k) => [techAlt(k), t(`learn.levels.${TECHNIQUES[k].level}`)].filter(Boolean).join(' · ');

function renderLearnSheet() {
  const root = $('#learn-root');
  if (!root || !S.game) return;
  const res = learnData();
  const m = loadMastery();
  let html = '';
  if (L.view === 'list') {
    L.listKey = L.key;
    const avail = TECHNIQUE_KEYS.filter((t) => res[t]);
    html = `
      <div class="sheet-head"><h2 id="sheet-title">${icon('cap')} ${t('learn.title')}</h2><div class="topbar-actions"><button class="icon-btn" data-sheet="undo" aria-label="${t('learn.undo')}" ${S.game.canUndo() ? '' : 'disabled'}>${icon('undo')}</button><button class="icon-btn" data-sheet="close" aria-label="${t('common.close')}">${icon('close')}</button></div></div>
      <div class="segmented" role="radiogroup" aria-label="${t('learn.modeLabel')}">
        <button role="radio" aria-checked="${L.mode === 'show'}" data-sheet="mode" data-v="show">${icon('eye')} ${t('learn.show')}</button>
        <button role="radio" aria-checked="${L.mode === 'find'}" data-sheet="mode" data-v="find">${icon('target')} ${t('learn.find')}</button>
      </div>
      ${learnNotices()}
      <p class="muted learn-intro">${avail.length ? (L.mode === 'show' ? t('learn.introShow') : t('learn.introFind')) : t('learn.introNone')}</p>
      ${[1, 2, 3, 4].map((lv) => `
        <h3 class="tech-level">${t(`learn.levels.${lv}`)}</h3>
        <div class="tech-list">${TECHNIQUE_KEYS.filter((t) => TECHNIQUES[t].level === lv).sort((a, b) => !!res[b] - !!res[a]).map((t) => techRow(t, res, m)).join('')}</div>`).join('')}`;
  } else if (L.view === 'lesson') {
    const list = res[L.tech] || [];
    const s = currentLearnStep();
    if (!s) { L.view = 'list'; renderLearnSheet(); return; }
    const steps = [t('learn.stepPattern'), t('learn.stepWhy'), t('learn.stepResult')];
    const body = tm(L.step === 1 ? s.pattern : L.step === 2 ? s.text : consequence(s));
    html = `
      <div class="sheet-head lesson-head">
        <button class="icon-btn" data-sheet="back" aria-label="${t('learn.back')}">${icon('back')}</button>
        <div class="lesson-title"><strong>${esc(t(`tech.${s.technique}.name`))}</strong><small>${esc(techSub(s.technique))}</small></div>
        <button class="icon-btn" data-sheet="fiche" data-t="${L.tech}" aria-label="${t('learn.fiche')}">${icon('book')}</button>
        <button class="icon-btn" data-sheet="close" aria-label="${t('common.close')}">${icon('close')}</button>
      </div>
      <ol class="stepper">${steps.map((t, k) => `<li class="${k + 1 === L.step ? 'on' : k + 1 < L.step ? 'done' : ''}"><button data-sheet="step" data-v="${k + 1}">${k + 1}. ${t}</button></li>`).join('')}</ol>
      <p class="lesson-text ${L.step === 3 ? 'conseq' : ''}">${esc(body)}</p>
      ${L.step === 1 ? `<p class="legend"><i class="lg-a"></i> ${t('learn.legendPattern')} <i class="lg-b"></i> ${t('learn.legendTarget')}</p>` : ''}
      ${L.step === 2 && s.links.length ? `<p class="legend"><i class="lg-strong"></i> ${t('learn.legendStrong')} <i class="lg-weak"></i> ${t('learn.legendWeak')}</p>` : ''}
      ${L.step === 3 ? `<p class="legend">${s.place ? `<i class="lg-place"></i> ${t('learn.legendPlace')}` : `<i class="lg-elim"></i> ${t('learn.legendElim')}`}</p>` : ''}
      <div class="sheet-actions row lesson-actions">
        ${list.length > 1 ? `<button class="btn btn-ghost btn-occ" data-sheet="occ" aria-label="${t('learn.occurrenceAria', { i: L.idx + 1, n: list.length })}">${icon('restart')} ${L.idx + 1}/${list.length}</button>` : ''}
        <button class="btn btn-ghost" data-sheet="step" data-v="${L.step - 1}" ${L.step > 1 ? '' : 'disabled'}>${icon('back')} ${t('common.previous')}</button>
        ${L.step < 3 ? `<button class="btn btn-primary" data-sheet="step" data-v="${L.step + 1}">${t('common.next')} ${icon('next')}</button>`
          : `<button class="btn btn-primary" data-sheet="apply">${icon('check')} ${t('learn.apply')}</button>`}
      </div>`;
  } else if (L.view === 'find') {
    const tk = L.tech;
    html = `
      <div class="sheet-head">
        <button class="icon-btn" data-sheet="back" aria-label="${t('learn.back')}">${icon('back')}</button>
        <div class="lesson-title"><strong>${esc(t('learn.findTitle', { name: t(`tech.${tk}.name`) }))}</strong><small>${esc(techSub(tk))}</small></div>
        <button class="icon-btn" data-sheet="fiche" data-t="${tk}" aria-label="${t('learn.fiche')}">${icon('book')}</button>
        <button class="icon-btn" data-sheet="close" aria-label="${t('common.close')}">${icon('close')}</button>
      </div>
      <p class="lesson-text">${esc(t(`lessons.${tk}.idea`))}</p>
      <p class="muted find-help">${t('learn.findHelp', { count: L.picked.size })}</p>
      <p class="find-msg" id="find-msg" aria-live="polite">${esc(L.findMsg ? tm(L.findMsg) : '')}</p>
      <div class="sheet-actions row">
        <button class="btn btn-ghost" data-sheet="find-hint">${icon('bulb')} ${t(['learn.hint1', 'learn.hint2', 'learn.hint3'][Math.min(L.hintLevel, 2)])}</button>
        <button class="btn btn-ghost" data-sheet="find-clear">${icon('eraser')} ${t('common.erase')}</button>
        <button class="btn btn-primary" data-sheet="find-check" ${L.picked.size ? '' : 'disabled'}>${icon('check')} ${t('learn.check')}</button>
      </div>`;
  } else if (L.view === 'fiche') {
    const tk = L.tech, mm = m[tk] || {};
    const n = res[tk]?.length || 0;
    html = `
      <div class="sheet-head">
        <button class="icon-btn" data-sheet="back" aria-label="${t('learn.back')}">${icon('back')}</button>
        <div class="lesson-title"><strong>${esc(t(`tech.${tk}.name`))}</strong><small>${esc(techSub(tk))}</small></div>
        ${stars(tk, m)}
      </div>
      <dl class="fiche">
        ${['idea', 'spot', 'why', 'tip'].map((f) => `<dt>${t(`learn.fiche_${f}`)}</dt><dd>${esc(t(`lessons.${tk}.${f}`))}</dd>`).join('')}
      </dl>
      <p class="muted">${t('learn.masteryStats', { seen: mm.seen || 0, applied: mm.applied || 0, found: mm.found || 0 })}</p>
      <div class="sheet-actions row">
        ${n ? `<button class="btn btn-ghost" data-sheet="lesson" data-t="${tk}">${icon('eye')} ${t('learn.seeInGrid', { n })}</button>` : ''}
        <button class="btn btn-primary" data-sheet="exercise" data-t="${tk}">${icon('target')} ${t('learn.exercise')}</button>
      </div>`;
  }
  root.innerHTML = html;
  hydrateIcons(root);
  app.dataset.lview = L.view;
}

function onLearnAction(a, b) {
  const g = S.game;
  switch (a) {
    case 'close': closeSheet(true); return;
    case 'back': L.view = 'list'; L.tech = null; L.findMsg = ''; break;
    case 'mode': L.mode = b.dataset.v; break;
    case 'undo': undo(); break;
    case 'lesson': L.idx = 0; openLearn('lesson', b.dataset.t); return;
    case 'find': L.findMsg = ''; openLearn('find', b.dataset.t); return;
    case 'fiche': L.view = 'fiche'; L.tech = b.dataset.t; break;
    case 'step': L.step = +b.dataset.v; feedback.tap(); break;
    case 'occ': { const n = learnData()[L.tech]?.length || 1; L.idx = (L.idx + 1) % n; L.step = 1; feedback.tap(); break; }
    case 'apply': {
      const s = currentLearnStep();
      if (!s) break;
      const r = g.applyLearningStep(s, L.shown, { autoRemoveNotes: S.settings.autoRemoveNotes });
      bumpMastery(s.technique, 'applied');
      L.view = 'list'; L.tech = null; L.idx = 0;
      persist();
      if (!wideLayout()) closeSheet();
      if (r.type === 'eliminated') { feedback.complete(); toast(t('toast.eliminated', { count: r.count })); renderGame(); }
      else handlePlace(r);
      if (!sheetOpen()) return;
      break;
    }
    case 'find-clear': L.picked = new Set(); L.findMsg = ''; break;
    case 'fill-notes': fastNotes(); break;
    case 'find-hint':
      if (L.hintLevel >= 2) { L.idx = 0; openLearn('lesson', L.tech); return; }
      L.hintLevel++;
      L.findMsg = { k: L.hintLevel === 1 ? 'learn.findHint1' : 'learn.findHint2' };
      break;
    case 'find-check': checkFind(); break;
    case 'exercise': startExercise(b.dataset.t); return;
  }
  renderLearnSheet();
  renderGame();
}

function togglePick(i) {
  if (S.game.values[i]) { toast(t('toast.pickEmpty')); return; }
  L.picked.has(i) ? L.picked.delete(i) : L.picked.add(i);
  feedback.tap();
  L.findMsg = '';
  renderLearnSheet();
  renderGame();
}
function checkFind() {
  const occs = learnData()[L.tech] || [];
  const picked = [...L.picked];
  const loose = ['simpleColoring', 'xChain', 'xyChain', 'medusa3d', 'aic', 'alsXz'].includes(L.tech);
  const match = occs.findIndex((o) => {
    const set = new Set(o.cells);
    if (!loose) return o.cells.length === picked.length && picked.every((c) => set.has(c));
    return picked.length >= Math.min(4, o.cells.length) && picked.every((c) => set.has(c));
  });
  if (match >= 0) {
    bumpMastery(L.tech, 'found');
    feedback.complete();
    animateCells(gameCells, picked, 'wave', { stagger: 60 });
    toast(t('toast.found'));
    L.idx = match;
    L.findMsg = '';
    openLearn('lesson', L.tech);
    L.step = 3;
    renderLearnSheet();
    renderGame();
    return;
  }
  feedback.error();
  const good = picked.filter((c) => occs.some((o) => o.cells.includes(c))).length;
  const size = occs[0]?.cells.length || 0;
  L.findMsg = good
    ? { k: loose ? 'learn.findPartialLoose' : 'learn.findPartial', p: { count: good, total: picked.length, size } }
    : { k: 'learn.findWrong' };
}

async function startExercise(tech) {
  const loading = $('#loading');
  loading.querySelector('p').textContent = t('learn.preparing', { name: t(`tech.${tech}.name`) });
  loading.hidden = false;
  closeSheet();
  const ex = await generateAsync(null, null, tech);
  loading.hidden = true;
  loading.querySelector('p').textContent = t('loading.generating');
  if (!ex || ex.failed) { toast(t('toast.exerciseFailed')); return; }
  const g = new Game({ puzzle: ex.puzzle, solution: ex.solution, level: ex.level, mode: 'exercise', label: tech, maxMistakes: S.settings.mistakeLimit ? DEFAULT_MAX_MISTAKES : 0 });
  g.values = ex.values.slice();
  g.corner = ex.cands.map((c, i) => (ex.values[i] ? 0 : c));
  L.on = true;
  startGame(g);
  L.mode = 'find';
  L.findMsg = '';
  openLearn('find', tech);
  toast(t('toast.exerciseStart', { name: t(`tech.${tech}.name`) }), 3000);
}

// ---------------------------------------------------------------- Fenêtres (bottom sheet)
function openSheet(html, { onAction = null, onClose = null, kind = '', scrim = true, dismissable = true } = {}) {
  const sheet = $('#sheet'), sc = $('#scrim');
  $('#sheet-content').innerHTML = html;
  hydrateIcons(sheet);
  sheet.dataset.kind = kind;
  app.dataset.lsheet = kind === 'learn' ? '1' : '';
  sheet.hidden = false;
  sc.hidden = !scrim;
  sc.dataset.dismiss = dismissable ? '1' : '';
  requestAnimationFrame(() => { sheet.classList.add('open'); sc.classList.add('open'); });
  S.sheetAction = onAction;
  S.sheetClose = onClose;
  S.sheetDismissable = dismissable;
  const first = sheet.querySelector('button, input, textarea, select');
  setTimeout(() => first?.focus({ preventScroll: true }), 60);
}
const sheetOpen = () => $('#sheet').classList.contains('open');
function closeSheet(fromUser = false) {
  const sheet = $('#sheet'), sc = $('#scrim');
  if (!sheetOpen()) return;
  if (fromUser && !S.sheetDismissable) return;
  sheet.classList.remove('open'); sc.classList.remove('open');
  const cb = S.sheetClose;
  S.sheetClose = null; S.sheetAction = null;
  sheet.dataset.kind = '';
  app.dataset.lsheet = '';
  app.dataset.lview = '';
  setTimeout(() => { if (!sheet.classList.contains('open')) { sheet.hidden = true; sc.hidden = true; } }, 220);
  if (fromUser && cb) cb();
}
$('#scrim').addEventListener('click', () => closeSheet(true));
$('#sheet').addEventListener('click', (e) => {
  const b = e.target.closest('[data-sheet]');
  if (b && S.sheetAction) S.sheetAction(b.dataset.sheet, b);
});

// ---------------------------------------------------------------- Réglages
// Groupes de réglages : libellés dans settings.<clé> et settings.<clé>Desc (facultatif).
const SETTINGS_SCHEMA = [
  ['game', ['mistakeLimit', 'autoRemoveNotes', 'digitFirst', 'showTimer']],
  ['visual', ['highlightUnits', 'highlightSame', 'highlightNotes', 'hideCompleted']],
  ['feel', ['sound', 'haptics', 'reduceMotion']],
];
const APP_VERSION = '1.4.1';
function openSettings() {
  const st = S.settings;
  const desc = (k) => (has(`settings.desc.${k}`) ? t(`settings.desc.${k}`) : '');
  openSheet(`
    <div class="settings">
      <div class="sheet-head"><h2 id="sheet-title">${t('settings.title')}</h2><button class="icon-btn" data-sheet="close" aria-label="${t('common.close')}">${icon('close')}</button></div>
      <div class="group"><h3>${t('settings.language')}</h3>
        <div class="segmented" role="radiogroup" aria-label="${t('settings.language')}">${getLanguages().map((l) => `<button role="radio" aria-checked="${getLanguage() === l.code}" data-sheet="lang" data-v="${l.code}" lang="${l.code}">${esc(l.name)}</button>`).join('')}</div>
      </div>
      <div class="group"><h3>${t('settings.theme')}</h3>
        <div class="segmented" role="radiogroup" aria-label="${t('settings.theme')}">${['auto', 'light', 'dark', 'contrast'].map((k) => `<button role="radio" aria-checked="${st.theme === k}" data-sheet="theme" data-v="${k}">${t(`settings.themes.${k}`)}</button>`).join('')}</div>
      </div>
      ${SETTINGS_SCHEMA.map(([group, items]) => `
        <div class="group"><h3>${t(`settings.groups.${group}`)}</h3>
          ${items.map((k) => `
            <label class="switch-row">
              <span class="switch-text"><span>${t(`settings.items.${k}`)}</span>${desc(k) ? `<small>${desc(k)}</small>` : ''}</span>
              <input type="checkbox" class="switch" data-setting="${k}" ${st[k] ? 'checked' : ''}>
            </label>`).join('')}
        </div>`).join('')}
      <p class="about">${t('settings.about', { version: APP_VERSION })}</p>
      <div class="sheet-actions"><button class="btn btn-ghost btn-wide danger" data-sheet="reset">${icon('trash')} <span>${t('settings.reset')}</span></button></div>
    </div>`, {
    onAction: (a, b) => {
      if (a === 'close') closeSheet(true);
      if (a === 'lang') { changeLanguage(b.dataset.v).then(() => { closeSheet(); openSettings(); }); }
      if (a === 'theme') {
        st.theme = b.dataset.v;
        $$('[data-sheet="theme"]').forEach((x) => x.setAttribute('aria-checked', x === b));
        store.saveSettings(st); applyTheme();
      }
      if (a === 'reset') {
        if (b.dataset.confirm) { store.remove('stats'); toast(t('toast.statsReset')); closeSheet(true); renderHome(); }
        else { b.dataset.confirm = '1'; b.lastChild.textContent = t('common.tapAgain'); }
      }
    },
    onClose: () => { if (S.screen === 'game') renderGame(); if (S.screen === 'home') renderHome(); },
  });
  $('#sheet-content').addEventListener('change', onSettingChange);
}
function onSettingChange(e) {
  const k = e.target.dataset.setting;
  if (!k) return;
  S.settings[k] = e.target.checked;
  store.saveSettings(S.settings);
  configureFeedback(S.settings);
  applyTheme();
  if (k === 'digitFirst') S.locked = 0;
  if (k === 'sound' && e.target.checked) feedback.place(5);
  if (S.screen === 'game') renderGame();
}

// ---------------------------------------------------------------- Statistiques
function openStats(level = S.level) {
  const stats = store.loadStats();
  const st = stats.levels[level] || {};
  const won = st.won || 0, played = st.played || 0;
  const avg = won ? st.totalTime / won : null;
  openSheet(`
    <div class="stats">
      <div class="sheet-head"><h2 id="sheet-title">${t('stats.title')}</h2><button class="icon-btn" data-sheet="close" aria-label="${t('common.close')}">${icon('close')}</button></div>
      <div class="segmented small" role="tablist">${LEVEL_KEYS.map((k) => `<button role="tab" aria-selected="${k === level}" aria-checked="${k === level}" data-sheet="lvl" data-v="${k}">${t(`level.${k}`)}</button>`).join('')}</div>
      <div class="tiles">
        <div class="tile"><span class="tile-v">${played}</span><span class="tile-l">${t('stats.played')}</span></div>
        <div class="tile"><span class="tile-v">${won}</span><span class="tile-l">${t('stats.wins')}</span></div>
        <div class="tile"><span class="tile-v">${t('stats.pct', { pct: played ? Math.round((won / played) * 100) : 0 })}</span><span class="tile-l">${t('stats.rate')}</span></div>
        <div class="tile"><span class="tile-v">${st.best != null ? fmtTime(st.best) : '–'}</span><span class="tile-l">${t('stats.bestTime')}</span></div>
        <div class="tile"><span class="tile-v">${avg != null ? fmtTime(avg) : '–'}</span><span class="tile-l">${t('stats.avgTime')}</span></div>
        <div class="tile"><span class="tile-v">${st.noMistake || 0}</span><span class="tile-l">${t('stats.noMistake')}</span></div>
        <div class="tile"><span class="tile-v">${st.streak || 0}</span><span class="tile-l">${t('stats.currentStreak')}</span></div>
        <div class="tile"><span class="tile-v">${st.bestStreak || 0}</span><span class="tile-l">${t('stats.bestStreak')}</span></div>
        <div class="tile"><span class="tile-v">${stats.dailyStreak || 0}</span><span class="tile-l">${t('stats.dailyStreak')}</span></div>
      </div>
    </div>`, {
    onAction: (a, b) => {
      if (a === 'close') closeSheet(true);
      if (a === 'lvl') openStats(b.dataset.v);
    },
  });
}

// ---------------------------------------------------------------- Menu de partie
function openGameMenu() {
  if (!S.game) return;
  const g = S.game;
  openSheet(`
    <div class="menu">
      <div class="sheet-head"><h2 id="sheet-title">${t('menu.title')}</h2><button class="icon-btn" data-sheet="close" aria-label="${t('common.close')}">${icon('close')}</button></div>
      <button class="menu-item" data-sheet="restart">${icon('restart')}<span>${t('menu.restart')}</span></button>
      <button class="menu-item" data-sheet="clear-notes">${icon('eraser')}<span>${t('menu.clearNotes')}</span></button>
      <button class="menu-item" data-sheet="share">${icon('share')}<span>${t('menu.share')}</span></button>
      <button class="menu-item" data-sheet="edit">${icon('edit')}<span>${t('menu.edit')}</span></button>
      <button class="menu-item" data-sheet="new">${icon('sparkle')}<span>${t('win.again', { level: t(`level.${g.level}`) })}</span></button>
    </div>`, {
    onAction: async (a, b) => {
      if (a === 'close') closeSheet(true);
      if (a === 'restart') {
        if (!b.dataset.confirm) { b.dataset.confirm = '1'; b.lastChild.textContent = t('common.tapAgain'); return; }
        g.restart(); persist(); closeSheet(); S.selected = -1; renderGame(); toast(t('toast.restarted'));
      }
      if (a === 'clear-notes') { g.clearAllNotes(); persist(); closeSheet(); renderGame(); }
      if (a === 'share') { closeSheet(); sharePuzzle(g.puzzle); }
      if (a === 'edit') { loadIntoEditor(g.puzzle); show('editor'); }
      if (a === 'new') { if (g.status === 'playing') store.recordEnd(g, false); newGame(g.level); }
    },
  });
}

function shareUrl(puzzle) {
  const u = new URL(location.href);
  u.search = `?g=${gridToString(puzzle).replace(/\./g, '0')}`;
  u.hash = '';
  return u.toString();
}
async function sharePuzzle(puzzle) {
  const url = shareUrl(puzzle);
  try {
    if (navigator.share) { await navigator.share({ title: t('app.title'), text: t('share.text'), url }); return; }
  } catch { /* annulé */ }
  try { await navigator.clipboard.writeText(url); toast(t('toast.linkCopied')); }
  catch { toast(url, 5000); }
}

// ---------------------------------------------------------------- Éditeur
let editorCells = [];
function loadIntoEditor(values) {
  S.editor.values = values.slice();
  S.editor.verdict = null;
  S.editor.solution = null;
  S.editor.showSolution = false;
  S.editor.selected = 0;
  store.save('editor', S.editor.values);
}
function editorConflicts() { return new Set(findConflicts(S.editor.values)); }

function renderEditor() {
  const E = S.editor;
  const sol = E.showSolution && E.solution;
  const values = sol ? E.solution : E.values;
  const conflicts = editorConflicts();
  renderBoard(editorCells, {
    values, isGiven: (i) => !!E.values[i], isWrong: () => false, corner: new Array(81).fill(0), center: new Array(81).fill(0),
    selected: E.selected, digit: values[E.selected] || 0, settings: S.settings, conflicts,
  });
  const clues = E.values.filter(Boolean).length;
  $('#editor-badge').textContent = t('editor.clues', { count: clues });
  const msg = $('#editor-msg'), st = $('#editor-status');
  st.className = 'editor-status';
  if (conflicts.size) { st.classList.add('bad'); msg.textContent = t('editor.conflict'); }
  else if (E.verdict) {
    st.classList.add(E.verdict.ok ? 'good' : 'bad');
    msg.innerHTML = (E.verdict.title ? `<strong>${esc(t(E.verdict.title))}</strong> ` : '') + esc(tm(E.verdict.text));
  } else msg.textContent = clues ? t('editor.helpFill') : t('editor.helpStart');
  $('[data-action="editor-solve"] span:last-child').textContent = E.showSolution ? t('editor.hideSolution') : t('editor.showSolution');
  for (const b of $$('#editor-numpad .num')) {
    const d = +b.dataset.d;
    b.querySelector('.num-count').textContent = 9 - E.values.filter((v) => v === d).length;
  }
}

function validateEditor() {
  const E = S.editor;
  E.showSolution = false;
  const clues = E.values.filter(Boolean).length;
  if (editorConflicts().size) { E.verdict = { ok: false, text: { k: 'editor.fixConflict' } }; renderEditor(); feedback.error(); return null; }
  if (clues < 17) {
    E.verdict = { ok: false, text: { k: 'editor.tooFew', p: { count: clues } } };
    renderEditor(); feedback.error(); return null;
  }
  const r = solve(E.values, { limit: 2 });
  if (r.count === 0) { E.verdict = { ok: false, title: 'editor.noSolution', text: { k: 'editor.noSolutionText' } }; E.solution = null; renderEditor(); feedback.error(); return null; }
  if (r.count > 1) { E.verdict = { ok: false, title: 'editor.multiple', text: { k: 'editor.multipleText' } }; E.solution = r.solution; renderEditor(); feedback.error(); return null; }
  const c = classify(E.values);
  const techs = Object.keys(c.rating.used).filter((k) => TECHNIQUES[k].level > 1).slice(0, 3).map((k) => ({ $t: `tech.${k}.name` }));
  E.solution = r.solution;
  E.verdict = { ok: true, level: c.key, title: 'editor.valid', text: { k: techs.length ? 'editor.validLevelTechs' : 'editor.validLevel', p: { level: { $t: `level.${c.key}` }, techs, extra: c.rating.solved ? '' : { $t: 'editor.veryAdvanced' } } } };
  renderEditor();
  feedback.complete();
  return E.verdict;
}

function editorDigit(d) {
  const E = S.editor;
  if (E.selected < 0) return;
  E.values[E.selected] = E.values[E.selected] === d ? 0 : d;
  E.verdict = null; E.showSolution = false;
  store.save('editor', E.values);
  feedback.place(d);
  animateCells(editorCells, [E.selected], 'pop');
  // Avance automatiquement à la case suivante pour une saisie rapide.
  if (E.values[E.selected] && E.selected < 80) E.selected++;
  renderEditor();
}
function editorErase() {
  const E = S.editor;
  E.values[E.selected] = 0;
  E.verdict = null; E.showSolution = false;
  store.save('editor', E.values);
  renderEditor();
}
function openPaste() {
  openSheet(`
    <div class="paste">
      <div class="sheet-head"><h2 id="sheet-title">${t('paste.title')}</h2><button class="icon-btn" data-sheet="close" aria-label="${t('common.close')}">${icon('close')}</button></div>
      <p class="muted">${t('paste.help')}</p>
      <textarea id="paste-input" rows="5" spellcheck="false" autocomplete="off" placeholder="530070000600195000098000060800060003…"></textarea>
      <div class="sheet-actions row">
        <button class="btn btn-ghost" data-sheet="clipboard">${icon('paste')} ${t('paste.fromClipboard')}</button>
        <button class="btn btn-primary" data-sheet="load">${icon('check')} ${t('paste.load')}</button>
      </div>
    </div>`, {
    onAction: async (a) => {
      if (a === 'close') closeSheet(true);
      if (a === 'clipboard') { try { $('#paste-input').value = await navigator.clipboard.readText(); } catch { toast(t('toast.clipboardDenied')); } }
      if (a === 'load') {
        const g = parseGrid($('#paste-input').value);
        if (!g) { toast(t('toast.need81')); return; }
        loadIntoEditor(g); closeSheet(); renderEditor(); validateEditor();
      }
    },
  });
}
function playEditor() {
  const v = S.editor.verdict?.ok ? S.editor.verdict : validateEditor();
  if (!v) { toast(t('toast.mustBeValid')); return; }
  startGame(new Game({ puzzle: S.editor.values, solution: S.editor.solution, level: v.level, mode: 'custom', label: 'custom', maxMistakes: S.settings.mistakeLimit ? DEFAULT_MAX_MISTAKES : 0 }));
}

// ---------------------------------------------------------------- Pavés numériques
function buildNumpad(el, onPress) {
  el.innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => `<button class="num" data-d="${d}"><span class="num-d">${d}</span><span class="num-count">9</span></button>`).join('');
  el.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.num');
    if (!b) return;
    e.preventDefault();
    b.classList.remove('anim-press'); void b.offsetWidth; b.classList.add('anim-press');
    onPress(+b.dataset.d);
  });
  // Accessibilité clavier (Entrée/Espace sur un bouton du pavé).
  el.addEventListener('click', (e) => { if (e.detail === 0) { const b = e.target.closest('.num'); if (b) onPress(+b.dataset.d); } });
}

// ---------------------------------------------------------------- Clavier
function digitFromEvent(e) {
  const m = /^(?:Digit|Numpad)([0-9])$/.exec(e.code || '');
  if (m) return +m[1];
  if (/^[0-9]$/.test(e.key)) return +e.key;
  return -1;
}
function moveSel(sel, key) {
  const r = rowOf(sel < 0 ? 40 : sel), c = colOf(sel < 0 ? 40 : sel);
  const d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[key];
  return ((r + d[0] + 9) % 9) * 9 + ((c + d[1] + 9) % 9);
}
document.addEventListener('keydown', (e) => {
  if (e.target.matches('textarea, input[type="text"]')) return;
  if (e.key === 'Escape') { if (sheetOpen()) closeSheet(true); else if (S.screen === 'game') { S.locked = 0; S.selected = -1; S.multi.clear(); renderGame(); } return; }
  if (sheetOpen() && !['hint', 'learn'].includes($('#sheet').dataset.kind)) return;
  const d = digitFromEvent(e);
  if (S.screen === 'game' && S.game) {
    if ((e.key === ' ' || e.key === 'p' || e.key === 'P') && !e.ctrlKey && !e.metaKey) { e.preventDefault(); togglePause(); return; }
    if (S.paused) return;
    if (e.key.startsWith('Arrow') && e.shiftKey && S.selected >= 0 && !(S.learn.on && S.learn.view === 'find')) {
      // Maj+flèches : étend la sélection en rectangle depuis le point d'ancrage.
      e.preventDefault();
      if (S.anchor < 0 || !(multiActive() || S.anchor === S.selected)) S.anchor = S.selected;
      S.selected = moveSel(S.selected, e.key);
      S.multi = new Set(rectCells(S.anchor, S.selected));
      renderGame();
      return;
    }
    if (e.key.startsWith('Arrow')) { e.preventDefault(); S.multi.clear(); S.selected = moveSel(S.selected, e.key); S.anchor = S.selected; if (S.settings.digitFirst && S.locked) applyDigit(S.selected, S.locked); else renderGame(); return; }
    if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || e.key === 'Y')) { e.preventDefault(); redo(); return; }
    if (d >= 1 && d <= 9) {
      e.preventDefault();
      const mode = e.shiftKey ? 'corner' : e.altKey || e.ctrlKey ? 'center' : S.mode;
      inputDigit(d, mode);
      return;
    }
    if (d === 0 || e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); eraseSelected(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'n') cycleMode();
    else if (k === 'f') fastNotes();
    else if (k === 'h') showHint();
    else if (k === 'l') toggleLearn();
    else if (k === 'u') undo();
  } else if (S.screen === 'editor') {
    const E = S.editor;
    if (e.key.startsWith('Arrow')) { e.preventDefault(); E.selected = moveSel(E.selected, e.key); renderEditor(); return; }
    if (d >= 1 && d <= 9) { e.preventDefault(); editorDigit(d); return; }
    if (d === 0 || e.key === 'Backspace' || e.key === 'Delete' || e.key === '.') { e.preventDefault(); editorErase(); if (e.key === 'Backspace' && E.selected > 0) { E.selected--; renderEditor(); } else if (e.key !== 'Backspace' && E.selected < 80) { E.selected++; renderEditor(); } }
  }
});

// ---------------------------------------------------------------- Actions globales
const ACTIONS = {
  'open-stats': () => openStats(),
  'open-settings': openSettings,
  'new-game': () => newGame(S.level),
  continue: continueGame,
  daily: startDaily,
  'open-editor': () => { show('editor'); },
  home: () => { persist(); show('home'); },
  'game-menu': openGameMenu,
  pause: togglePause,
  resume,
  undo, redo,
  erase: eraseSelected,
  'fast-notes': fastNotes,
  hint: showHint,
  learn: toggleLearn,
  'learn-open': () => openLearn('list'),
  'editor-paste': openPaste,
  'editor-clear': () => {
    const b = $('[data-action="editor-clear"]');
    const lbl = b.querySelector('span:last-child');
    if (!b.dataset.confirm && S.editor.values.some(Boolean)) { b.dataset.confirm = '1'; lbl.textContent = t('common.confirm'); setTimeout(() => { delete b.dataset.confirm; lbl.textContent = t('editor.clear'); }, 2500); return; }
    delete b.dataset.confirm; lbl.textContent = t('editor.clear');
    loadIntoEditor(new Array(81).fill(0)); renderEditor();
  },
  'editor-erase': editorErase,
  'editor-validate': validateEditor,
  'editor-solve': () => {
    const E = S.editor;
    if (!E.showSolution && !E.solution) { validateEditor(); if (!E.solution) return; }
    E.showSolution = !E.showSolution;
    renderEditor();
  },
  'editor-play': playEditor,
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action]');
  if (!b) return;
  const fn = ACTIONS[b.dataset.action];
  if (fn) { fn(); }
});
$('.modebar').addEventListener('click', (e) => {
  const b = e.target.closest('.mode');
  if (b) setMode(b.dataset.mode);
});

// ---------------------------------------------------------------- Démarrage
// Changement de langue à chaud : la partie, l’éditeur et la feuille ouverte sont simplement redessinés.
async function changeLanguage(code) {
  await setLanguage(code, { persist: true });
}
function onLangChanged() {
  syncLangPicker();
  buildLevels();
  if (S.screen === 'home') renderHome();
  if (S.game) renderGame();
  renderEditor();
  const kind = sheetOpen() && $('#sheet').dataset.kind;
  if (kind === 'learn') { renderLearnSheet(); renderLearnStrip(); }
  else if (kind === 'hint') closeSheet(true);
}
function syncLangPicker() {
  const sel = $('#lang-select');
  if (!sel) return;
  const langs = getLanguages();
  if (sel.options.length !== langs.length) sel.innerHTML = langs.map((l) => `<option value="${l.code}" lang="${l.code}">${esc(l.name)}</option>`).join('');
  sel.value = getLanguage();
  const short = $('#lang-short');
  if (short) short.textContent = getLanguage().toUpperCase();
}

async function init() {
  await initI18n();
  onLanguageChange(onLangChanged);
  syncLangPicker();
  $('#lang-select')?.addEventListener('change', (e) => changeLanguage(e.target.value));
  applyTheme();
  configureFeedback(S.settings);
  hydrateIcons();
  buildLevels();
  gameCells = createBoard($('#board'), (i, e) => selectCell(i, e), (i, e) => dragCell(i, e));
  editorCells = createBoard($('#editor-board'), (i) => { S.editor.selected = i; feedback.tap(); renderEditor(); });
  buildNumpad($('#numpad'), (d) => onDigit(d));
  buildNumpad($('#editor-numpad'), (d) => editorDigit(d));
  L.on = !!S.settings.learn;
  const ed = store.load('editor');
  if (Array.isArray(ed) && ed.length === 81) S.editor.values = ed;

  // Grille partagée par lien : ?g=81 chiffres.
  const shared = new URLSearchParams(location.search).get('g');
  const parsed = shared && parseGrid(shared);
  if (parsed) {
    loadIntoEditor(parsed);
    history.replaceState(null, '', location.pathname);
    show('editor');
    validateEditor();
  } else show('home');

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !window.__SUDOKU_SINGLE_FILE__) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  document.body.classList.add('ready');
}
init();

// Exposé pour les tests automatisés (QA navigateur).
window.__sudoku = { S, Game, render: () => (S.screen === 'game' ? renderGame() : renderEditor()) };
