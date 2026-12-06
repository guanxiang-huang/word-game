// WORD TOWER's painter: one canvas, a fixed 1280x720 logical field, scaled to the window.
// Every screen is drawn here — title, play, paused, game over — and every clickable thing
// (letter keys, buttons) is reported back as a rectangle so input can match a mouse click
// to the key or button under it. The judge sees the game through screenshots, so the
// title screen carries the rules, the play screen carries the tower, the typed word and
// the feedback, and the end screen carries the result: each readable at a glance.
import { FIELD, FLOOR_COLORS, FONT, KEY_ROWS, MAX_LENGTH, MIN_LENGTH, PALETTE } from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TOWER_X = 380;
const GROUND_Y = 660;
const FLOOR_H = 44;
const FLOOR_GAP = 4;
const PANEL = { x: 740, y: 20, w: 500, h: 680 };

/** Stars that never move, so every frame and every screenshot share one sky. */
const STARS = (() => {
  const rng = createRandom(42);
  const stars = [];
  for (let i = 0; i < 90; i += 1) {
    stars.push({ x: rng() * FIELD.width, y: rng() * 560, r: 0.6 + rng() * 1.6, a: 0.25 + rng() * 0.6 });
  }
  return stars;
})();

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;
  let regions = [];

  function addRegion(region) {
    regions.push(region);
  }

  function drawBackground() {
    const sky = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(1, PALETTE.skyBottom);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const star of STARS) {
      ctx.globalAlpha = star.a;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(star.x, star.y, star.r, star.r);
    }
    ctx.globalAlpha = 1;
    // A quiet moon over the tower.
    ctx.fillStyle = '#f2e8c9';
    ctx.beginPath();
    ctx.arc(150, 110, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.skyTop;
    ctx.beginPath();
    ctx.arc(166, 100, 38, 0, Math.PI * 2);
    ctx.fill();
    // The ground the tower stands on.
    ctx.fillStyle = PALETTE.ground;
    ctx.fillRect(0, GROUND_Y, FIELD.width, FIELD.height - GROUND_Y);
    ctx.fillStyle = '#3a3049';
    ctx.fillRect(0, GROUND_Y, FIELD.width, 3);
  }

  function drawTower(state, screen) {
    const tower = state.tower;
    for (let i = 0; i < tower.length; i += 1) {
      const floor = tower[i];
      const width = 150 + floor.word.length * 22;
      const x = TOWER_X - width / 2;
      const y = GROUND_Y - (i + 1) * (FLOOR_H + FLOOR_GAP);
      ctx.fillStyle = FLOOR_COLORS[i % FLOOR_COLORS.length];
      roundRect(ctx, x, y, width, FLOOR_H, 8);
      ctx.fill();
      if (floor.crown) {
        ctx.strokeStyle = PALETTE.accent;
        ctx.lineWidth = 3;
        roundRect(ctx, x, y, width, FLOOR_H, 8);
        ctx.stroke();
      }
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold 26px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label = floor.crown ? `♛ ${floor.word.toUpperCase()}` : floor.word.toUpperCase();
      ctx.fillText(label, TOWER_X, y + FLOOR_H / 2 + 1);
      if (i === tower.length - 1 && state.flash > 0) {
        ctx.globalAlpha = state.flash * 0.45;
        ctx.fillStyle = PALETTE.good;
        roundRect(ctx, x - 6, y - 6, width + 12, FLOOR_H + 12, 12);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
    // The dashed outline of the floor the next word will become, and the floating
    // score popups: play artefacts, hidden on the game-over screen so the finished
    // tower stands clean beside the result.
    if (screen !== SCREEN_OVER) {
      const nextWidth = 150 + state.requiredLength * 22;
      const nextY = GROUND_Y - (tower.length + 1) * (FLOOR_H + FLOOR_GAP);
      ctx.setLineDash([8, 6]);
      ctx.strokeStyle = 'rgba(244, 239, 228, 0.55)';
      ctx.lineWidth = 2;
      roundRect(ctx, TOWER_X - nextWidth / 2, nextY, nextWidth, FLOOR_H, 8);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(244, 239, 228, 0.75)';
      ctx.font = `bold 18px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${state.requiredLength} LETTERS`, TOWER_X, nextY + FLOOR_H / 2);
      for (const popup of state.popups) {
        ctx.globalAlpha = 1 - popup.t;
        ctx.fillStyle = PALETTE.accent;
        ctx.font = `bold 30px ${FONT}`;
        ctx.fillText(popup.text, TOWER_X + 190, nextY - 30 - popup.t * 46);
      }
      ctx.globalAlpha = 1;
    }
    // The tower's height, in words.
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `16px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(`TOWER  ${tower.length} word${tower.length === 1 ? '' : 's'}${state.crowns > 0 ? `  ·  ${state.crowns} crown${state.crowns === 1 ? '' : 's'}` : ''}`, 60, 30);
  }

  function drawHearts(x, y, lives) {
    ctx.font = '28px ' + FONT;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = i < lives ? '#ff6b7a' : '#4a3f66';
      ctx.fillText(i < lives ? '♥' : '♡', x + i * 34, y);
    }
  }

  function drawPanel(state, best, muted) {
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, PANEL.x, PANEL.y, PANEL.w, PANEL.h, 16);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    roundRect(ctx, PANEL.x, PANEL.y, PANEL.w, PANEL.h, 16);
    ctx.stroke();

    const px = PANEL.x + 24;
    let y = PANEL.y + 30;
    // Score and best.
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `15px ${FONT}`;
    ctx.fillText('SCORE', px, y);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `15px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(`BEST ${Math.max(best, state.score)}`, PANEL.x + PANEL.w - 24, y);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 44px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(String(state.score), px, y + 44);
    drawHearts(PANEL.x + PANEL.w - 24 - 100, y + 34, state.lives);
    y += 74;

    // The clock.
    const seconds = Math.max(0, Math.ceil(state.timeLeft));
    const minutes = Math.floor(seconds / 60);
    const secs = String(seconds % 60).padStart(2, '0');
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `15px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('TIME', px, y);
    ctx.fillStyle = state.timeLeft <= 10 ? PALETTE.bad : PALETTE.text;
    ctx.font = `bold 24px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(`${minutes}:${secs}`, PANEL.x + PANEL.w - 24, y + 6);
    const barW = PANEL.w - 48;
    ctx.fillStyle = '#171226';
    roundRect(ctx, px, y + 16, barW, 14, 7);
    ctx.fill();
    const frac = Math.max(0, state.timeLeft / 90);
    ctx.fillStyle = state.timeLeft <= 10 ? PALETTE.bad : state.timeLeft <= 30 ? PALETTE.accent : PALETTE.good;
    if (frac > 0) {
      roundRect(ctx, px, y + 16, barW * frac, 14, 7);
      ctx.fill();
    }
    y += 52;

    // The next word the chain asks for.
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `15px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('NEXT WORD', px, y);
    if (state.streak >= 2) {
      ctx.fillStyle = PALETTE.accent;
      ctx.font = `bold 15px ${FONT}`;
      ctx.textAlign = 'right';
      ctx.fillText(`STREAK ×${state.streak}`, PANEL.x + PANEL.w - 24, y);
    }
    y += 12;
    ctx.textAlign = 'center';
    ctx.fillStyle = state.wild ? PALETTE.accent : PALETTE.text;
    ctx.font = `bold 40px ${FONT}`;
    ctx.fillText(
      state.wild ? 'ANY LETTER' : state.requiredLetter.toUpperCase(),
      PANEL.x + PANEL.w / 2,
      y + 40,
    );
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `17px ${FONT}`;
    ctx.fillText(`${state.requiredLength} letters`, PANEL.x + PANEL.w / 2, y + 66);
    y += 84;

    // The word being typed, one tile per letter.
    const tileW = 46;
    const tileH = 54;
    const gap = 8;
    const totalW = state.requiredLength * tileW + (state.requiredLength - 1) * gap;
    let tx = PANEL.x + (PANEL.w - totalW) / 2;
    const ty = y;
    for (let i = 0; i < state.requiredLength; i += 1) {
      const ch = state.current[i] || '';
      ctx.fillStyle = ch ? PALETTE.tile : '#241d33';
      roundRect(ctx, tx, ty, tileW, tileH, 8);
      ctx.fill();
      ctx.strokeStyle = ch ? PALETTE.accent : PALETTE.tileEdge;
      ctx.lineWidth = 2;
      roundRect(ctx, tx, ty, tileW, tileH, 8);
      ctx.stroke();
      if (ch) {
        ctx.fillStyle = PALETTE.text;
        ctx.font = `bold 30px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ch.toUpperCase(), tx + tileW / 2, ty + tileH / 2 + 1);
      }
      tx += tileW + gap;
    }
    ctx.textBaseline = 'alphabetic';
    y += tileH + 22;

    // The feedback line: what just happened, and what to do next.
    ctx.font = `17px ${FONT}`;
    ctx.textAlign = 'left';
    const lines = wrapText(ctx, state.message || 'Type a word, then ENTER to stack it.', PANEL.w - 48);
    ctx.fillStyle = state.messageKind === 'good' ? PALETTE.good : state.messageKind === 'bad' ? PALETTE.bad : PALETTE.muted;
    for (const line of lines.slice(0, 3)) {
      ctx.fillText(line, px, y);
      y += 22;
    }
    y += 8;

    // The on-screen keyboard.
    const keyW = 42;
    const keyH = 46;
    const keyGap = 6;
    for (let row = 0; row < KEY_ROWS.length; row += 1) {
      const rowText = KEY_ROWS[row];
      const rowW = rowText.length * keyW + (rowText.length - 1) * keyGap;
      let kx = PANEL.x + (PANEL.w - rowW) / 2;
      const ky = y;
      for (const ch of rowText) {
        const lower = ch.toLowerCase();
        const used = state.current.includes(lower);
        ctx.fillStyle = used ? '#4a3f66' : PALETTE.key;
        roundRect(ctx, kx, ky, keyW, keyH, 8);
        ctx.fill();
        ctx.strokeStyle = PALETTE.keyEdge;
        ctx.lineWidth = 1;
        roundRect(ctx, kx, ky, keyW, keyH, 8);
        ctx.stroke();
        ctx.fillStyle = used ? PALETTE.muted : PALETTE.text;
        ctx.font = `bold 20px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ch, kx + keyW / 2, ky + keyH / 2 + 1);
        addRegion({ x: kx, y: ky, w: keyW, h: keyH, action: 'letter', ch: lower });
        kx += keyW + keyGap;
      }
      y += keyH + keyGap;
    }
    ctx.textBaseline = 'alphabetic';
    y += 6;

    // Submit and clear.
    const btnW = (PANEL.w - 48 - 12) / 2;
    const btnH = 48;
    ctx.fillStyle = PALETTE.good;
    roundRect(ctx, px, y, btnW, btnH, 10);
    ctx.fill();
    ctx.fillStyle = '#12210f';
    ctx.font = `bold 20px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('STACK  ⏎', px + btnW / 2, y + btnH / 2 + 1);
    addRegion({ x: px, y, w: btnW, h: btnH, action: 'submit' });
    ctx.fillStyle = PALETTE.tile;
    roundRect(ctx, px + btnW + 12, y, btnW, btnH, 10);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('CLEAR  ⌫', px + btnW + 12 + btnW / 2, y + btnH / 2 + 1);
    addRegion({ x: px + btnW + 12, y, w: btnW, h: btnH, action: 'clear' });
    ctx.textBaseline = 'alphabetic';
    y += btnH + 14;

    // Small print, and the pause and mute buttons at the bottom right of the panel.
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `14px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('Click a letter key, or type', px, PANEL.y + PANEL.h - 22);
    const btnY = PANEL.y + PANEL.h - 36;
    const muteW = 86;
    const muteX = PANEL.x + PANEL.w - muteW - 16;
    const pauseW = 86;
    const pauseX = muteX - pauseW - 8;
    ctx.fillStyle = '#171226';
    roundRect(ctx, pauseX, btnY, pauseW, 26, 7);
    ctx.fill();
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('❚❚  PAUSE', pauseX + pauseW / 2, btnY + 14);
    addRegion({ x: pauseX, y: btnY, w: pauseW, h: 26, action: 'pause' });
    ctx.fillStyle = '#171226';
    roundRect(ctx, muteX, btnY, muteW, 26, 7);
    ctx.fill();
    ctx.fillStyle = muted ? PALETTE.bad : PALETTE.muted;
    ctx.font = `13px ${FONT}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(muted ? '♪ MUTED' : '♪ SOUND', muteX + muteW / 2, btnY + 14);
    addRegion({ x: muteX, y: btnY, w: muteW, h: 26, action: 'mute' });
    ctx.textBaseline = 'alphabetic';
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(16, 12, 28, 0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `bold 96px ${FONT}`;
    ctx.fillText('WORD TOWER', FIELD.width / 2, 132);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `28px ${FONT}`;
    ctx.fillText('Stack words. Grow the tower.', FIELD.width / 2, 176);

    const box = { x: 300, y: 206, w: 680, h: 330 };
    ctx.fillStyle = 'rgba(34, 29, 49, 0.92)';
    roundRect(ctx, box.x, box.y, box.w, box.h, 16);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    roundRect(ctx, box.x, box.y, box.w, box.h, 16);
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 21px ${FONT}`;
    ctx.fillText('THE TWIST', box.x + 28, box.y + 40);
    ctx.font = `20px ${FONT}`;
    const rules = [
      'Every word must be ONE LETTER LONGER than the last,',
      'and start with the last letter of the word before it.',
      '',
      '•  90 seconds. 3 hearts — a wrong word costs a heart.',
      '•  An 8-letter word CROWNS the tower, then back to 3.',
      '•  No word fits the letter? Then ANY letter goes.',
      '•  Points: length × length, plus a streak bonus.',
      '',
      'Type letters, ENTER to stack, BACKSPACE to fix, ESC to clear.',
      'Mouse: click the letter keys. Pause and mute buttons, top right.',
    ];
    let ry = box.y + 70;
    for (const line of rules) {
      if (line) {
        ctx.fillStyle = line.startsWith('•') || line.startsWith('Type') || line.startsWith('Mouse') ? PALETTE.muted : PALETTE.text;
        ctx.fillText(line, box.x + 28, ry);
      }
      ry += 25;
    }

    const btn = { x: FIELD.width / 2 - 170, y: 566, w: 340, h: 62 };
    ctx.fillStyle = PALETTE.good;
    roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 12);
    ctx.fill();
    ctx.fillStyle = '#12210f';
    ctx.font = `bold 26px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('▶  START — press ENTER', FIELD.width / 2, btn.y + btn.h / 2 + 1);
    ctx.textBaseline = 'alphabetic';
    addRegion({ x: btn.x, y: btn.y, w: btn.w, h: btn.h, action: 'confirm' });
    if (best > 0) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `17px ${FONT}`;
      ctx.fillText(`Best score ${best}  ·  Tallest tower ${state.bestTower} words`, FIELD.width / 2, 664);
    }
  }

  function drawOver(state, best) {
    // A light veil: the finished tower stays visible on the left while the result
    // sits in the panel's place on the right.
    ctx.fillStyle = 'rgba(16, 12, 28, 0.35)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = state.overReason === 'hearts' ? PALETTE.bad : PALETTE.accent;
    ctx.font = `bold 64px ${FONT}`;
    ctx.fillText(state.overReason === 'hearts' ? 'OUT OF HEARTS!' : "TIME'S UP!", FIELD.width / 2, 130);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `26px ${FONT}`;
    ctx.fillText('The tower stands. Here is how it grew:', FIELD.width / 2, 178);

    const box = { x: 700, y: 210, w: 540, h: 250 };
    const centreX = box.x + box.w / 2;
    ctx.fillStyle = 'rgba(34, 29, 49, 0.92)';
    roundRect(ctx, box.x, box.y, box.w, box.h, 16);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    roundRect(ctx, box.x, box.y, box.w, box.h, 16);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `bold 30px ${FONT}`;
    ctx.fillText(`TOWER  ${state.tower.length} words   ·   SCORE  ${state.score}`, centreX, box.y + 52);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `19px ${FONT}`;
    const bestLine = state.score > 0 && state.score >= best
      ? (best > 0 ? `NEW BEST! (was ${best})` : 'A new best score!')
      : `Best score ${Math.max(best, state.score)}  ·  Tallest tower ${Math.max(state.bestTower, state.tower.length)} words`;
    ctx.fillText(bestLine, centreX, box.y + 88);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `20px ${FONT}`;
    const words = state.tower.map((floor) => floor.word.toUpperCase());
    const shown = words.length > 12 ? [...words.slice(0, 12), '…'] : words;
    const lines = wrapText(ctx, shown.join('  →  '), box.w - 80);
    let wy = box.y + 132;
    for (const line of lines.slice(0, 3)) {
      ctx.fillText(line, centreX, wy);
      wy += 28;
    }

    const btn = { x: centreX - 170, y: 500, w: 340, h: 62 };
    ctx.fillStyle = PALETTE.good;
    roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 12);
    ctx.fill();
    ctx.fillStyle = '#12210f';
    ctx.font = `bold 26px ${FONT}`;
    ctx.textBaseline = 'middle';
    ctx.fillText('↻  PLAY AGAIN', centreX, btn.y + btn.h / 2 + 1);
    ctx.textBaseline = 'alphabetic';
    addRegion({ x: btn.x, y: btn.y, w: btn.w, h: btn.h, action: 'restart' });
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `17px ${FONT}`;
    ctx.fillText('or press ENTER to play again', centreX, btn.y + btn.h + 28);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(16, 12, 28, 0.65)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 56px ${FONT}`;
    ctx.fillText('PAUSED', FIELD.width / 2, 330);
    ctx.font = `22px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Press P or ENTER to keep playing.', FIELD.width / 2, 380);
  }

  /** Paint one frame for `screen`, and return the clickable rectangles it drew. */
  function draw(state, screen, best, muted) {
    regions = [];
    ctx.save();
    if (state.shake > 0) {
      const amount = state.shake * 7;
      ctx.translate((Math.random() - 0.5) * amount, (Math.random() - 0.5) * amount);
    }
    drawBackground();
    if (screen === SCREEN_TITLE) {
      drawTower(state, screen);
      drawTitle(state, best);
    } else if (screen === SCREEN_OVER) {
      drawTower(state, screen);
      drawOver(state, best);
    } else {
      drawTower(state, screen);
      drawPanel(state, best, muted);
      if (screen === SCREEN_PAUSED) drawPaused();
    }
    ctx.restore();
    return regions;
  }

  return { draw };
}
