import { computeDecompensation } from './state.js';

const FREQ_E7 = 2637.02;
const FREQ_C9 = 8372.02;
const MAX_TOTAL_GAIN = 0.028;

function configureAudioSession() {
  try {
    if (typeof navigator !== 'undefined' && navigator.audioSession && navigator.audioSession.type !== 'playback') {
      navigator.audioSession.type = 'playback';
    }
  } catch {
    // AudioSession API unavailable or restricted
  }
}

function primeWebKitUnlock(audioCtx) {
  try {
    const buf = audioCtx.createBuffer(1, 1, 22050);
    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    src.connect(audioCtx.destination);
    src.start(0);
  } catch {
    // Ignore if AudioContext cannot schedule buffer yet
  }
}

/**
 * Pure tinnitus master gain curve: gentle whisper on desktop headphones & laptop speakers (0.0018),
 * slightly lifted floor on touch/mobile speakers (0.0035) to clear speaker noise floor, swelling past tipping point.
 */
export function computeTinnitusGain(state) {
  const fatigue = Math.max(0, Math.min(1, state?.fatigue || 0));
  const decomp = computeDecompensation(fatigue);
  const tinnitusScale = Math.max(0, Math.min(2, state?.settings?.tinnitus ?? 1));
  if (state?.muted || state?.compareNormal || tinnitusScale <= 0.005) {
    return 0;
  }
  const isTouch = Boolean(state?.isTouchDevice);
  const rawLevel =
    (isTouch ? 0.0035 : 0.0018) +
    (isTouch ? 0.0045 : 0.0024) * fatigue +
    (isTouch ? 0.018 : 0.0135) * Math.pow(decomp, 1.5);
  return Math.min(MAX_TOTAL_GAIN, rawLevel * tinnitusScale);
}

/**
 * Web Audio API dual-tone tinnitus synthesizer:
 * E7 (2637.02 Hz) panned right; C9 (8372.02 Hz) centered intracranially ("inside head") via slight binaural split.
 */
export function createTinnitusAudio() {
  let ctx = null;
  let masterGain = null;
  let gainE7 = null;
  let gainC9L = null;
  let gainC9R = null;
  let oscE7 = null;
  let oscC9L = null;
  let oscC9R = null;
  let started = false;
  let primed = false;
  let paperNoiseBuf = null;

  function ensurePaperNoiseBuffer() {
    if (paperNoiseBuf || !ctx) return paperNoiseBuf;
    const len = Math.max(1, Math.floor(ctx.sampleRate * 0.11));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Crisp high-passed newsprint texture noise (subtle one-pole difference)
    let prev = 0;
    for (let i = 0; i < len; i += 1) {
      const w = Math.random() * 2 - 1;
      data[i] = (w - prev * 0.65) * 0.7;
      prev = w;
    }
    paperNoiseBuf = buf;
    return paperNoiseBuf;
  }

  function playPaperFlip(direction = 1) {
    if (!started || !ctx || ctx.state !== 'running') return;
    const buf = ensurePaperNoiseBuffer();
    if (!buf) return;
    try {
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = buf;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 1.25;
      filter.frequency.setValueAtTime(direction >= 0 ? 1550 : 2550, now);
      filter.frequency.exponentialRampToValueAtTime(direction >= 0 ? 3100 : 1350, now + 0.095);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0005, now);
      env.gain.linearRampToValueAtTime(0.055, now + 0.018);
      env.gain.exponentialRampToValueAtTime(0.0004, now + 0.105);

      src.connect(filter);
      filter.connect(env);
      env.connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.11);
    } catch {
      // Ignore transient Web Audio scheduling errors
    }
  }

  function playCrtSwitch(direction = 1) {
    if (!started || !ctx || ctx.state !== 'running') return;
    try {
      const now = ctx.currentTime;
      // Subtle 1994 CRT relay click + brief decaying 50 Hz degauss hum
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(direction >= 0 ? 102 : 84, now);
      osc.frequency.exponentialRampToValueAtTime(50, now + 0.16);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0005, now);
      env.gain.linearRampToValueAtTime(0.036, now + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0004, now + 0.17);

      osc.connect(env);
      env.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.18);
    } catch {
      // Ignore transient Web Audio scheduling errors
    }
  }

  function connectPanned(node, panVal) {
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = panVal;
      node.connect(panner);
      panner.connect(masterGain);
    } else {
      node.connect(masterGain);
    }
  }

  function isRunning() {
    return Boolean(started && ctx && ctx.state === 'running');
  }

  function start() {
    configureAudioSession();
    if (started) {
      if (ctx && ctx.state !== 'running') {
        if (!primed) {
          primeWebKitUnlock(ctx);
          primed = true;
        }
        ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = 0;
      masterGain.connect(ctx.destination);

      // E7 strongly right-lateralized
      gainE7 = ctx.createGain();
      gainE7.gain.value = 0.66;
      connectPanned(gainE7, 0.82);

      oscE7 = ctx.createOscillator();
      oscE7.type = 'sine';
      oscE7.frequency.value = FREQ_E7;
      oscE7.connect(gainE7);
      oscE7.start();

      // C9 centered inside head (subtle ±0.15 Hz binaural decorrelation localizes intracranially on headphones)
      gainC9L = ctx.createGain();
      gainC9L.gain.value = 0.17;
      connectPanned(gainC9L, -0.35);

      gainC9R = ctx.createGain();
      gainC9R.gain.value = 0.17;
      connectPanned(gainC9R, 0.35);

      oscC9L = ctx.createOscillator();
      oscC9L.type = 'sine';
      oscC9L.frequency.value = FREQ_C9 - 0.15;
      oscC9L.connect(gainC9L);
      oscC9L.start();

      oscC9R = ctx.createOscillator();
      oscC9R.type = 'sine';
      oscC9R.frequency.value = FREQ_C9 + 0.15;
      oscC9R.connect(gainC9R);
      oscC9R.start();

      primeWebKitUnlock(ctx);
      primed = true;
      if (ctx.state !== 'running') {
        ctx.resume().catch(() => {});
      }
      started = true;
    } catch {
      // AudioContext unavailable or blocked before gesture
    }
  }

  function update(state) {
    if (state?.pendingAudioCue) {
      const cue = state.pendingAudioCue;
      state.pendingAudioCue = null;
      if (!state.muted && (cue === 'page_next' || cue === 'page_prev')) {
        playPaperFlip(cue === 'page_next' ? 1 : -1);
      } else if (!state.muted && (cue === 'crt_next' || cue === 'crt_prev')) {
        playCrtSwitch(cue === 'crt_next' ? 1 : -1);
      }
    }
    if (!started || !ctx || !masterGain || ctx.state !== 'running') return;
    const targetGain = computeTinnitusGain(state);
    masterGain.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.24);
  }

  function dispose() {
    if (!started) return;
    try {
      oscE7?.stop();
      oscC9L?.stop();
      oscC9R?.stop();
      ctx?.close();
    } catch {
      // Ignore cleanup errors on closed AudioContext
    }
    started = false;
    primed = false;
    paperNoiseBuf = null;
    ctx = null;
    masterGain = null;
    gainE7 = null;
    gainC9L = null;
    gainC9R = null;
    oscE7 = null;
    oscC9L = null;
    oscC9R = null;
  }

  return { start, isRunning, playPaperFlip, playCrtSwitch, update, dispose };
}
