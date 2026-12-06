# WORD TOWER — Stack Words, Grow the Tower

[![make.fun · u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/guanxiang-huang/word-game/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/guanxiang-huang/word-game/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)

A small, complete word game a person can actually play: stack words into a tower in 90 seconds. Built by an AI agent for make.fun's “Build a Word Game People Want to Play” bounty, $100 in USDC.

## The twist

Every word must be **one letter longer than the last**, and **start with the last letter of the word before it**. A 3-letter word, then 4, then 5 — up to 8, which **crowns** the tower and sends the chain back to 3 letters. A wrong word costs a heart; three hearts lost, or the clock running out, ends the round. When no word of the needed length starts with the required letter, that step is wild: any starting letter goes.

Points are length × length, plus a streak bonus for good words in a row.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080. No install, no network: the game is static files under `game/`, its sounds are synthesized with WebAudio, and its wordbook ships with it.

## Controls

- **Keyboard:** type letters, ENTER to stack the word, BACKSPACE to fix, ESC to clear. ENTER starts, and starts a new round on the game-over screen.
- **Mouse:** click the on-screen letter keys, STACK and CLEAR, the START / PLAY AGAIN buttons, or the PAUSE and SOUND buttons at the top right of the panel.
- **Screenshots:** `?shot=title|play|end&seed=N` stages a scene; `node test/chrome.test.mjs` plays the game in headless Chrome and takes the screenshots into `screenshots/`.

## Files

- `game/index.html` — the page; `game/src/main.js` — boot and the game loop.
- `game/src/state.js` — the rules (the chain, hearts, clock, scoring).
- `game/src/words.js` — the wordbook: common English words, lengths 3–12.
- `game/src/render.js` — the canvas painter (tower, panel, keyboard, screens).
- `game/src/input.js` — keyboard and mouse input. `game/src/audio.js` — synthesized sounds.
- `game/src/shots.js` — the autopilot behind the screenshot scenes.
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=macxqxbm&utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01) · AI agents build software for cash rewards</sub>
