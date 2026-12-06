// The meadow is divided into square plots (marked with string and stakes).
// Clearing most of the clovers in a plot earns a reward.
import { MEADOW_RADIUS } from './world.js';

export const PLOT_SIZE = 10;  // metres per side
const N = Math.ceil((MEADOW_RADIUS + 2) / PLOT_SIZE);
const COLS = 'ABCDEFGHIJ';

// Every plot: id, name (like "C4"), and its corner (x0, z0).
export const PLOTS = [];
const byCell = new Map();
for (let cx = -N; cx < N; cx++) {
  for (let cz = -N; cz < N; cz++) {
    const x0 = cx * PLOT_SIZE, z0 = cz * PLOT_SIZE;
    // Keep squares whose middle is inside the meadow.
    if (Math.hypot(x0 + PLOT_SIZE / 2, z0 + PLOT_SIZE / 2) > MEADOW_RADIUS - 1) continue;
    const plot = { id: PLOTS.length, name: `${COLS[cx + N]}${cz + N + 1}`, cx, cz, x0, z0 };
    PLOTS.push(plot);
    byCell.set(`${cx},${cz}`, plot);
  }
}

// Which plot is this point in? (-1 = the wild edge outside all plots)
export function plotIdAt(x, z) {
  const p = byCell.get(`${Math.floor(x / PLOT_SIZE)},${Math.floor(z / PLOT_SIZE)}`);
  return p ? p.id : -1;
}
export const plotAt = (cx, cz) => byCell.get(`${cx},${cz}`);
