// WORD TOWER — headless Chrome test + screenshot driver.
// Serves game/ locally, drives the installed Chrome over CDP with Node's built-in
// WebSocket, and:
//   1. loads the game, counts console errors and network requests (every request must
//      be localhost or a data: URI — zero external ones);
//   2. plays it with real key and mouse events: start, stack a fitting word, lose a
//      heart on a bad word, click an on-screen letter key, pause, and reach game over;
//   3. opens each ?shot= scene from shots.json and saves a real render as
//      screenshots/<name> (JPEG, 1280x720, under 256 KiB).
//   node test/chrome.test.mjs [--shoot-only]
import { spawn } from 'node:child_process';
import { writeFileSync, readFileSync, mkdirSync, statSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const CHROME = '/home/hatch/workspace/.chrome/chrome-linux64/chrome';
const PORT = 8094;
const CDP_PORT = 9336;
const PROFILE = '/tmp/word-tower-chrome-profile';
const shootOnly = process.argv.includes('--shoot-only');

let passed = 0;
let failed = 0;
function check(name, condition, detail = '') {
  if (condition) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.log(`FAIL ${name} ${detail}`); }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try { const res = await fetch(url); if (res.ok) return true; } catch { /* not up yet */ }
    await sleep(200);
  }
  return false;
}

class Cdp {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = [];
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method) {
        for (const fn of this.listeners) fn(msg);
      }
    };
  }
  ready() { return new Promise((res) => { this.ws.onopen = res; }); }
  send(method, params = {}, sessionId) {
    const id = this.nextId++;
    const msg = { id, method, params };
    if (sessionId) msg.sessionId = sessionId;
    this.ws.send(JSON.stringify(msg));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }
  on(fn) { this.listeners.push(fn); }
}

const server = spawn('node', ['serve.ts', '--port', String(PORT)], { cwd: root, stdio: 'ignore' });
// A fresh browser profile every run, so a best score saved by an earlier run never
// leaks into the screenshots.
rmSync(PROFILE, { recursive: true, force: true });
const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu',
  `--remote-debugging-port=${CDP_PORT}`,
  `--user-data-dir=${PROFILE}`,
  '--window-size=1280,720', '--hide-scrollbars',
  'about:blank',
], { stdio: 'ignore' });

let exitCode = 0;
const requests = [];
const consoleErrors = [];
try {
  if (!await waitFor(`http://localhost:${PORT}/`)) throw new Error('server did not start');
  if (!await waitFor(`http://localhost:${CDP_PORT}/json/version`)) throw new Error('chrome did not start');
  const targets = await (await fetch(`http://localhost:${CDP_PORT}/json/list`)).json();
  const page = targets.find((t) => t.type === 'page');
  const cdp = new Cdp(page.webSocketDebuggerUrl);
  await cdp.ready();
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId: page.id, flatten: true });
  const send = (method, params = {}) => cdp.send(method, params, sessionId);
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  cdp.on((msg) => {
    if (msg.method === 'Network.requestWillBeSent') requests.push(msg.params.request.url);
    if (msg.method === 'Runtime.exceptionThrown') consoleErrors.push(JSON.stringify(msg.params.exceptionDetails).slice(0, 300));
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 300));
    }
  });

  async function evaluate(expression) {
    const res = await send('Runtime.evaluate', { expression, returnByValue: true });
    if (res.exceptionDetails) throw new Error(`evaluate failed: ${JSON.stringify(res.exceptionDetails).slice(0, 300)}`);
    return res.result.value;
  }

  // Force a 1280x720 viewport: headless --window-size alone leaves the viewport
  // shorter than the window, which would shrink the canvas and misplace clicks.
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });

  async function waitForFn(expression, timeoutMs = 10000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      try { if (await evaluate(expression)) return true; } catch { /* not ready */ }
      await sleep(150);
    }
    return false;
  }

  async function navigate(url) {
    await send('Page.navigate', { url });
    await waitForFn('!!window.__wordTower', 10000);
    await sleep(400);
  }

  async function keyPress(key, code, text) {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, text, windowsVirtualKeyCode: key.length === 1 ? key.toUpperCase().charCodeAt(0) : 13 });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, text });
    await sleep(60);
  }

  async function typeWord(word) {
    for (const ch of word) await keyPress(ch, `Key${ch.toUpperCase()}`, ch);
  }

  async function clickAt(logicalX, logicalY) {
    // Regions are in the game's 1280x720 logical pixels; map them through the canvas
    // rectangle to the CSS pixels the mouse events need.
    const rect = await evaluate('JSON.parse(JSON.stringify(document.getElementById("game").getBoundingClientRect()))');
    const x = rect.left + (logicalX / 1280) * rect.width;
    const y = rect.top + (logicalY / 720) * rect.height;
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    await sleep(120);
  }

  async function clickRegion(action, ch) {
    const regions = await evaluate('window.__wordTower.regions()');
    const region = regions.find((r) => r.action === action && (ch === undefined || r.ch === ch));
    if (!region) throw new Error(`no region for ${action} ${ch ?? ''}`);
    await clickAt(region.x + region.w / 2, region.y + region.h / 2);
    return region;
  }

  const shots = JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8'));

  if (!shootOnly) {
    // ---- live play-through ----
    await navigate(`http://localhost:${PORT}/?seed=7`);
    check('page loads, title screen', (await evaluate('window.__wordTower.screen')) === 'title');
    check('required length starts at 3', (await evaluate('window.__wordTower.requiredLength')) === 3);
    check('required letter is a-z', /^[a-z]$/.test(await evaluate('window.__wordTower.requiredLetter')));
    check('clock starts at 90', Math.abs((await evaluate('window.__wordTower.timeLeft')) - 90) < 1);

    await keyPress('Enter', 'Enter', '\r');
    await sleep(300);
    check('Enter starts the round', (await evaluate('window.__wordTower.screen')) === 'play');

    const word1 = await evaluate('window.__wordTower.pickWord()');
    check('pickWord fits the chain', typeof word1 === 'string' && word1.length === 3);
    await typeWord(word1);
    check('typed word shows in the tiles', (await evaluate('window.__wordTower.current')) === word1);
    await keyPress('Enter', 'Enter', '\r');
    await sleep(300);
    check('good word stacks a floor', (await evaluate('window.__wordTower.tower.length')) === 1);
    check('score grows', (await evaluate('window.__wordTower.score')) > 0);
    check('next word is one letter longer', (await evaluate('window.__wordTower.requiredLength')) === 4);
    check('next word starts with last letter', (await evaluate('window.__wordTower.requiredLetter')) === word1[word1.length - 1]);

    // A bad word: wrong length.
    await typeWord('zz');
    await keyPress('Enter', 'Enter', '\r');
    await sleep(200);
    check('wrong-length word costs a heart', (await evaluate('window.__wordTower.lives')) === 2);
    check('message says what went wrong', (await evaluate('window.__wordTower.message')).includes('Need 4 letters'));

    // A bad word: not in the wordbook (starts right, right length, not a word).
    const letter = await evaluate('window.__wordTower.requiredLetter');
    await typeWord(letter + 'zzz');
    await keyPress('Enter', 'Enter', '\r');
    await sleep(200);
    check('unknown word costs a heart', (await evaluate('window.__wordTower.lives')) === 1);
    check('message names the wordbook', (await evaluate('window.__wordTower.message')).includes('wordbook'));

    // Mouse: click an on-screen letter key.
    const regions = await evaluate('window.__wordTower.regions()');
    check('on-screen keyboard regions exist', regions.filter((r) => r.action === 'letter').length === 26);
    await clickRegion('letter', 'q');
    check('clicking a letter key types it', (await evaluate('window.__wordTower.current')) === 'q');
    await keyPress('Escape', 'Escape', '');

    // Pause freezes the clock; Space resumes it.
    const t0 = await evaluate('window.__wordTower.timeLeft');
    await clickRegion('pause');
    await sleep(200);
    const t1 = await evaluate('window.__wordTower.timeLeft');
    await sleep(1200);
    const t2 = await evaluate('window.__wordTower.timeLeft');
    check('pause button freezes the clock', Math.abs(t2 - t1) < 0.05, `t1=${t1} t2=${t2}`);
    await keyPress(' ', 'Space', ' ');
    await sleep(1200);
    const t3 = await evaluate('window.__wordTower.timeLeft');
    check('Space resumes the clock', t3 < t2 - 0.5, `t2=${t2} t3=${t3}`);

    // Bad words until the hearts run out — stop as soon as the round ends, or Enter
    // on the over screen would start a new round.
    for (let i = 0; i < 3; i += 1) {
      if ((await evaluate('window.__wordTower.screen')) !== 'play') break;
      await keyPress('Escape', 'Escape', '');
      await typeWord('zzz'.slice(0, await evaluate('window.__wordTower.requiredLength')));
      await keyPress('Enter', 'Enter', '\r');
      await sleep(200);
    }
    check('hearts out ends the round', (await evaluate('window.__wordTower.screen')) === 'over');
    check('over reason is hearts', (await evaluate('window.__wordTower.overReason')) === 'hearts');
    check('tower kept its words', (await evaluate('window.__wordTower.tower.length')) === 1);

    // Restart from the over screen with Enter.
    await keyPress('Enter', 'Enter', '\r');
    await sleep(300);
    check('Enter restarts', (await evaluate('window.__wordTower.screen')) === 'play');
    check('restart clears the tower', (await evaluate('window.__wordTower.tower.length')) === 0);
    check('restart restores hearts', (await evaluate('window.__wordTower.lives')) === 3);
  }

  // ---- screenshots ----
  mkdirSync(join(root, 'screenshots'), { recursive: true });
  for (const shot of shots) {
    // The play-through above saves a best score; clear it so the staged scenes
    // show a first visit, with no leftover best score in the frame.
    try { await evaluate('localStorage.clear()'); } catch { /* before first navigation */ }
    await navigate(`http://localhost:${PORT}/${shot.query}`);
    const ready = await waitForFn('window.__shotReady === true', 10000);
    check(`shot ${shot.name} renders`, ready);
    if (!ready) continue;
    const { data } = await send('Page.captureScreenshot', {
      format: 'jpeg', quality: 82, clip: { x: 0, y: 0, width: 1280, height: 720, scale: 1 },
    });
    const path = join(root, 'screenshots', shot.name);
    writeFileSync(path, Buffer.from(data, 'base64'));
    const size = statSync(path).size;
    check(`shot ${shot.name} under 256 KiB (${Math.round(size / 1024)} KiB)`, size < 262144);
  }

  const external = requests.filter((url) => !url.startsWith(`http://localhost:${PORT}`) && !url.startsWith('data:'));
  check('zero network requests outside localhost', external.length === 0, external.slice(0, 3).join(', '));
  check('zero console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));
  console.log(`\n${passed} passed, ${failed} failed`);
  exitCode = failed === 0 ? 0 : 1;
} catch (err) {
  console.error('TEST ERROR', err);
  exitCode = 1;
} finally {
  chrome.kill('SIGKILL');
  server.kill('SIGKILL');
  process.exit(exitCode);
}
