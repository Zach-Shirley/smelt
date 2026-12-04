// Commissions: handmade forge orders. Rocks are cell indexes (r * size + c).

export interface Level {
  name: string;
  brief: string;
  size: number;
  goal: number;        // forge one ingot of this value
  limit?: number;      // move limit (fail when it runs out)
  par: number;         // moves for 3 stars
  rocks?: number[];
  start?: [number, number, number][]; // [r, c, v] starting ingots
}

export const LEVELS: Level[] = [
  { name: 'First Pour', brief: 'Fuse your way up to an Iron ingot.', size: 4, goal: 16, par: 14 },
  { name: 'Tight Mold', brief: 'A small 3×3 mold. Reach Steel.', size: 3, goal: 32, par: 24 },
  { name: 'The Stone', brief: 'A slag stone sits in the middle. Work around it to Cobalt.', size: 4, goal: 64, par: 50, rocks: [5] },
  { name: 'Rush Order', brief: 'Cobalt in 60 moves or the buyer walks.', size: 4, goal: 64, limit: 60, par: 45 },
  { name: 'Wide Hearth', brief: 'A big 5×5 hearth. Reach Silver.', size: 5, goal: 128, par: 95 },
  { name: 'Cornered', brief: 'Two corners are slag. Reach Silver.', size: 4, goal: 128, par: 105, rocks: [0, 15] },
  { name: 'Leftovers', brief: 'Last shift left a mess. Clean it up into Silver in 70 moves.', size: 4, goal: 128, limit: 70, par: 50,
    start: [[0, 0, 32], [0, 3, 8], [1, 1, 16], [2, 2, 4], [3, 0, 16], [3, 3, 2]] },
  { name: 'Split Forge', brief: 'A slag wall splits the hearth. Reach Gold.', size: 5, goal: 256, par: 190, rocks: [2, 12, 22] },
  { name: 'Golden Hour', brief: 'Gold in 230 moves on a clean anvil.', size: 4, goal: 256, limit: 230, par: 190 },
  { name: 'Ring of Slag', brief: 'Four stones in a ring. Reach Platinum.', size: 5, goal: 512, par: 380, rocks: [6, 8, 16, 18] },
  { name: 'Ember Heart', brief: 'Push the heat to Emberite.', size: 4, goal: 1024, par: 560 },
  { name: 'Sunsteel', brief: 'The master commission. Forge Sunsteel.', size: 4, goal: 2048, par: 1050 },
];

export function stars(level: Level, moves: number): number {
  if (moves <= level.par) return 3;
  if (moves <= Math.round(level.par * 1.35)) return 2;
  return 1;
}
