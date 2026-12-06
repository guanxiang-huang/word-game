// The screenshot scenes behind ?shot=title|play|end. Each one plays the real rules
// forward from a fresh game for a fixed number of words, steered by a simple autopilot
// (always pick a word that fits the chain), so the frame is what a short game really
// looks like and the same seed always gives the same frame. The clock is frozen in a
// scene: the play scene shows a mid-round clock, the end scene shows a finished tower.
import { wordFor, WORD_SET } from './words.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** Any playable word of `length`, whatever it starts with (for a wild step). */
function anyWordOfLength(length, rng) {
  const list = [...WORD_SET].filter((word) => word.length === length);
  if (list.length === 0) return null;
  return list[Math.floor(rng() * list.length)];
}

/** The autopilot's next word: one that fits the chain, or any word of the length on a wild step. */
function nextWord(state, rng) {
  return wordFor(state.requiredLetter, state.requiredLength, rng)
    || anyWordOfLength(state.requiredLength, rng);
}

/**
 * Set `game` to the named scene (title, play or end; any other name is title) and return
 * the screen to draw over it.
 */
export function stageShot(name, game, rng) {
  const state = game.state;
  game.reset();
  if (name !== 'play' && name !== 'end') {
    return { screen: SCREEN_TITLE };
  }
  game.start();
  if (name === 'play') {
    while (state.tower.length < 6) {
      const word = nextWord(state, rng);
      if (!word) break;
      game.playWord(word);
    }
    state.timeLeft = 47.3;
    return { screen: SCREEN_PLAY };
  }
  // End: a few good words, then wrong words until the hearts run out.
  while (state.tower.length < 4) {
    const word = nextWord(state, rng);
    if (!word) break;
    game.playWord(word);
  }
  let guard = 0;
  while (state.screen === 'play' && guard < 10) {
    game.playWord('zzzzz'.slice(0, state.requiredLength));
    guard += 1;
  }
  return { screen: SCREEN_OVER };
}
