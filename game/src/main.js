// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the starting letter and the autopilot's picks. ?shot=title|play|end
// (with &seed=N) stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, BEST_TOWER_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createGame, EVENT_BAD, EVENT_CROWN, EVENT_GOOD, EVENT_OVER, EVENT_TICK } from './state.js';
import { ACTION_BACKSPACE, ACTION_CLEAR, ACTION_CONFIRM, ACTION_LETTER, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, ACTION_SUBMIT, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { wordFor, WORD_SET } from './words.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const game = createGame(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function readBestTower() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_TOWER_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value, tower) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
    window.localStorage.setItem(BEST_TOWER_KEY, String(tower));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

/** What the tests read: the game's live state, a fitting word for the current step, and the clickable rectangles. */
let lastRegions = [];
window.__wordTower = {
  get screen() { return game.state.screen; },
  get score() { return game.state.score; },
  get lives() { return game.state.lives; },
  get streak() { return game.state.streak; },
  get tower() { return game.state.tower.map((floor) => floor.word); },
  get requiredLetter() { return game.state.requiredLetter; },
  get requiredLength() { return game.state.requiredLength; },
  get wild() { return game.state.wild; },
  get current() { return game.state.current; },
  get timeLeft() { return game.state.timeLeft; },
  get message() { return game.state.message; },
  get overReason() { return game.state.overReason; },
  regions() { return lastRegions; },
  /** One word that fits the chain right now, for the tests and the autopilot. */
  pickWord() {
    const state = game.state;
    return wordFor(state.requiredLetter, state.requiredLength, Math.random)
      || [...WORD_SET].find((word) => word.length === state.requiredLength)
      || null;
  },
  /** Play a whole word at once (tests only). */
  playWord(word) { return game.playWord(word); },
};

function runShot(name) {
  const scene = stageShot(name, game, createRandom(seed));
  const state = game.state;
  state.best = readBest();
  state.bestTower = readBestTower();
  let painted = 0;
  function paint() {
    lastRegions = renderer.draw(state, scene.screen, state.best, false);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let bestTower = readBestTower();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each result.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    game.start();
    game.state.best = best;
    game.state.bestTower = bestTower;
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. 90 seconds, 3 hearts. First word: 3 letters.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const state = game.state;
    if (state.score > best || state.tower.length > bestTower) {
      best = Math.max(best, state.score);
      bestTower = Math.max(bestTower, state.tower.length);
      saveBest(best, bestTower);
    }
    announce(`Game over. Tower ${state.tower.length} words. Score ${state.score}. Best ${best}.`);
  }

  function playSound(events) {
    if (events & EVENT_CROWN) audio.crown();
    else if (events & EVENT_GOOD) audio.good();
    else if (events & EVENT_BAD) audio.bad();
    if (events & EVENT_TICK) audio.tick();
  }

  function handleActions() {
    for (const action of input.takeActions()) {
      if (action.type === ACTION_MUTE) {
        const muted = audio.toggleMute();
        announce(muted ? 'Sound off.' : 'Sound on.');
        continue;
      }
      if (screen === SCREEN_TITLE) {
        if (action.type === ACTION_CONFIRM || action.type === ACTION_SUBMIT) startGame();
        continue;
      }
      if (screen === SCREEN_OVER) {
        if (action.type === ACTION_RESTART || action.type === ACTION_CONFIRM || action.type === ACTION_SUBMIT) startGame();
        continue;
      }
      if (screen === SCREEN_PAUSED) {
        if (action.type === ACTION_PAUSE || action.type === ACTION_CONFIRM) {
          screen = SCREEN_PLAY;
          announce('Playing.');
        }
        continue;
      }
      // SCREEN_PLAY
      if (action.type === ACTION_LETTER) {
        audio.unlock();
        if (game.typeLetter(action.ch)) audio.key();
      } else if (action.type === ACTION_BACKSPACE) {
        audio.unlock();
        game.backspace();
      } else if (action.type === ACTION_SUBMIT) {
        audio.unlock();
        playSound(game.submit());
        if (game.state.screen === 'over') endGame();
      } else if (action.type === ACTION_CLEAR) {
        game.clearWord();
      } else if (action.type === ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      }
    }
  }

  function step() {
    const events = game.tick(STEP);
    playSound(events);
    if (events & EVENT_OVER) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    lastRegions = renderer.draw(game.state, screen, best, audio.isMuted());
    input.setRegions(lastRegions);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Word Tower. Press Enter or click Start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
