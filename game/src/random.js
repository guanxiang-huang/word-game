// A small seeded random generator (mulberry32), so a screenshot scene or a test can fix
// the starting letter and the autopilot's word picks with ?seed=N and get the same game.

/** A function returning a float in [0, 1), seeded by a 32-bit integer. */
export function createRandom(seed) {
  let state = seed >>> 0;
  return function random() {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** One integer from 0 (inclusive) to `count` (exclusive). */
export function randomInt(rng, count) {
  return Math.floor(rng() * count);
}

/** One letter from 'a' to 'z', never 'q', 'x' or 'z' (too few words start with them). */
export function randomStartLetter(rng) {
  const letters = 'abcdefghijklmnoprstuvw';
  return letters[randomInt(rng, letters.length)];
}
