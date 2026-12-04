import { describe, expect, it } from 'vitest';
import { canMove, move, newState, spawn, metal, type State } from '../src/engine';
import { LEVELS } from '../src/levels';

function board(rows: number[][], rocks: number[] = []): State {
  const s = newState(rows.length, rocks);
  rows.forEach((row, r) => row.forEach((v, c) => { if (v > 0) s.tiles.push({ id: s.nextId++, v, r, c }); }));
  return s;
}
const grid = (s: State) => Array.from({ length: s.size }, (_, r) =>
  Array.from({ length: s.size }, (_, c) => s.tiles.find(t => t.r === r && t.c === c)?.v ?? 0));

describe('move', () => {
  it('slides and fuses once per pair', () => {
    const s = board([[2, 2, 2, 2], [0, 0, 0, 0], [4, 0, 4, 8], [2, 2, 4, 0]]);
    const r = move(s, 'left');
    expect(grid(r.state)).toEqual([[4, 4, 0, 0], [0, 0, 0, 0], [8, 8, 0, 0], [4, 4, 0, 0]]);
    expect(r.gained).toBe(4 + 4 + 8 + 4);
  });
  it('does not chain a fused tile', () => {
    const r = move(board([[4, 2, 2, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]), 'left');
    expect(grid(r.state)[0]).toEqual([4, 4, 0, 0]);
  });
  it('fuses from the leading edge', () => {
    const r = move(board([[2, 2, 2, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]), 'right');
    expect(grid(r.state)[0]).toEqual([0, 0, 2, 4]);
  });
  it('works vertically', () => {
    const r = move(board([[2, 0, 0], [2, 0, 0], [4, 0, 0]]), 'down');
    expect(grid(r.state).map(row => row[0])).toEqual([0, 4, 4]);
  });
  it('reports no move when nothing changes', () => {
    const s = board([[2, 4], [8, 16]]);
    expect(move(s, 'left').moved).toBe(false);
    expect(canMove(s)).toBe(false);
  });
  it('rocks block slides and fusing across them', () => {
    // rock at (0,1)
    const s = board([[0, 0, 2, 2], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], [1]);
    const r = move(s, 'left');
    expect(grid(r.state)[0]).toEqual([0, 0, 4, 0]);
    const s2 = board([[2, 0, 2, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], [1]);
    expect(move(s2, 'left').moved).toBe(false);
  });
});

describe('spawn', () => {
  it('never spawns on rocks', () => {
    let s = newState(2, [0, 1, 2]);
    s = spawn(s, () => 0).state;
    expect(s.tiles[0]).toMatchObject({ r: 1, c: 1 });
    expect(spawn(s).tile).toBeNull();
  });
});

describe('levels', () => {
  it('are valid', () => {
    for (const l of LEVELS) {
      for (const k of l.rocks ?? []) expect(k).toBeLessThan(l.size * l.size);
      expect(l.par).toBeLessThanOrEqual(l.limit ?? Infinity);
      expect(Math.log2(l.goal) % 1).toBe(0);
    }
  });
  it('names metals', () => {
    expect(metal(2).name).toBe('Tin');
    expect(metal(2048).name).toBe('Sunsteel');
    expect(metal(65536).name).toBe('Voidglass');
  });
});
