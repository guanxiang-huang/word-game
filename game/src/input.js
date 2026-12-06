// Keyboard and mouse input: keys are read as actions, mouse clicks are matched against
// the rectangles the renderer reported last frame (letter keys, buttons), so a click on a
// drawn key does exactly what pressing that key does.
export const ACTION_LETTER = 'letter';
export const ACTION_BACKSPACE = 'backspace';
export const ACTION_SUBMIT = 'submit';
export const ACTION_CLEAR = 'clear';
export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_RESTART = 'restart';
export const ACTION_MUTE = 'mute';

/** Listen on the window and the canvas; takeActions() drains what happened since last call. */
export function createInput(canvas) {
  const queue = [];
  let regions = [];
  let hover = null;

  function push(action) {
    queue.push(action);
  }

  function onKeyDown(event) {
    if (event.repeat) return;
    const key = event.key;
    if (/^[a-zA-Z]$/.test(key)) {
      push({ type: ACTION_LETTER, ch: key.toLowerCase() });
      event.preventDefault();
    } else if (key === 'Backspace') {
      push({ type: ACTION_BACKSPACE });
      event.preventDefault();
    } else if (key === 'Enter') {
      push({ type: ACTION_SUBMIT });
      event.preventDefault();
    } else if (key === 'Escape') {
      push({ type: ACTION_CLEAR });
      event.preventDefault();
    } else if (key === ' ' || key === 'Spacebar') {
      push({ type: ACTION_CONFIRM });
      event.preventDefault();
    }
    // No letter doubles as a control: in a typing game every letter must type, so
    // pause, mute and restart live on the clickable buttons, not on P, M or R.
  }

  /** Where a click at (x, y) in logical pixels lands, if anywhere clickable. */
  function regionAt(x, y) {
    for (const region of regions) {
      if (x >= region.x && x < region.x + region.w && y >= region.y && y < region.y + region.h) {
        return region;
      }
    }
    return null;
  }

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 720,
    };
  }

  function onMouseMove(event) {
    const point = toLogical(event);
    hover = regionAt(point.x, point.y);
  }

  function onClick(event) {
    const point = toLogical(event);
    const region = regionAt(point.x, point.y);
    if (!region) return;
    if (region.action === ACTION_LETTER) push({ type: ACTION_LETTER, ch: region.ch });
    else push({ type: region.action });
  }

  window.addEventListener('keydown', onKeyDown);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('click', onClick);

  return {
    /** The actions since the last call, oldest first. */
    takeActions() {
      return queue.splice(0, queue.length);
    },
    /** The clickable rectangles the renderer drew this frame. */
    setRegions(next) {
      regions = next;
    },
    /** The region the mouse is over right now, for the hover highlight. */
    hoverRegion() {
      return hover;
    },
  };
}
