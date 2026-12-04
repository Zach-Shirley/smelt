// Pure game logic: slide, fuse, spawn. No DOM.

export type Dir = 'up' | 'down' | 'left' | 'right';

export interface Tile { id: number; v: number; r: number; c: number; }

export interface State {
  size: number;
  tiles: Tile[];
  rocks: number[];   // cell indexes (r * size + c) that never move and block sliding
  nextId: number;
  score: number;
  moves: number;
}

export interface Slide { id: number; r: number; c: number; }
export interface Fuse { tile: Tile; consumed: [number, number]; }
export interface MoveResult { moved: boolean; state: State; slides: Slide[]; fuses: Fuse[]; gained: number; }

export function newState(size: number, rocks: number[] = []): State {
  return { size, tiles: [], rocks: [...rocks], nextId: 1, score: 0, moves: 0 };
}

const isRock = (s: State, r: number, c: number) => s.rocks.includes(r * s.size + c);

export function tileAt(s: State, r: number, c: number): Tile | undefined {
  return s.tiles.find(t => t.r === r && t.c === c);
}

export function emptyCells(s: State): [number, number][] {
  const out: [number, number][] = [];
  for (let r = 0; r < s.size; r++)
    for (let c = 0; c < s.size; c++)
      if (!isRock(s, r, c) && !tileAt(s, r, c)) out.push([r, c]);
  return out;
}

// Cells of line i, ordered from the edge tiles slide toward to the far edge.
function lineCells(size: number, dir: Dir, i: number): [number, number][] {
  const cells: [number, number][] = [];
  for (let k = 0; k < size; k++) {
    if (dir === 'left') cells.push([i, k]);
    else if (dir === 'right') cells.push([i, size - 1 - k]);
    else if (dir === 'up') cells.push([k, i]);
    else cells.push([size - 1 - k, i]);
  }
  return cells;
}

export function move(s: State, dir: Dir): MoveResult {
  let nextId = s.nextId;
  const out: Tile[] = [];
  const slides: Slide[] = [];
  const fuses: Fuse[] = [];
  let gained = 0;
  let moved = false;

  for (let i = 0; i < s.size; i++) {
    const cells = lineCells(s.size, dir, i);
    let target = 0;
    let last: { idx: number; merged: boolean } | null = null;
    for (let k = 0; k < cells.length; k++) {
      const [r, c] = cells[k];
      if (isRock(s, r, c)) { target = k + 1; last = null; continue; }
      const t = tileAt(s, r, c);
      if (!t) continue;
      const prev = last ? out[last.idx] : null;
      if (last && prev && !last.merged && prev.v === t.v) {
        const fused: Tile = { id: nextId++, v: t.v * 2, r: prev.r, c: prev.c };
        slides.push({ id: t.id, r: prev.r, c: prev.c });
        fuses.push({ tile: fused, consumed: [prev.id, t.id] });
        out[last.idx] = fused;
        last.merged = true;
        gained += fused.v;
        moved = true;
      } else {
        const [tr, tc] = cells[target];
        if (tr !== r || tc !== c) moved = true;
        const nt = { ...t, r: tr, c: tc };
        slides.push({ id: t.id, r: tr, c: tc });
        out.push(nt);
        last = { idx: out.length - 1, merged: false };
        target++;
      }
    }
  }
  if (!moved) return { moved, state: s, slides: [], fuses: [], gained: 0 };
  return {
    moved,
    state: { ...s, tiles: out, nextId, score: s.score + gained, moves: s.moves + 1 },
    slides, fuses, gained,
  };
}

export function spawn(s: State, rand: () => number = Math.random, value?: number): { state: State; tile: Tile | null } {
  const empty = emptyCells(s);
  if (!empty.length) return { state: s, tile: null };
  const [r, c] = empty[Math.floor(rand() * empty.length)];
  const v = value ?? (rand() < 0.9 ? 2 : 4);
  const tile = { id: s.nextId, v, r, c };
  return { state: { ...s, tiles: [...s.tiles, tile], nextId: s.nextId + 1 }, tile };
}

export function canMove(s: State): boolean {
  if (emptyCells(s).length) return true;
  for (const t of s.tiles) {
    const right = tileAt(s, t.r, t.c + 1);
    const down = tileAt(s, t.r + 1, t.c);
    if ((right && right.v === t.v) || (down && down.v === t.v)) return true;
  }
  return false;
}

export function smash(s: State, id: number): State {
  return { ...s, tiles: s.tiles.filter(t => t.id !== id) };
}

export const maxTile = (s: State) => s.tiles.reduce((m, t) => Math.max(m, t.v), 0);

export interface Metal { name: string; cls: string; }
const METALS = ['Tin', 'Copper', 'Bronze', 'Iron', 'Steel', 'Cobalt', 'Silver', 'Gold', 'Platinum', 'Emberite', 'Sunsteel', 'Starmetal', 'Voidglass'];
export function metal(v: number): Metal {
  const tier = Math.max(1, Math.round(Math.log2(v)));
  const i = Math.min(tier - 1, METALS.length - 1);
  return { name: METALS[i], cls: `t${i + 1}` };
}
