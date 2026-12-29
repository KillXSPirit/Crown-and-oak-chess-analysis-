// Preloaded authentic wooden chess piece sound library.
// Sample-accurate trimmed studio audio assets decoded directly to Web Audio AudioBuffers
// for ~1ms onset latency, zero GC stutter on iOS/iPadOS, and clean non-overlapping voice control.

export type ChessSoundType =
  | 'move'
  | 'capture'
  | 'castle'
  | 'check'
  | 'promote'
  | 'checkmate'
  | 'illegal'
  | 'game_start'
  | 'game_end';

export interface SoundConfig {
  enabled: boolean;
  volume: number; // 0..100
}

const SOUND_TYPES: ChessSoundType[] = [
  'move',
  'capture',
  'castle',
  'check',
  'promote',
  'checkmate',
  'illegal',
  'game_start',
  'game_end',
];

const SOUND_ASSET_URLS: Partial<Record<ChessSoundType, string>> = {
  move: '/audio/move.wav',
  capture: '/audio/capture.wav',
  castle: '/audio/castle.wav',
  check: '/audio/check.wav',
  promote: '/audio/promote.wav',
  checkmate: '/audio/checkmate.wav',
  illegal: '/audio/illegal.wav',
  game_start: '/audio/game-start.wav',
  game_end: '/audio/game-end.wav',
};

const CORE_BOARD_SOUNDS: ChessSoundType[] = [
  'move',
  'capture',
  'castle',
  'check',
  'promote',
  'checkmate',
  'illegal',
  'game_start',
  'game_end',
];

let audioCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let preloadedBuffers = new Map<ChessSoundType, AudioBuffer>();
let rawBytesCache = new Map<ChessSoundType, ArrayBuffer>();
let rawFetchPromises = new Map<ChessSoundType, Promise<ArrayBuffer | null>>();
let bufferDecodePromises = new Map<ChessSoundType, Promise<AudioBuffer | null>>();
let preloadPromise: Promise<void> | null = null;
let activeVoices: Array<{ src: AudioBufferSourceNode; gain: GainNode }> = [];
let activeCutsceneVoices: Array<{ src: AudioBufferSourceNode; gain: GainNode }> = [];
let cutscenePlaySeq = 0;
let unlocked = false;

let config: SoundConfig = {
  enabled: true,
  volume: 85,
};

export function clampSoundVolume(volume: number): number {
  if (!Number.isFinite(volume)) return 85;
  return Math.max(0, Math.min(100, Math.round(volume)));
}

export function setSoundConfig(next: Partial<SoundConfig>): void {
  if (typeof next.enabled === 'boolean') {
    config.enabled = next.enabled;
  }
  if (typeof next.volume === 'number') {
    config.volume = clampSoundVolume(next.volume);
  }
  if (masterGain && audioCtx) {
    const target = config.enabled ? config.volume / 100 : 0;
    try {
      masterGain.gain.setTargetAtTime(target, audioCtx.currentTime, 0.008);
    } catch {
      masterGain.gain.value = target;
    }
  }
}

export function getSoundConfig(): SoundConfig {
  return { ...config };
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx({ latencyHint: 'interactive' });
    masterGain = audioCtx.createGain();
    masterGain.gain.value = config.enabled ? config.volume / 100 : 0;
    masterGain.connect(audioCtx.destination);
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function createNoiseBuffer(ctx: BaseAudioContext, durationSec: number): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // Deterministic PRNG so every preloaded transient sounds identical and balanced
  let seed = 0x51a7f31;
  for (let i = 0; i < length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    data[i] = (seed / 0xffffffff) * 2 - 1;
  }
  return buffer;
}

function scheduleTap(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noiseBuf: AudioBuffer,
  time: number,
  opts: {
    volume: number;
    clickFreq: number;
    clickQ: number;
    clickVolume: number;
    clickDecay: number;
    bodyStartFreq: number;
    bodyEndFreq: number;
    bodyDecay: number;
    bodyVolume: number;
  }
): void {
  // Dry damped wood click + stationary hardwood body (no pitch-sweeping synth chirp)
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuf;

  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(opts.clickFreq, time);
  bp.Q.setValueAtTime(opts.clickQ, time);

  const nGain = ctx.createGain();
  nGain.gain.setValueAtTime(0.0001, time);
  nGain.gain.linearRampToValueAtTime(opts.clickVolume * opts.volume, time + 0.001);
  nGain.gain.exponentialRampToValueAtTime(0.0001, time + opts.clickDecay);

  noise.connect(bp);
  bp.connect(nGain);
  nGain.connect(dest);
  noise.start(time);
  noise.stop(time + opts.clickDecay + 0.008);

  const body = ctx.createOscillator();
  body.type = 'sine';
  body.frequency.setValueAtTime(Math.min(240, opts.bodyEndFreq), time);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(420, time);

  const bGain = ctx.createGain();
  bGain.gain.setValueAtTime(0.0001, time);
  bGain.gain.linearRampToValueAtTime(opts.bodyVolume * 0.45 * opts.volume, time + 0.0012);
  bGain.gain.exponentialRampToValueAtTime(0.0001, time + Math.min(0.026, opts.bodyDecay));

  body.connect(lp);
  lp.connect(bGain);
  bGain.connect(dest);
  body.start(time);
  body.stop(time + Math.min(0.028, opts.bodyDecay) + 0.006);
}

function scheduleTone(
  ctx: BaseAudioContext,
  dest: AudioNode,
  time: number,
  freq: number,
  volume: number,
  duration: number
): void {
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, time);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.linearRampToValueAtTime(volume, time + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

  osc.connect(gain);
  gain.connect(dest);
  osc.start(time);
  osc.stop(time + duration + 0.02);
}

function createSaturationCurve(drive: number): Float32Array<ArrayBuffer> {
  const samples = 256;
  const buf = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buf);
  const k = Math.max(1, drive);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
  }
  return curve;
}

/** Synthesizes classic Memphis 808-style cowbell melody voice */
function schedulePhonkCowbell(
  ctx: BaseAudioContext,
  dest: AudioNode,
  time: number,
  pitchMult: number,
  volume: number,
  duration = 0.21
): void {
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  osc1.type = 'square';
  osc2.type = 'square';
  osc1.frequency.setValueAtTime(540 * pitchMult, time);
  osc2.frequency.setValueAtTime(800 * pitchMult, time);

  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(1150 * Math.min(1.5, pitchMult), time);
  bp.Q.setValueAtTime(2.6, time);

  const shaper = ctx.createWaveShaper();
  shaper.curve = createSaturationCurve(18);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.linearRampToValueAtTime(volume, time + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

  osc1.connect(bp);
  osc2.connect(bp);
  bp.connect(shaper);
  shaper.connect(gain);
  gain.connect(dest);

  osc1.start(time);
  osc2.start(time);
  osc1.stop(time + duration + 0.02);
  osc2.stop(time + duration + 0.02);
}

/** Heavy saturated Phonk 808 sub-bass kick + drop */
function schedulePhonk808(
  ctx: BaseAudioContext,
  dest: AudioNode,
  time: number,
  freq: number,
  volume: number,
  duration = 0.44
): void {
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(Math.max(120, freq * 2.8), time);
  osc.frequency.exponentialRampToValueAtTime(freq, time + 0.055);
  osc.frequency.exponentialRampToValueAtTime(Math.max(28, freq * 0.72), time + duration);

  const shaper = ctx.createWaveShaper();
  shaper.curve = createSaturationCurve(28);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(340, time);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.linearRampToValueAtTime(volume, time + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

  osc.connect(shaper);
  shaper.connect(lp);
  lp.connect(gain);
  gain.connect(dest);
  osc.start(time);
  osc.stop(time + duration + 0.03);
}

function schedulePhonkSnare(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noiseBuf: AudioBuffer,
  time: number,
  volume: number
): void {
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuf;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(950, time);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, time);
  g.gain.linearRampToValueAtTime(volume, time + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0001, time + 0.12);
  noise.connect(hp);
  hp.connect(g);
  g.connect(dest);
  noise.start(time);
  noise.stop(time + 0.14);
}

function renderSoundGraph(
  ctx: BaseAudioContext,
  dest: AudioNode,
  type: ChessSoundType,
  noiseBuf: AudioBuffer,
  now: number
): void {
  switch (type) {
    case 'move':
      scheduleTap(ctx, dest, noiseBuf, now, {
        volume: 0.78,
        clickFreq: 1780,
        clickQ: 2.3,
        clickVolume: 0.7,
        clickDecay: 0.024,
        bodyStartFreq: 425,
        bodyEndFreq: 168,
        bodyDecay: 0.04,
        bodyVolume: 0.58,
      });
      break;

    case 'capture':
      scheduleTap(ctx, dest, noiseBuf, now, {
        volume: 0.9,
        clickFreq: 2500,
        clickQ: 1.5,
        clickVolume: 0.92,
        clickDecay: 0.034,
        bodyStartFreq: 650,
        bodyEndFreq: 185,
        bodyDecay: 0.05,
        bodyVolume: 0.68,
      });
      scheduleTap(ctx, dest, noiseBuf, now + 0.022, {
        volume: 0.54,
        clickFreq: 1220,
        clickQ: 2.1,
        clickVolume: 0.48,
        clickDecay: 0.026,
        bodyStartFreq: 315,
        bodyEndFreq: 132,
        bodyDecay: 0.036,
        bodyVolume: 0.42,
      });
      break;

    case 'castle':
      scheduleTap(ctx, dest, noiseBuf, now, {
        volume: 0.74,
        clickFreq: 1680,
        clickQ: 2.2,
        clickVolume: 0.65,
        clickDecay: 0.024,
        bodyStartFreq: 400,
        bodyEndFreq: 160,
        bodyDecay: 0.038,
        bodyVolume: 0.54,
      });
      scheduleTap(ctx, dest, noiseBuf, now + 0.095, {
        volume: 0.68,
        clickFreq: 1940,
        clickQ: 2.2,
        clickVolume: 0.62,
        clickDecay: 0.024,
        bodyStartFreq: 460,
        bodyEndFreq: 182,
        bodyDecay: 0.038,
        bodyVolume: 0.52,
      });
      break;

    case 'check':
      scheduleTap(ctx, dest, noiseBuf, now, {
        volume: 0.85,
        clickFreq: 2180,
        clickQ: 1.8,
        clickVolume: 0.82,
        clickDecay: 0.032,
        bodyStartFreq: 560,
        bodyEndFreq: 210,
        bodyDecay: 0.046,
        bodyVolume: 0.62,
      });
      scheduleTone(ctx, dest, now + 0.01, 1080, 0.14, 0.14);
      scheduleTap(ctx, dest, noiseBuf, now + 0.055, {
        volume: 0.55,
        clickFreq: 2820,
        clickQ: 2.6,
        clickVolume: 0.5,
        clickDecay: 0.028,
        bodyStartFreq: 760,
        bodyEndFreq: 360,
        bodyDecay: 0.052,
        bodyVolume: 0.36,
      });
      break;

    case 'promote':
      scheduleTap(ctx, dest, noiseBuf, now, {
        volume: 0.76,
        clickFreq: 1920,
        clickQ: 2.0,
        clickVolume: 0.68,
        clickDecay: 0.026,
        bodyStartFreq: 465,
        bodyEndFreq: 190,
        bodyDecay: 0.04,
        bodyVolume: 0.54,
      });
      scheduleTone(ctx, dest, now + 0.02, 587.33, 0.15, 0.22);
      scheduleTone(ctx, dest, now + 0.09, 880, 0.17, 0.32);
      break;

    case 'checkmate':
      scheduleTap(ctx, dest, noiseBuf, now, {
        volume: 0.92,
        clickFreq: 2350,
        clickQ: 1.6,
        clickVolume: 0.88,
        clickDecay: 0.036,
        bodyStartFreq: 520,
        bodyEndFreq: 165,
        bodyDecay: 0.058,
        bodyVolume: 0.7,
      });
      [523.25, 659.25, 783.99].forEach((freq, idx) => {
        scheduleTone(ctx, dest, now + 0.045 + idx * 0.055, freq, 0.15, 0.52);
      });
      break;

    case 'game_start':
      // Warm gentle ascending two-note wooden chime signaling a fresh board
      scheduleTone(ctx, dest, now, 392.0, 0.11, 0.22);
      scheduleTone(ctx, dest, now + 0.08, 523.25, 0.13, 0.28);
      break;

    case 'game_end':
      // Calm neutral closing cadence (draw / stalemate)
      scheduleTone(ctx, dest, now, 440.0, 0.11, 0.24);
      scheduleTone(ctx, dest, now + 0.09, 349.23, 0.12, 0.34);
      break;

    case 'illegal':
      scheduleTap(ctx, dest, noiseBuf, now, {
        volume: 0.38,
        clickFreq: 520,
        clickQ: 1.5,
        clickVolume: 0.34,
        clickDecay: 0.028,
        bodyStartFreq: 165,
        bodyEndFreq: 95,
        bodyDecay: 0.048,
        bodyVolume: 0.45,
      });
      break;
  }
}

const SOUND_DURATION_SEC: Record<ChessSoundType, number> = {
  move: 0.12,
  capture: 0.16,
  castle: 0.22,
  check: 0.28,
  promote: 0.48,
  checkmate: 0.72,
  illegal: 0.12,
  game_start: 0.42,
  game_end: 0.5,
};

function fetchSoundAssetBytes(type: ChessSoundType): Promise<ArrayBuffer | null> {
  const url = SOUND_ASSET_URLS[type];
  if (!url || typeof window === 'undefined' || typeof fetch === 'undefined') {
    return Promise.resolve(null);
  }
  const cached = rawBytesCache.get(type);
  if (cached) return Promise.resolve(cached);

  const pending = rawFetchPromises.get(type);
  if (pending) return pending;

  const job = fetch(url)
    .then(async (res) => {
      if (!res.ok) return null;
      const buf = await res.arrayBuffer();
      rawBytesCache.set(type, buf);
      return buf;
    })
    .catch(() => null)
    .finally(() => {
      rawFetchPromises.delete(type);
    });

  rawFetchPromises.set(type, job);
  return job;
}

if (typeof window !== 'undefined' && typeof fetch !== 'undefined') {
  for (const type of CORE_BOARD_SOUNDS) {
    void fetchSoundAssetBytes(type);
  }
}

async function decodeSoundAsset(type: ChessSoundType): Promise<AudioBuffer | null> {
  const cached = preloadedBuffers.get(type);
  if (cached) return cached;

  const pending = bufferDecodePromises.get(type);
  if (pending) return pending;

  const job = (async () => {
    try {
      const arrayBuf = await fetchSoundAssetBytes(type);
      if (!arrayBuf) return null;
      const ctx = getAudioContext();
      if (ctx) {
        const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
        preloadedBuffers.set(type, decoded);
        return decoded;
      }
      const OfflineCtx =
        window.OfflineAudioContext ||
        (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
          .webkitOfflineAudioContext;
      if (!OfflineCtx) return null;
      const tmp = new OfflineCtx(1, 1, 44100);
      const decoded = await tmp.decodeAudioData(arrayBuf.slice(0));
      preloadedBuffers.set(type, decoded);
      return decoded;
    } catch {
      return null;
    } finally {
      bufferDecodePromises.delete(type);
    }
  })();

  bufferDecodePromises.set(type, job);
  return job;
}

async function preloadSoundBuffers(): Promise<void> {
  if (typeof window === 'undefined') return;
  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;

  const sampleRate = 44100;
  // Only decode compact core board SFX on first interaction — Phonk MP3 tracks decode
  // lazily on demand so mobile devices avoid a multi-second CPU/RAM spike on first tap.
  await Promise.all(
    CORE_BOARD_SOUNDS.map(async (type) => {
      if (preloadedBuffers.has(type)) return;
      if (SOUND_ASSET_URLS[type]) {
        const realBuf = await decodeSoundAsset(type);
        if (realBuf) {
          preloadedBuffers.set(type, realBuf);
          return;
        }
      }
      if (!OfflineCtx) return;
      try {
        const frames = Math.ceil(SOUND_DURATION_SEC[type] * sampleRate);
        const offline = new OfflineCtx(1, frames, sampleRate);
        const noise = createNoiseBuffer(offline, 0.16);
        renderSoundGraph(offline, offline.destination, type, noise, 0);
        const rendered = await offline.startRendering();
        preloadedBuffers.set(type, rendered);
      } catch {
        // Fallback to live scheduling if offline render fails on an older browser
      }
    })
  );
}

/**
 * Unlocks Web Audio and preloads all sound buffers on the first user gesture
 * for true ~1ms latency on iPad, iPhone, and desktop browsers.
 */
export function unlockAudioEngine(): () => void {
  if (typeof window === 'undefined' || unlocked) {
    return () => {};
  }

  const performUnlock = () => {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    try {
      const silent = ctx.createBuffer(1, 1, ctx.sampleRate);
      const src = ctx.createBufferSource();
      src.buffer = silent;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // ignore
    }
    if (!preloadPromise) {
      preloadPromise = preloadSoundBuffers();
    }
    unlocked = true;
    cleanup();
  };

  const cleanup = () => {
    window.removeEventListener('pointerdown', performUnlock, true);
    window.removeEventListener('keydown', performUnlock, true);
    window.removeEventListener('touchend', performUnlock, true);
  };

  window.addEventListener('pointerdown', performUnlock, true);
  window.addEventListener('keydown', performUnlock, true);
  window.addEventListener('touchend', performUnlock, true);
  return cleanup;
}

function stopActiveVoices(): void {
  if (activeVoices.length === 0) return;
  const list = activeVoices;
  activeVoices = [];
  for (const voice of list) {
    try {
      const ctx = audioCtx;
      if (ctx) {
        const t = ctx.currentTime;
        voice.gain.gain.cancelScheduledValues(t);
        voice.gain.gain.setValueAtTime(voice.gain.gain.value, t);
        voice.gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.012);
        voice.src.stop(t + 0.018);
      } else {
        voice.src.stop();
      }
    } catch {
      // already stopped
    }
  }
}

export function stopCutsceneAudio(): void {
  cutscenePlaySeq += 1;
  if (activeCutsceneVoices.length === 0) return;
  const list = activeCutsceneVoices;
  activeCutsceneVoices = [];
  for (const voice of list) {
    try {
      const ctx = audioCtx;
      if (ctx) {
        const t = ctx.currentTime;
        voice.gain.gain.cancelScheduledValues(t);
        voice.gain.gain.setValueAtTime(Math.max(0.0001, voice.gain.gain.value), t);
        voice.gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
        voice.src.stop(t + 0.09);
      } else {
        voice.src.stop();
      }
    } catch {
      // already stopped
    }
  }
}

function startBufferVoice(
  ctx: AudioContext,
  dest: AudioNode,
  buffer: AudioBuffer,
  type: ChessSoundType,
  isCutsceneVoice: boolean,
  force: boolean
): void {
  const now = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  if (type === 'move' || type === 'capture') {
    src.playbackRate.value = 0.985 + Math.random() * 0.03;
  }

  const vGain = ctx.createGain();
  const baseVol = force ? Math.max(0.45, config.volume / 100) : 1;
  vGain.gain.setValueAtTime(baseVol, now);
  src.connect(vGain);
  vGain.connect(dest);

  const voice = { src, gain: vGain };
  if (isCutsceneVoice) {
    activeCutsceneVoices.push(voice);
  } else {
    activeVoices.push(voice);
  }
  src.onended = () => {
    activeVoices = activeVoices.filter((v) => v !== voice);
    activeCutsceneVoices = activeCutsceneVoices.filter((v) => v !== voice);
    try {
      src.disconnect();
      vGain.disconnect();
    } catch {
      // ignore
    }
  };
  src.start(now);
}

let lastPlayMs = 0;
let lastPlayType = '';

export function playChessSound(type: ChessSoundType, force = false): void {
  if (!force && (!config.enabled || config.volume <= 0)) return;

  const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (!force && nowMs - lastPlayMs < 65 && lastPlayType === type) {
    return;
  }
  lastPlayMs = nowMs;
  lastPlayType = type;

  const ctx = getAudioContext();
  if (!ctx || !masterGain) return;

  const isCutsceneVoice = false;
  if (type !== 'game_start') {
    stopActiveVoices();
  }

  const dest = force ? ctx.destination : masterGain;
  const now = ctx.currentTime;
  const buffer = preloadedBuffers.get(type);

  if (buffer) {
    startBufferVoice(ctx, dest, buffer, type, isCutsceneVoice, force);
    return;
  }

  if (SOUND_ASSET_URLS[type]) {
    const seq = isCutsceneVoice ? cutscenePlaySeq : -1;
    void decodeSoundAsset(type).then((realBuf) => {
      if (realBuf) {
        preloadedBuffers.set(type, realBuf);
        if (!isCutsceneVoice || seq === cutscenePlaySeq) {
          startBufferVoice(ctx, dest, realBuf, type, isCutsceneVoice, force);
        }
        return;
      }
      if (!isCutsceneVoice || seq === cutscenePlaySeq) {
        const liveGain = ctx.createGain();
        liveGain.gain.setValueAtTime(force ? Math.max(0.45, config.volume / 100) : 1, ctx.currentTime);
        liveGain.connect(dest);
        const noise = createNoiseBuffer(ctx, 0.16);
        renderSoundGraph(ctx, liveGain, type, noise, ctx.currentTime);
      }
    });
    if (!preloadPromise) {
      preloadPromise = preloadSoundBuffers();
    }
    return;
  }

  // Live fallback while offline buffers finish rendering
  const liveGain = ctx.createGain();
  liveGain.gain.setValueAtTime(force ? Math.max(0.4, config.volume / 100) : 1, now);
  liveGain.connect(dest);
  const noise = createNoiseBuffer(ctx, 0.16);
  renderSoundGraph(ctx, liveGain, type, noise, now);
  if (!preloadPromise) {
    preloadPromise = preloadSoundBuffers();
  }
}

export function disposeAudioEngine(): void {
  stopActiveVoices();
  stopCutsceneAudio();
  preloadedBuffers.clear();
  rawBytesCache.clear();
  rawFetchPromises.clear();
  bufferDecodePromises.clear();
  preloadPromise = null;
  if (audioCtx) {
    audioCtx.close().catch(() => {});
    audioCtx = null;
    masterGain = null;
  }
  unlocked = false;
}
