// Skyline Flick — synthesized SFX via WebAudio. No external audio files.
//
// Browsers block audio before a user gesture, so the AudioContext is created
// lazily in ensureAudio(), which main.ts calls from pointer/key handlers.
// Mute state persists in localStorage and is honoured before any context
// exists (muted players never spin one up just to stay silent).

const MUTE_KEY = 'skyline-flick-muted-v1';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;
try { muted = localStorage.getItem(MUTE_KEY) === '1'; } catch { /* private mode */ }

export function isMuted(): boolean { return muted; }

/** Create/resume the context. Call from a user-gesture handler. */
export function ensureAudio(): void {
  if (muted) return;
  if (!ctx) {
    const AC = window.AudioContext
      ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return; // very old browser: game stays silent, never crashes
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.connect(ctx.destination);
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(comp);
  }
  if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
}

/** Toggle mute, persist it, return the new state. Plays a blip on unmute. */
export function toggleMute(): boolean {
  muted = !muted;
  try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch { /* ignore */ }
  if (!muted) { ensureAudio(); sfx.uiClick(); }
  return muted;
}

interface ToneOpts {
  freq: number;          // start frequency (Hz)
  endFreq?: number;      // optional slide target
  dur: number;           // seconds
  type?: OscillatorType;
  gain?: number;         // peak gain (pre-master)
  delay?: number;        // seconds from now
}

function tone({ freq, endFreq, dur, type = 'sine', gain = 0.25, delay = 0 }: ToneOpts): void {
  if (muted || !ctx || !master || ctx.state !== 'running') return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (endFreq !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(endFreq, 1), t0 + dur);
  // Short attack, exponential decay — avoids clicks, keeps booth volume sane.
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

/** Filtered noise burst (miss thud / wrong-target buzz body). */
function noise(dur: number, gain: number, cutoff: number, delay = 0): void {
  if (muted || !ctx || !master || ctx.state !== 'running') return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(filter).connect(g).connect(master);
  src.start(t0);
}

// Pentatonic-ish ladder so rising combos sound musical, not shrill.
const COMBO_SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];

export const sfx = {
  /** Target hit; pitch climbs the scale with combo (capped). */
  hit(combo: number): void {
    const step = COMBO_SCALE[Math.min(Math.max(combo - 1, 0), COMBO_SCALE.length - 1)];
    tone({ freq: step, dur: 0.14, type: 'triangle', gain: 0.32 });
    tone({ freq: step * 2, dur: 0.08, type: 'sine', gain: 0.1 });
  },
  /** Combo milestone (every 10): little sparkle arpeggio over the hit. */
  comboMilestone(): void {
    [1046.5, 1318.51, 1567.98].forEach((f, i) =>
      tone({ freq: f, dur: 0.16, type: 'triangle', gain: 0.18, delay: i * 0.055 }));
  },
  /** Clicked empty space / combo broken. */
  miss(): void {
    tone({ freq: 180, endFreq: 90, dur: 0.16, type: 'sine', gain: 0.22 });
    noise(0.08, 0.06, 500);
  },
  /** Flick target expired unhit (combo broken) — soft, it can happen often. */
  expire(): void {
    tone({ freq: 392, endFreq: 262, dur: 0.14, type: 'sine', gain: 0.07 });
  },
  /** Wrong shape/color in Decision (-150). */
  wrong(): void {
    tone({ freq: 220, endFreq: 110, dur: 0.28, type: 'sawtooth', gain: 0.16 });
    tone({ freq: 233, endFreq: 117, dur: 0.28, type: 'square', gain: 0.07 });
    noise(0.15, 0.08, 900);
  },
  /** Decision prompt switched to a new shape+color. */
  promptChange(): void {
    tone({ freq: 740, dur: 0.09, type: 'sine', gain: 0.14 });
    tone({ freq: 1108, dur: 0.11, type: 'sine', gain: 0.14, delay: 0.07 });
  },
  /** Soft tick while dwelling on the comet (throttled by caller). */
  trackTick(): void {
    tone({ freq: 880, dur: 0.05, type: 'sine', gain: 0.05 });
  },
  countdownBeep(final: boolean): void {
    tone({ freq: final ? 1046.5 : 659.25, dur: final ? 0.3 : 0.14, type: 'triangle', gain: 0.26 });
  },
  /** Phase transition sting (Flick / Tracking / Decision). */
  phaseStart(): void {
    [523.25, 783.99, 1046.5].forEach((f, i) =>
      tone({ freq: f, dur: 0.2, type: 'triangle', gain: 0.22, delay: i * 0.08 }));
  },
  /** Results fanfare. */
  results(): void {
    [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) =>
      tone({ freq: f, dur: 0.34, type: 'triangle', gain: 0.24, delay: i * 0.11 }));
    tone({ freq: 261.63, dur: 0.7, type: 'sine', gain: 0.16, delay: 0.44 });
  },
  /** Score saved to the leaderboard. */
  saved(): void {
    [783.99, 1046.5].forEach((f, i) =>
      tone({ freq: f, dur: 0.18, type: 'triangle', gain: 0.2, delay: i * 0.08 }));
  },
  uiClick(): void {
    tone({ freq: 880, dur: 0.07, type: 'sine', gain: 0.15 });
  },
};
