import './style.css';
import { canMove, maxTile, metal, move, newState, smash, spawn, type Dir, type State, type Tile } from './engine';
import { LEVELS, stars, type Level } from './levels';
import { getPrefs, setMusic, setSfx, sfx, unlock } from './audio';
import { Sparks } from './sparks';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const boardEl = $('board'), cellsEl = $('cells'), tilesEl = $('tiles');
const sparks = new Sparks($<HTMLCanvasElement>('sparks'), boardEl);

type Mode = { kind: 'endless' } | { kind: 'level'; index: number };

const store = {
  get best() { return Number(localStorage.getItem('smelt.best') || 0); },
  set best(v: number) { localStorage.setItem('smelt.best', String(v)); },
  get bestTile() { return Number(localStorage.getItem('smelt.bestTile') || 0); },
  set bestTile(v: number) { localStorage.setItem('smelt.bestTile', String(v)); },
  get stars(): number[] { try { return JSON.parse(localStorage.getItem('smelt.stars') || '[]'); } catch { return []; } },
  set stars(v: number[]) { localStorage.setItem('smelt.stars', JSON.stringify(v)); },
};

let mode: Mode = { kind: 'endless' };
let state: State = newState(4);
let hammers = 1;
let hottest = 0;
let over = false;
let smashing = false;
let pending: (() => void) | null = null;
let pendingTimer = 0;
const els = new Map<number, HTMLElement>();

// ---------- layout ----------
function geometry(size: number) {
  const gap = 2.6;
  const cell = (100 - gap * (size + 1)) / size;
  return { gap, cell };
}
function place(el: HTMLElement, r: number, c: number) {
  const { gap, cell } = geometry(state.size);
  const k = (cell + gap) / cell * 100;
  el.style.left = `${gap}%`; el.style.top = `${gap}%`;
  el.style.transform = `translate(${c * k}%, ${r * k}%)`;
}
function drawCells() {
  const { cell } = geometry(state.size);
  boardEl.style.setProperty('--cell', `${(cell / 100) * boardEl.clientWidth}px`);
  cellsEl.innerHTML = '';
  for (let r = 0; r < state.size; r++) for (let c = 0; c < state.size; c++) {
    const d = document.createElement('div');
    d.className = state.rocks.includes(r * state.size + c) ? 'rock' : 'cell';
    d.style.width = d.style.height = `${cell}%`;
    place(d, r, c);
    cellsEl.appendChild(d);
  }
}
function makeTile(t: Tile, cls = '') {
  const el = document.createElement('div');
  const m = metal(t.v);
  const digits = String(t.v).length;
  el.className = `tile ${m.cls} n${digits} ${cls}`;
  el.innerHTML = `<div class="in"><span class="num">${t.v}</span><span class="name">${m.name}</span></div>`;
  const { cell } = geometry(state.size);
  el.style.width = el.style.height = `${cell}%`;
  el.dataset.id = String(t.id);
  place(el, t.r, t.c);
  tilesEl.appendChild(el);
  els.set(t.id, el);
  return el;
}
function renderAll() {
  tilesEl.innerHTML = ''; els.clear();
  drawCells();
  for (const t of state.tiles) makeTile(t);
}
new ResizeObserver(() => {
  const { cell } = geometry(state.size);
  boardEl.style.setProperty('--cell', `${(cell / 100) * boardEl.clientWidth}px`);
}).observe(boardEl);

// ---------- HUD ----------
function bump(el: HTMLElement) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
function hud() {
  $('score').textContent = String(state.score);
  if (mode.kind === 'endless') {
    $('best-label').textContent = 'Best';
    $('best').textContent = String(Math.max(store.best, state.score));
  } else {
    const lvl = LEVELS[mode.index];
    $('best-label').textContent = lvl.limit ? 'Moves left' : 'Moves';
    $('best').textContent = String(lvl.limit ? lvl.limit - state.moves : state.moves);
  }
  $('hammers').textContent = `×${hammers}`;
  ($('hammer-btn') as HTMLButtonElement).disabled = hammers <= 0 || over;
  $('hottest').textContent = hottest ? metal(hottest).name : '—';
}
let toastTimer = 0;
function toast(msg: string) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = window.setTimeout(() => t.classList.remove('show'), 1600);
}

// ---------- game flow ----------
function save() {
  if (mode.kind !== 'endless') return;
  if (over) localStorage.removeItem('smelt.save');
  else localStorage.setItem('smelt.save', JSON.stringify({ state, hammers, hottest }));
}

function start(m: Mode, resume = false) {
  flush();
  mode = m; over = false; setSmashing(false);
  if (m.kind === 'endless') {
    const saved = resume ? localStorage.getItem('smelt.save') : null;
    if (saved) {
      try { ({ state, hammers, hottest } = JSON.parse(saved)); } catch { /* fall through */ }
    }
    if (!saved || !state.tiles.length) {
      state = newState(4); hammers = 1; hottest = 0;
      state = spawn(state).state; state = spawn(state).state;
    }
    $('mode-label').textContent = 'Endless Forge';
    $('goal').hidden = true;
  } else {
    const lvl = LEVELS[m.index];
    state = newState(lvl.size, lvl.rocks);
    for (const [r, c, v] of lvl.start ?? []) state.tiles.push({ id: state.nextId++, v, r, c });
    state = spawn(state).state; state = spawn(state).state;
    hammers = 1; hottest = maxTile(state);
    $('mode-label').textContent = `${m.index + 1}. ${lvl.name}`;
    const g = $('goal');
    g.hidden = false;
    g.innerHTML = `${lvl.brief} <b>Goal: ${metal(lvl.goal).name} (${lvl.goal})</b>${lvl.limit ? ` in ${lvl.limit} moves` : ''} · ★★★ in ${lvl.par}`;
  }
  hottest = Math.max(hottest, maxTile(state));
  renderAll(); hud(); save();
}

function flush() {
  if (pending) { clearTimeout(pendingTimer); const p = pending; pending = null; p(); }
}

function doMove(dir: Dir) {
  if (over || anyOverlayOpen()) return;
  if (smashing) setSmashing(false);
  flush();
  const res = move(state, dir);
  if (!res.moved) { boardEl.classList.remove('shake'); void boardEl.offsetWidth; boardEl.classList.add('shake'); return; }
  state = res.state;
  // slide everything (consumed tiles slide into their partner's cell)
  for (const s of res.slides) { const el = els.get(s.id); if (el) place(el, s.r, s.c); }
  sfx('slide');
  const sp = spawn(state); state = sp.state;
  const prevHot = hottest;
  hottest = Math.max(hottest, maxTile(state));
  if (res.gained) bump($('score'));
  hud();
  pending = () => {
    let topFuse = 0;
    for (const f of res.fuses) {
      for (const id of f.consumed) { els.get(id)?.remove(); els.delete(id); }
      makeTile(f.tile, 'pop');
      const tier = Math.round(Math.log2(f.tile.v));
      topFuse = Math.max(topFuse, tier);
      const { gap, cell } = geometry(state.size);
      sparks.burst((gap + f.tile.c * (cell + gap) + cell / 2) / 100, (gap + f.tile.r * (cell + gap) + cell / 2) / 100, tier);
    }
    if (topFuse) sfx('fuse', topFuse);
    if (sp.tile) { makeTile(sp.tile, 'spawn'); }
    afterMove(prevHot);
  };
  pendingTimer = window.setTimeout(flush, 110);
}

function afterMove(prevHot: number) {
  if (hottest > prevHot) {
    if (hottest >= 128 && mode.kind === 'endless') { hammers++; toast(`New metal: ${metal(hottest).name}! +1 Hammer`); sfx('tier'); }
    else if (hottest >= 32) { toast(`New metal: ${metal(hottest).name}!`); sfx('tier'); }
    if (mode.kind === 'endless' && hottest > store.bestTile) store.bestTile = hottest;
  }
  if (mode.kind === 'endless' && state.score > store.best) store.best = state.score;
  if (mode.kind === 'level') {
    const lvl = LEVELS[mode.index];
    if (hottest >= lvl.goal) return win(lvl);
    if (lvl.limit && state.moves >= lvl.limit) return lose(`Out of moves. The buyer wanted ${metal(lvl.goal).name}.`);
  }
  if (!canMove(state)) {
    if (hammers > 0) toast('Stuck! Use your Hammer');
    else return lose(mode.kind === 'endless' ? `Score ${state.score} · hottest metal ${metal(hottest).name}` : 'The anvil is full.');
  }
  hud(); save();
}

function win(lvl: Level) {
  over = true;
  const idx = (mode as { index: number }).index;
  const s = stars(lvl, state.moves);
  const all = store.stars; all[idx] = Math.max(all[idx] || 0, s); store.stars = all;
  sfx('win'); sparks.celebrate();
  $('end-title').textContent = 'Commission complete!';
  $('end-text').textContent = `${metal(lvl.goal).name} forged in ${state.moves} moves.`;
  $('end-stars').innerHTML = '★'.repeat(s) + '<i>' + '★'.repeat(3 - s) + '</i>';
  const next = idx + 1 < LEVELS.length;
  $('end-primary').textContent = next ? 'Next commission' : 'All commissions done!';
  endPrimary = () => next ? start({ kind: 'level', index: idx + 1 }) : openLevels();
  endSecondaryLabel('Commissions', openLevels);
  hud();
  setTimeout(() => show('end'), 500);
}

function lose(text: string) {
  over = true;
  sfx('lose');
  save();
  $('end-title').textContent = 'The forge went cold';
  $('end-text').textContent = text;
  const isBest = mode.kind === 'endless' && state.score > 0 && state.score >= store.best;
  $('end-stars').innerHTML = isBest ? '<span style="font-size:18px;letter-spacing:0">🔥 New best score!</span>' : '';
  $('end-primary').textContent = 'Forge again';
  const m = mode;
  endPrimary = () => start(m);
  endSecondaryLabel('Menu', openMenu);
  hud();
  setTimeout(() => show('end'), 600);
}

// ---------- hammer ----------
function setSmashing(on: boolean) {
  smashing = on && hammers > 0 && !over;
  boardEl.classList.toggle('smashing', smashing);
  $('hammer-btn').classList.toggle('armed', smashing);
  $('hint').textContent = smashing ? 'Tap an ingot to smash it. Esc to cancel.' : 'Swipe the anvil or use the arrow keys / WASD.';
}
$('hammer-btn').addEventListener('click', () => { unlock(); sfx('click'); setSmashing(!smashing); });
tilesEl.addEventListener('click', e => {
  if (!smashing) return;
  const el = (e.target as HTMLElement).closest('.tile') as HTMLElement | null;
  if (!el) return;
  flush();
  const id = Number(el.dataset.id);
  const t = state.tiles.find(x => x.id === id);
  if (!t) return;
  state = smash(state, id); hammers--;
  el.remove(); els.delete(id);
  const { gap, cell } = geometry(state.size);
  sparks.burst((gap + t.c * (cell + gap) + cell / 2) / 100, (gap + t.r * (cell + gap) + cell / 2) / 100, 3, '#c9b8aa');
  sfx('smash');
  setSmashing(false); hud(); save();
});

// ---------- overlays ----------
const overlays = ['menu', 'levels', 'how', 'end'];
function anyOverlayOpen() { return overlays.some(o => !$(o).hidden); }
function show(id: string) { for (const o of overlays) $(o).hidden = o !== id; const f = $(id).querySelector('button'); (f as HTMLElement | null)?.focus(); }
function hideAll() { for (const o of overlays) $(o).hidden = true; }
let endPrimary = () => {};
let endSecondary = () => {};
function endSecondaryLabel(label: string, fn: () => void) { $('end-secondary').textContent = label; endSecondary = fn; }

function openMenu() {
  const total = store.stars.reduce((a, b) => a + (b || 0), 0);
  $('stars-total').textContent = `★ ${total}/${LEVELS.length * 3}`;
  $('records').textContent = `Best score ${store.best}${store.bestTile ? ` · hottest ever ${metal(store.bestTile).name}` : ''}`;
  syncToggles();
  show('menu');
}
function syncToggles() {
  const p = getPrefs();
  $('music-btn').setAttribute('aria-pressed', String(p.music));
  $('sfx-btn').setAttribute('aria-pressed', String(p.sfx));
  $('music-btn').textContent = `♪ Music: ${p.music ? 'On' : 'Off'}`;
  $('sfx-btn').textContent = `🔊 Sound: ${p.sfx ? 'On' : 'Off'}`;
}
function openLevels() {
  const grid = $('level-grid'); grid.innerHTML = '';
  const st = store.stars;
  LEVELS.forEach((l, i) => {
    const b = document.createElement('button');
    b.className = 'level'; b.type = 'button';
    const locked = i > 0 && !st[i - 1] && !st[i];
    b.disabled = locked;
    const s = st[i] || 0;
    b.innerHTML = `<b>${i + 1}</b><span>${l.name}</span><span class="st">${'★'.repeat(s)}<i>${'★'.repeat(3 - s)}</i></span>`;
    b.addEventListener('click', () => { sfx('click'); hideAll(); start({ kind: 'level', index: i }); });
    grid.appendChild(b);
  });
  show('levels');
}

$('menu-btn').addEventListener('click', () => { unlock(); sfx('click'); openMenu(); });
$('close-menu').addEventListener('click', () => { sfx('click'); hideAll(); });
$('play-endless').addEventListener('click', () => { sfx('click'); hideAll(); start({ kind: 'endless' }, true); });
$('play-commissions').addEventListener('click', () => { sfx('click'); openLevels(); });
$('levels-back').addEventListener('click', () => { sfx('click'); openMenu(); });
$('how-btn').addEventListener('click', () => { sfx('click'); show('how'); });
$('how-close').addEventListener('click', () => { sfx('click'); localStorage.setItem('smelt.seenHow', '1'); hideAll(); });
$('end-primary').addEventListener('click', () => { sfx('click'); hideAll(); endPrimary(); });
$('end-secondary').addEventListener('click', () => { sfx('click'); endSecondary(); });
$('restart-btn').addEventListener('click', () => { unlock(); sfx('click'); localStorage.removeItem('smelt.save'); start(mode); });
$('music-btn').addEventListener('click', () => { unlock(); setMusic(!getPrefs().music); syncToggles(); });
$('sfx-btn').addEventListener('click', () => { unlock(); setSfx(!getPrefs().sfx); syncToggles(); sfx('click'); });

// ---------- input ----------
const KEYS: Record<string, Dir> = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right',
};
window.addEventListener('keydown', e => {
  unlock();
  if (e.key === 'Escape') {
    if (smashing) return setSmashing(false);
    if (!$('end').hidden) return;
    if (anyOverlayOpen()) return hideAll();
    return openMenu();
  }
  if ((e.key === 'h' || e.key === 'H') && !anyOverlayOpen()) return setSmashing(!smashing);
  if ((e.key === 'r' || e.key === 'R') && !anyOverlayOpen() && !e.ctrlKey && !e.metaKey) { localStorage.removeItem('smelt.save'); return start(mode); }
  const dir = KEYS[e.key];
  if (dir) { e.preventDefault(); doMove(dir); }
});
document.querySelectorAll<HTMLButtonElement>('.pad button').forEach(b =>
  b.addEventListener('click', () => { unlock(); doMove(b.dataset.dir as Dir); }));

let touchStart: { x: number; y: number; id: number } | null = null;
window.addEventListener('pointerdown', e => {
  unlock();
  if (anyOverlayOpen() || (e.target as HTMLElement).closest('button')) return;
  touchStart = { x: e.clientX, y: e.clientY, id: e.pointerId };
});
window.addEventListener('pointerup', e => {
  if (!touchStart || touchStart.id !== e.pointerId) return;
  const dx = e.clientX - touchStart.x, dy = e.clientY - touchStart.y;
  touchStart = null;
  if (smashing) return;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
  doMove(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
});
window.addEventListener('pointercancel', () => { touchStart = null; });

// ---------- boot ----------
start({ kind: 'endless' }, true);
if (!localStorage.getItem('smelt.seenHow')) show('how');

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}));
}

// Test hook (used by the automated play-test): read-only state plus a board setter.
(window as unknown as Record<string, unknown>).__smelt = {
  get state() { return state; },
  get over() { return over; },
  setTiles(tiles: [number, number, number][]) {
    flush();
    state = { ...state, tiles: tiles.map(([r, c, v], i) => ({ id: state.nextId + i, v, r, c })), nextId: state.nextId + tiles.length };
    renderAll(); hud();
  },
};
