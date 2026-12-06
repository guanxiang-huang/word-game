// WORD TOWER's rules, kept apart from drawing and input so the same code runs the live
// game, the autopilot behind the screenshots and the tests.
//
// The chain: a round lasts 90 seconds. The first word has 3 letters and must start with
// the letter the game shows. Every word after it must start with the last letter of the
// word before it, and be exactly one letter longer, up to 8 letters. A word of 8 letters
// crowns the tower and the next word starts again at 3 letters. A word that breaks the
// chain, is too short or long, or is not in the wordbook costs one heart; three hearts
// lost, or the clock running out, ends the round. When no word of the needed length
// starts with the required letter, that step is wild: any starting letter goes.
import { LIVES, MAX_LENGTH, MIN_LENGTH, ROUND_SECONDS, pointsFor } from './config.js';
import { hasWordFor, isWord } from './words.js';
import { randomStartLetter } from './random.js';

export const EVENT_GOOD = 1;
export const EVENT_BAD = 2;
export const EVENT_OVER = 4;
export const EVENT_TICK = 8;
export const EVENT_CROWN = 16;

/** A fresh game, on the title screen, waiting to start. */
export function createGame(rng) {
  const game = {
    screen: 'title',
    score: 0,
    lives: LIVES,
    streak: 0,
    tower: [],
    crowns: 0,
    current: '',
    requiredLetter: 'c',
    requiredLength: MIN_LENGTH,
    wild: false,
    timeLeft: ROUND_SECONDS,
    message: '',
    messageKind: 'info',
    shake: 0,
    flash: 0,
    popups: [],
    overReason: '',
    best: 0,
    bestTower: 0,
  };

  /** The step after `word` was stacked: its last letter, one longer (or 3 after a crown). */
  function nextStep(word) {
    const letter = word[word.length - 1];
    const length = word.length >= MAX_LENGTH ? MIN_LENGTH : word.length + 1;
    const wild = !hasWordFor(letter, length);
    return { letter, length, wild };
  }

  function setStep(step) {
    game.requiredLetter = step.letter;
    game.requiredLength = step.length;
    game.wild = step.wild;
  }

  /** Back to the title screen, keeping the best score and tallest tower for display. */
  function reset() {
    game.screen = 'title';
    game.score = 0;
    game.lives = LIVES;
    game.streak = 0;
    game.tower = [];
    game.crowns = 0;
    game.current = '';
    game.timeLeft = ROUND_SECONDS;
    game.message = '';
    game.messageKind = 'info';
    game.shake = 0;
    game.flash = 0;
    game.popups = [];
    game.overReason = '';
    const step = { letter: randomStartLetter(rng), length: MIN_LENGTH, wild: false };
    setStep(step);
  }

  /** Start a round: a fresh tower, a fresh clock, and a random starting letter. */
  function start() {
    reset();
    game.screen = 'play';
    game.message = game.wild
      ? 'Any letter goes — no 3-letter word starts with that letter!'
      : `First word: 3 letters starting with ${game.requiredLetter.toUpperCase()}.`;
    game.messageKind = 'info';
  }

  /** End the round and remember whether this tower beat the best. */
  function endRound(reason) {
    game.screen = 'over';
    game.overReason = reason;
    game.current = '';
    if (game.tower.length > game.bestTower) game.bestTower = game.tower.length;
    if (game.score > game.best) game.best = game.score;
  }

  /** Type one letter, if there is still room in the word. */
  function typeLetter(ch) {
    if (game.screen !== 'play') return false;
    if (game.current.length >= game.requiredLength) return false;
    game.current += ch;
    return true;
  }

  function backspace() {
    if (game.screen !== 'play') return;
    game.current = game.current.slice(0, -1);
  }

  function clearWord() {
    if (game.screen !== 'play') return;
    game.current = '';
  }

  /** Judge the typed word: stack it, or lose a heart and say why. */
  function submit() {
    if (game.screen !== 'play') return 0;
    const word = game.current;
    if (word.length !== game.requiredLength) {
      return reject(`Need ${game.requiredLength} letters — you typed ${word.length}.`);
    }
    if (!game.wild && word[0] !== game.requiredLetter) {
      return reject(`Must start with ${game.requiredLetter.toUpperCase()}.`);
    }
    if (!isWord(word)) {
      return reject(`"${word.toUpperCase()}" is not in the tower's wordbook.`);
    }
    const crown = word.length >= MAX_LENGTH;
    const points = pointsFor(word.length, game.streak);
    game.tower.push({ word, crown });
    game.score += points;
    game.streak += 1;
    if (crown) game.crowns += 1;
    game.flash = 1;
    game.popups.push({ text: `+${points}`, t: 0 });
    game.current = '';
    setStep(nextStep(word));
    if (crown) {
      game.message = `CROWN! ${word.toUpperCase()} tops the tower — back to ${MIN_LENGTH} letters.`;
      game.messageKind = 'good';
      return EVENT_GOOD | EVENT_CROWN;
    }
    game.message = game.wild
      ? `${word.toUpperCase()} stacks! No ${game.requiredLength}-letter word starts with ${game.requiredLetter.toUpperCase()} — any letter goes.`
      : `${word.toUpperCase()} stacks! Next: ${game.requiredLength} letters, starting with ${game.requiredLetter.toUpperCase()}.`;
    game.messageKind = 'good';
    return EVENT_GOOD;
  }

  /** A bad word: one heart gone, the word cleared, the streak broken. */
  function reject(reason) {
    game.lives -= 1;
    game.streak = 0;
    game.shake = 1;
    game.current = '';
    game.message = reason;
    game.messageKind = 'bad';
    if (game.lives <= 0) {
      endRound('hearts');
      return EVENT_BAD | EVENT_OVER;
    }
    return EVENT_BAD;
  }

  /** Type a whole word and submit it, for the autopilot and the tests. */
  function playWord(word) {
    game.current = '';
    for (const ch of word) typeLetter(ch);
    return submit();
  }

  /** Advance the clock and fade the feedback; called every fixed step while playing. */
  function tick(dt) {
    if (game.screen !== 'play') return 0;
    const before = Math.ceil(game.timeLeft);
    game.timeLeft -= dt;
    if (game.shake > 0) game.shake = Math.max(0, game.shake - dt * 3);
    if (game.flash > 0) game.flash = Math.max(0, game.flash - dt * 2);
    for (const popup of game.popups) popup.t += dt;
    game.popups = game.popups.filter((popup) => popup.t < 1);
    if (game.timeLeft <= 10 && Math.ceil(game.timeLeft) !== before && game.timeLeft > 0) {
      if (game.timeLeft <= 0) return 0;
      return EVENT_TICK;
    }
    if (game.timeLeft <= 0) {
      game.timeLeft = 0;
      endRound('time');
      return EVENT_OVER;
    }
    return 0;
  }

  reset();
  return { state: game, reset, start, typeLetter, backspace, clearWord, submit, playWord, tick };
}
