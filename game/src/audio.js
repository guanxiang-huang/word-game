// Word Tower's sounds, all synthesized with WebAudio: no audio files, no network.
// The context is created on the first gesture (a key press or a click), which is when
// browsers allow sound; before that every call is a silent no-op.
export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') void context.resume();
      return context;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      context = null;
    }
    return context;
  }

  /** One short note: frequency, seconds from now, length, shape, and loudness. */
  function note(frequency, when, length, shape, gainValue) {
    const ctx = ensure();
    if (!ctx || muted) return;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = shape;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0, ctx.currentTime + when);
    gain.gain.linearRampToValueAtTime(gainValue, ctx.currentTime + when + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + length);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(ctx.currentTime + when);
    oscillator.stop(ctx.currentTime + when + length + 0.05);
  }

  return {
    /** Call from any gesture so the browser unlocks sound. */
    unlock() {
      ensure();
    },
    good() {
      note(659, 0, 0.12, 'sine', 0.16);
      note(880, 0.09, 0.18, 'sine', 0.16);
    },
    crown() {
      note(523, 0, 0.12, 'triangle', 0.16);
      note(659, 0.1, 0.12, 'triangle', 0.16);
      note(784, 0.2, 0.2, 'triangle', 0.16);
      note(1047, 0.3, 0.28, 'triangle', 0.16);
    },
    bad() {
      note(160, 0, 0.22, 'square', 0.08);
      note(110, 0.05, 0.25, 'square', 0.08);
    },
    tick() {
      note(1200, 0, 0.05, 'sine', 0.07);
    },
    key() {
      note(440, 0, 0.04, 'sine', 0.05);
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
  };
}
