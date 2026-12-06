// WORD TOWER — every tuning number and colour in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends
// on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Seconds in one round, and hearts lost on a bad word. */
export const ROUND_SECONDS = 90;
export const LIVES = 3;

/** The chain: first word 3 letters, each next word one letter longer, up to this length; */
/** a word of this length crowns the tower and the next word starts again at 3 letters. */
export const MIN_LENGTH = 3;
export const MAX_LENGTH = 8;

/** Points for a word of `length` on a streak of `streak` good words in a row. */
export function pointsFor(length, streak) {
  return length * length + Math.max(0, streak - 1) * 5;
}

export const PALETTE = {
  skyTop: '#1a2340',
  skyBottom: '#3a2b52',
  ground: '#241d33',
  towerBase: '#2c2438',
  panel: '#221d31',
  panelEdge: '#4a3f66',
  text: '#f4efe4',
  muted: '#b9b0cc',
  accent: '#ffd166',
  good: '#7ddc8a',
  bad: '#ff7a6e',
  tile: '#38304e',
  tileEdge: '#5d5178',
  key: '#2e2742',
  keyEdge: '#574a7d',
};

/** One colour per tower floor, cycling from the bottom up. */
export const FLOOR_COLORS = [
  '#e2725b', '#e8a34c', '#e9c46a', '#7fb069',
  '#4e9da6', '#6a7fdb', '#9b6dd6', '#d66aa8',
];

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

/** Where the best score and tallest tower are kept between visits (this browser only). */
export const BEST_KEY = 'word-tower.best';
export const BEST_TOWER_KEY = 'word-tower.best-tower';

/** The on-screen keyboard, three rows, like a real keyboard. */
export const KEY_ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
