// Rendu de la grille (81 cases créées une seule fois, mises à jour par classes).
import { rowOf, colOf, boxOf, bit, digitsOf, UNITS } from '../engine/core.js';
import { t } from '../i18n.js';

/**
 * @param {(i:number, e:PointerEvent)=>void} onCell appui sur une case
 * @param {(i:number, e:PointerEvent)=>void} [onDrag] glissement vers une autre case (souris et stylet seulement)
 */
export function createBoard(el, onCell, onDrag) {
  el.innerHTML = '';
  const cells = [];
  for (let i = 0; i < 81; i++) {
    const c = document.createElement('div');
    c.className = 'cell';
    c.setAttribute('role', 'gridcell');
    c.dataset.i = i;
    const r = rowOf(i), k = colOf(i);
    if (k % 3 === 2 && k < 8) c.classList.add('br');
    if (r % 3 === 2 && r < 8) c.classList.add('bb');
    c.innerHTML = '<span class="val"></span><span class="cnotes">' +
      [1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => `<i data-d="${d}"></i>`).join('') +
      '</span><span class="mnotes"></span>';
    cells.push({ el: c, val: c.firstChild, cn: c.children[1], mn: c.children[2], key: '' });
    el.appendChild(c);
  }
  // Pointeur : réagit dès l'appui (plus réactif qu'un clic sur mobile).
  el.addEventListener('pointerdown', (e) => {
    const cell = e.target.closest('.cell');
    if (!cell) return;
    e.preventDefault();
    el.focus({ preventScroll: true });
    onCell(+cell.dataset.i, e);
    // Glisser (souris, stylet ou doigt) pour sélectionner plusieurs cases.
    if (onDrag && e.isPrimary && e.button === 0) {
      dragFrom = +cell.dataset.i;
      startX = e.clientX; startY = e.clientY;
      // Au doigt, un petit tremblement près d'un bord ne doit pas sélectionner la case voisine :
      // le glisser ne démarre qu'après un vrai déplacement (une demi-case).
      armed = e.pointerType !== 'touch';
      threshold = cell.getBoundingClientRect().width * 0.5;
    }
  });
  let dragFrom = -1, last = -1, startX = 0, startY = 0, armed = false, threshold = 0;
  if (onDrag) {
    el.addEventListener('pointermove', (e) => {
      if (dragFrom < 0 || !e.isPrimary) return;
      if (!(e.buttons & 1)) { dragFrom = -1; last = -1; return; }
      if (!armed) {
        if (Math.hypot(e.clientX - startX, e.clientY - startY) < threshold) return;
        armed = true;
      }
      const cell = document.elementFromPoint(e.clientX, e.clientY)?.closest('.cell');
      if (!cell || !el.contains(cell)) return;
      const i = +cell.dataset.i;
      if (i === last || (last < 0 && i === dragFrom)) return;
      last = i;
      onDrag(i, e);
    });
    const end = () => { dragFrom = -1; last = -1; };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  }
  return cells;
}

/**
 * @param {Array} cells
 * @param {{values:number[], isGiven:(i)=>boolean, isWrong:(i)=>boolean, corner:number[], center:number[],
 *   selected:number, multi?:Set<number>, digit:number, settings:object, hint?:object, conflicts?:Set<number>}} m
 */
export function renderBoard(cells, m) {
  const sel = m.selected;
  const multi = m.multi && m.multi.size > 1 ? m.multi : null;
  const sr = sel >= 0 ? rowOf(sel) : -1, sc = sel >= 0 ? colOf(sel) : -1, sb = sel >= 0 ? boxOf(sel) : -1;
  const digit = m.digit;
  const hl = m.hint || {};
  for (let i = 0; i < 81; i++) {
    const c = cells[i];
    const v = m.values[i];
    const given = m.isGiven(i), wrong = m.isWrong(i);
    const peer = sel >= 0 && i !== sel && m.settings.highlightUnits && (rowOf(i) === sr || colOf(i) === sc || boxOf(i) === sb);
    const same = digit && m.settings.highlightSame && v === digit;
    let notesMask = v ? 0 : m.corner[i];
    let centerMask = v ? 0 : m.center[i];
    // Mode Apprentissage : candidats « fantômes » quand le joueur n'a pas de notes.
    const ghost = !v && hl.ghost && !notesMask && !centerMask;
    if (!v && hl.ghost) { notesMask = hl.ghost[i]; centerMask = 0; }
    const pc = hl.pcMap?.get(i);
    const el = hl.elimMap?.get(i);
    const placeGhost = hl.placeGhost?.cell === i ? hl.placeGhost.digit : 0;
    const cls = [
      'cell',
      c.el.classList.contains('br') ? 'br' : '',
      c.el.classList.contains('bb') ? 'bb' : '',
      given ? 'given' : v ? 'user' : 'empty',
      wrong ? 'wrong' : '',
      m.conflicts?.has(i) ? 'conflict' : '',
      i === sel ? 'selected' : '',
      i !== sel && multi?.has(i) ? 'multi' : '',
      peer ? 'peer' : '',
      same ? 'same' : '',
      hl.focus?.includes(i) ? 'hint-focus' : '',
      hl.unitCells?.includes(i) ? 'hint-unit' : '',
      hl.elim?.has(i) ? 'hint-elim' : '',
      hl.reveal === i ? 'hint-reveal' : '',
      hl.picked?.has(i) ? 'picked' : '',
      ghost ? 'ghost' : '',
      placeGhost ? 'place-ghost' : '',
      notesMask && centerMask ? 'has-corner' : '',
    ].filter(Boolean).join(' ');
    const key = `${cls}|${v}|${notesMask}|${centerMask}|${digit}|${placeGhost}|${pc ? [...pc].join() : ''}|${el ? [...el].join() : ''}`;
    if (key === c.key) continue;
    c.key = key;
    // Préserve les classes d'animation en cours.
    const anim = [...c.el.classList].filter((k) => k.startsWith('anim-'));
    c.el.className = cls + (anim.length ? ' ' + anim.join(' ') : '');
    c.val.textContent = v || placeGhost || '';
    // Notes positionnelles.
    for (let d = 1; d <= 9; d++) {
      const n = c.cn.children[d - 1];
      const on = !!(notesMask & bit(d));
      n.textContent = on ? d : '';
      let k = on && m.settings.highlightNotes && digit === d && !hl.pcMap ? 'hit' : '';
      if (on && pc?.has(d)) k = `pc pc-${pc.get(d) || 'a'}`;
      if (on && el?.has(d)) k = 'struck';
      n.className = k;
    }
    // Accessibilité.
    const pos = { r: rowOf(i) + 1, c: colOf(i) + 1 };
    const label = v ? t(given ? 'board.given' : wrong ? 'board.wrong' : 'board.value', { ...pos, d: v })
      : notesMask || centerMask ? t('board.notes', { ...pos, notes: { $d: digitsOf(notesMask | centerMask) } })
      : t('board.empty', pos);
    c.el.setAttribute('aria-label', label);
    c.el.setAttribute('aria-selected', i === sel || multi?.has(i) ? 'true' : 'false');
  }
}

/** Joue une animation CSS ponctuelle sur des cases (avec décalage optionnel). */
export function animateCells(cells, indices, name, { stagger = 0, origin = null } = {}) {
  indices.forEach((i, n) => {
    const el = cells[i].el;
    let delay = n * stagger;
    if (origin != null) delay = (Math.abs(rowOf(i) - rowOf(origin)) + Math.abs(colOf(i) - colOf(origin))) * stagger;
    el.style.setProperty('--d', `${delay}ms`);
    el.classList.remove(`anim-${name}`);
    void el.offsetWidth; // relance l'animation
    el.classList.add(`anim-${name}`);
    const done = () => { el.classList.remove(`anim-${name}`); el.removeEventListener('animationend', done); };
    el.addEventListener('animationend', done);
  });
}

export const unitCells = (u) => UNITS[u];
