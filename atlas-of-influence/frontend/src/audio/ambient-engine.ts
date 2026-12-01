import type { AmbientMix } from './environment';
import { createMusicLayer, type MusicStatus } from './music-layer';
import type { AudioPreferences } from './preferences';

export type AmbientRecordingGroup = 'gulls' | 'birds';
type ContinuousLayer = 'wind' | 'ocean' | 'surf' | 'foliage';
type RecordingState = 'missing' | 'loading' | 'ready' | 'failed';

export interface AmbientEngineOptions {
  /** Already loaded local bytes. This module never fetches or synthesizes bird calls. */
  recordings?: Partial<Record<AmbientRecordingGroup, ArrayBuffer[]>>;
  music?: ArrayBuffer;
  preferences?: AudioPreferences;
  onPreferencesChange?: (preferences: AudioPreferences) => void;
  contextFactory?: () => AudioContext;
  seed?: number;
}

export interface AmbientEngineStatus {
  contextState: AudioContextState | 'uninitialized';
  activated: boolean;
  disposed: boolean;
  activeVoices: number;
  loopCount: number;
  muted: boolean;
  volume: number;
  hidden: boolean;
  needsGesture: boolean;
  recordings: Record<AmbientRecordingGroup, RecordingState>;
  unavailableRecordings: AmbientRecordingGroup[];
  recordingErrors: Partial<Record<AmbientRecordingGroup, string>>;
  music: MusicStatus;
  error: string | null;
}

export interface AmbientEngine {
  /** Call from a player gesture. Failure is reported in getStatus(), without rejecting. */
  activate(): Promise<void>;
  setMix(mix: AmbientMix): void;
  setVolume(volume: number): void;
  setMuted(muted: boolean): void;
  setMusicVolume(volume: number): void;
  setMusicMuted(muted: boolean): void;
  setHidden(hidden: boolean): void;
  getStatus(): AmbientEngineStatus;
  dispose(): Promise<void>;
}

const continuousLayers: ContinuousLayer[] = ['wind', 'ocean', 'surf', 'foliage'];
const recordingGroups: AmbientRecordingGroup[] = ['gulls', 'birds'];
const silentMix: AmbientMix = { wind: 0, ocean: 0, surf: 0, foliage: 0, gulls: 0, birds: 0, night: 0 };
const layerSettings = {
  wind: { seconds: 17.3, highpass: 110, lowpass: 1450, gain: .30, period: 19 },
  ocean: { seconds: 23.9, highpass: 35, lowpass: 650, gain: .38, period: 13 },
  surf: { seconds: 29.7, highpass: 180, lowpass: 3400, gain: .36, period: 9 },
  foliage: { seconds: 19.1, highpass: 1250, lowpass: 6200, gain: .14, period: 7 },
} satisfies Record<ContinuousLayer, { seconds: number; highpass: number; lowpass: number;
  gain: number; period: number }>;

function unit(value: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** Four noise beds, with independent lengths and continuously drifting envelopes. */
function makeNoise(context: AudioContext, layer: ContinuousLayer, random: () => number): AudioBuffer {
  const channels = layer === 'wind' || layer === 'ocean' ? 2 : 1;
  const buffer = context.createBuffer(channels, Math.ceil(context.sampleRate * layerSettings[layer].seconds),
    context.sampleRate);
  for (let channel = 0; channel < channels; channel++) {
    // Independent wind/sea channels give the distant landscape a broad stereo field.
    const data = buffer.getChannelData(channel);
    let brown = 0;
    let pink = 0;
    for (let index = 0; index < data.length; index++) {
      const white = random() * 2 - 1;
      brown = (brown + white * .025) / 1.025;
      pink = .97 * pink + .03 * white;
      data[index] = layer === 'ocean' ? brown * 3.4
        : layer === 'wind' ? brown * 1.8 + pink * 1.1 + white * .09
          : layer === 'surf' ? pink * 2 + white * .19 : white * .55;
    }
    // Join the tail to the existing head: no abrupt buffer wrap or periodic silence.
    const overlap = Math.min(Math.floor(context.sampleRate * .12), Math.floor(data.length / 8));
    for (let index = 0; index < overlap; index++) {
      const blend = (index + 1) / overlap;
      const tail = data.length - overlap + index;
      data[tail] = data[tail] * (1 - blend) + data[0] * blend;
    }
  }
  return buffer;
}

interface Loop {
  layer: ContinuousLayer;
  source: AudioBufferSourceNode;
  lowpass: BiquadFilterNode;
  level: GainNode;
  envelope: GainNode;
  pan: StereoPannerNode;
  phase: number;
}

interface Voice {
  source: AudioBufferSourceNode;
  nodes: AudioNode[];
}

/** Browser-only mixer. It owns no DOM listeners, geography, network, or game time. */
export function createAmbientEngine(options: AmbientEngineOptions = {}): AmbientEngine {
  const random = seededRandom(options.seed ?? 713029);
  const nodes = new Set<AudioNode>();
  const loops: Loop[] = [];
  const voices = new Set<Voice>();
  const buffers: Record<AmbientRecordingGroup, AudioBuffer[]> = { gulls: [], birds: [] };
  const recordingState: Record<AmbientRecordingGroup, RecordingState> = { gulls: 'missing', birds: 'missing' };
  const recordingErrors: Partial<Record<AmbientRecordingGroup, string>> = {};
  const nextCall: Record<AmbientRecordingGroup, number> = { gulls: 0, birds: 0 };
  const recordingLevels: Partial<Record<AmbientRecordingGroup, GainNode>> = {};
  let context: AudioContext | null = null;
  let master: GainNode | null = null;
  let mix: AmbientMix = { ...silentMix };
  let volume = unit(options.preferences?.volume ?? .7);
  let muted = options.preferences?.muted ?? false;
  let musicVolume = unit(options.preferences?.musicVolume ?? .18);
  let musicMuted = options.preferences?.musicMuted ?? false;
  let music: ReturnType<typeof createMusicLayer> | null = null;
  let hidden = false;
  let activated = false;
  let disposed = false;
  let needsGesture = false;
  let initializationFailed = false;
  let error: string | null = null;
  let revision = 0;
  let transition: Promise<void> | null = null;
  let activation: Promise<void> | null = null;
  let disposal: Promise<void> | null = null;
  let closingContext: AudioContext | null = null;
  let closeOperation: Promise<boolean> | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let fadeTimer: ReturnType<typeof setTimeout> | null = null;
  let finishFade: (() => void) | null = null;

  const track = <T extends AudioNode>(node: T): T => { nodes.add(node); return node; };
  const shouldRun = () => activated && !disposed && !hidden && !muted && volume > 0 && !needsGesture;
  const savePreferences = () => options.onPreferencesChange?.({ volume, muted, musicVolume, musicMuted });

  function closeAudioContext(audioContext: AudioContext): Promise<boolean> {
    if (closingContext === audioContext && closeOperation) return closeOperation;
    closingContext = audioContext;
    closeOperation = (async () => {
      try {
        if (audioContext.state !== 'closed') await audioContext.close();
        return true;
      } catch (cause) { error = message(cause); return false; }
    })();
    return closeOperation;
  }

  function smooth(param: AudioParam, target: number, seconds: number): void {
    if (!context) return;
    const now = context.currentTime;
    // Retarget from the rendered value, even when rapid camera changes interrupt a fade.
    if (typeof param.cancelAndHoldAtTime === 'function') param.cancelAndHoldAtTime(now);
    else {
      param.cancelScheduledValues(now);
      param.setValueAtTime(param.value, now);
    }
    param.setTargetAtTime(target, now, seconds);
  }

  function removeVoice(voice: Voice, stop: boolean): void {
    if (!voices.delete(voice)) return;
    voice.source.onended = null;
    if (stop) {
      try { voice.source.stop(); } catch { /* A source may already have ended in the audio thread. */ }
    }
    for (const node of voice.nodes) { node.disconnect(); nodes.delete(node); }
  }

  function pauseScheduler(stopVoices = true): void {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    if (stopVoices) for (const voice of [...voices]) removeVoice(voice, true);
    nextCall.gulls = 0;
    nextCall.birds = 0;
  }

  function cancelFade(): void {
    if (fadeTimer !== null) clearTimeout(fadeTimer);
    fadeTimer = null;
    finishFade?.();
    finishFade = null;
  }

  function fadeBeforeSuspend(): Promise<void> {
    return new Promise((resolve) => {
      finishFade = resolve;
      // Let the audio thread render the fade before freezing its clock (~52 dB down).
      fadeTimer = setTimeout(() => { fadeTimer = null; finishFade = null; resolve(); }, 90);
    });
  }

  function applyLevels(): void {
    if (!context || disposed) return;
    for (const loop of loops) smooth(loop.level.gain, mix[loop.layer] * layerSettings[loop.layer].gain, 1.15);
    for (const group of recordingGroups) {
      const level = recordingLevels[group];
      if (level) smooth(level.gain, mix[group] * (group === 'birds' ? 1 - .8 * mix.night : 1), .9);
    }
    if (master) smooth(master.gain, shouldRun() ? volume : 0, shouldRun() ? .08 : .015);
  }

  async function decodeRecordings(audioContext: AudioContext): Promise<void> {
    await Promise.all(recordingGroups.map(async (group) => {
      const bytes = options.recordings?.[group]?.slice(0, 4) ?? [];
      if (!bytes.length) return;
      recordingState[group] = 'loading';
      const results = await Promise.allSettled(bytes.map(async (data) => audioContext.decodeAudioData(data.slice(0))));
      if (disposed || context !== audioContext) return;
      buffers[group] = results.flatMap((result) => result.status === 'fulfilled' && result.value.duration > 0
        ? [result.value] : []);
      recordingState[group] = buffers[group].length ? 'ready' : 'failed';
      const failures = results.filter((result) => result.status === 'rejected');
      if (failures.length) recordingErrors[group] = `${failures.length} recording(s) could not be decoded`;
      if (!buffers[group].length && !failures.length) recordingErrors[group] = 'Recordings contain no audio';
    }));
  }

  function initialize(audioContext: AudioContext): void {
    master = track(audioContext.createGain());
    master.gain.value = 0;
    const limiter = track(audioContext.createDynamicsCompressor());
    limiter.threshold.value = -14;
    limiter.knee.value = 18;
    limiter.ratio.value = 6;
    limiter.attack.value = .008;
    limiter.release.value = .4;
    master.connect(limiter);
    limiter.connect(audioContext.destination);
    for (const layer of continuousLayers) {
      const source = track(audioContext.createBufferSource());
      source.buffer = makeNoise(audioContext, layer, random);
      source.loop = true;
      source.playbackRate.value = .97 + random() * .06;
      const highpass = track(audioContext.createBiquadFilter());
      highpass.type = 'highpass';
      highpass.frequency.value = layerSettings[layer].highpass;
      highpass.Q.value = .45;
      const lowpass = track(audioContext.createBiquadFilter());
      lowpass.type = 'lowpass';
      lowpass.frequency.value = layerSettings[layer].lowpass;
      lowpass.Q.value = .45;
      const envelope = track(audioContext.createGain());
      envelope.gain.value = .55;
      const level = track(audioContext.createGain());
      level.gain.value = 0;
      const pan = track(audioContext.createStereoPanner());
      pan.pan.value = 0;
      source.connect(highpass).connect(lowpass).connect(envelope).connect(level).connect(pan).connect(master);
      loops.push({ layer, source, lowpass, envelope, level, pan, phase: random() * Math.PI * 2 });
    }
    for (const group of recordingGroups) {
      const level = track(audioContext.createGain());
      level.gain.value = 0;
      level.connect(master);
      recordingLevels[group] = level;
    }
    for (const loop of loops) loop.source.start(0, random() * loop.source.buffer!.duration);
    void decodeRecordings(audioContext);
    if (options.music) music = createMusicLayer(audioContext, master, options.music, musicVolume, musicMuted);
    applyLevels();
  }

  function playRecording(group: AmbientRecordingGroup): void {
    if (!context || !master || !shouldRun() || voices.size >= 2 || !buffers[group].length) return;
    const source = track(context.createBufferSource());
    const buffer = buffers[group][Math.floor(random() * buffers[group].length)];
    source.buffer = buffer;
    const rate = .96 + random() * .08;
    source.playbackRate.value = rate;
    // Long field recordings contribute only a short, feathered excerpt.
    const length = Math.min(buffer.duration, 8);
    const duration = length / rate;
    const offset = random() * Math.max(0, buffer.duration - length);
    const envelope = track(context.createGain());
    const pan = track(context.createStereoPanner());
    pan.pan.value = random() * 1.2 - .6;
    const now = context.currentTime;
    const fade = Math.min(.18, duration / 3);
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(.48, now + fade);
    envelope.gain.setValueAtTime(.48, now + duration - fade);
    envelope.gain.linearRampToValueAtTime(0, now + duration);
    source.connect(envelope).connect(pan).connect(recordingLevels[group]!);
    const voice: Voice = { source, nodes: [source, envelope, pan] };
    voices.add(voice);
    source.onended = () => removeVoice(voice, false);
    source.start(now, offset, length);
  }

  function tick(): void {
    timer = null;
    if (!shouldRun() || !context || context.state !== 'running') return;
    const time = context.currentTime;
    for (const loop of loops) {
      const { period, lowpass } = layerSettings[loop.layer];
      const swell = Math.sin(time * Math.PI * 2 / period + loop.phase);
      const drift = Math.sin(time * Math.PI * 2 / (period * 2.73) + loop.phase * 1.7);
      const crest = loop.layer === 'surf' ? Math.pow((swell + 1) / 2, 1.8) : (swell + 1) / 2;
      smooth(loop.envelope.gain, .26 + .5 * crest + .1 * drift, .8);
      smooth(loop.lowpass.frequency, lowpass * (.84 + .14 * drift), 2.5);
      smooth(loop.pan.pan, .23 * Math.sin(time / 27 + loop.phase), 3);
    }
    const birdWeight = mix.birds * (1 - .8 * mix.night);
    const group: AmbientRecordingGroup = mix.gulls >= birdWeight ? 'gulls' : 'birds';
    for (const candidate of recordingGroups) {
      if (!nextCall[candidate]) nextCall[candidate] = time + 1.5 + random() * 2.5;
    }
    if (Math.max(mix.gulls, birdWeight) > .035 && time >= nextCall[group]) {
      playRecording(group);
      nextCall[group] = time + (group === 'gulls' ? 9 + random() * 13 : 15 + random() * 20);
    }
    timer = setTimeout(tick, 1000);
  }

  function reconcile(): Promise<void> {
    if (transition) return transition;
    if (!context || disposed) return Promise.resolve();
    let seen = -1;
    transition = (async () => {
      while (!disposed && context && seen !== revision) {
        seen = revision;
        if (shouldRun()) {
          try {
            // Called synchronously before the first await, preserving the player's gesture.
            if (context.state !== 'running') await context.resume();
          } catch (cause) {
            if (disposed) return;
            needsGesture = true;
            error = message(cause);
            revision++;
          }
          if (disposed) return;
          applyLevels();
          if (shouldRun() && context.state === 'running' && timer === null) tick();
        } else {
          pauseScheduler(false);
          applyLevels();
          if (context.state === 'running') {
            await fadeBeforeSuspend();
            if (!disposed && !shouldRun() && context.state === 'running') {
              try { await context.suspend(); } catch (cause) { if (!disposed) error = message(cause); }
            }
          }
          if (!shouldRun()) pauseScheduler();
        }
        // Include synchronous setters made while an already-running context was reconciled.
        await Promise.resolve();
      }
    })().finally(() => {
      transition = null;
      if (!disposed && seen !== revision) void reconcile();
    });
    return transition;
  }

  function changed(): void {
    revision++;
    applyLevels();
    if (!shouldRun()) pauseScheduler(false);
    else cancelFade();
    void reconcile();
  }

  function disconnectAll(): void {
    music?.dispose();
    music = null;
    cancelFade();
    pauseScheduler();
    for (const loop of loops) {
      try { loop.source.stop(); } catch { /* Initialization may have failed before start(). */ }
    }
    loops.length = 0;
    for (const node of nodes) node.disconnect();
    nodes.clear();
    master = null;
    buffers.gulls = [];
    buffers.birds = [];
  }

  return {
    activate() {
      if (disposed) return Promise.resolve();
      if (activation) return activation;
      try {
        if (context && initializationFailed) return Promise.resolve();
        if (!context) {
          context = (options.contextFactory ?? (() => new AudioContext()))();
          initialize(context);
          initializationFailed = false;
        }
        if (context.state === 'closed') { error = 'Audio context is closed'; return Promise.resolve(); }
        activated = true;
        needsGesture = false;
        error = null;
        revision++;
        activation = reconcile().finally(() => { activation = null; });
        return activation;
      } catch (cause) {
        error = message(cause);
        initializationFailed = true;
        activated = false;
        needsGesture = true;
        disconnectAll();
        if (context) {
          const failedContext = context;
          // Only a later explicit gesture may replace an initialization failure, after close.
          activation = closeAudioContext(failedContext).then((closed) => {
            if (closed && !disposed && context === failedContext) {
              context = null;
              initializationFailed = false;
            }
            if (!closed) needsGesture = false;
          }).finally(() => { activation = null; });
          return activation;
        }
        return Promise.resolve();
      }
    },
    setMix(value) {
      if (disposed) return;
      mix = Object.fromEntries(Object.keys(silentMix).map((key) => [key, unit(value[key as keyof AmbientMix])])) as unknown as AmbientMix;
      applyLevels();
    },
    setVolume(value) { if (!disposed) { volume = unit(value); changed(); savePreferences(); } },
    setMuted(value) { if (!disposed) { muted = value; changed(); savePreferences(); } },
    setMusicVolume(value) { if (!disposed) { musicVolume = unit(value); music?.setVolume(musicVolume); savePreferences(); } },
    setMusicMuted(value) { if (!disposed) { musicMuted = value; music?.setMuted(value); savePreferences(); } },
    setHidden(value) { if (!disposed) { hidden = value; changed(); } },
    getStatus() {
      return { contextState: context?.state ?? 'uninitialized', activated, disposed,
        activeVoices: voices.size, loopCount: loops.length, muted, volume, hidden, needsGesture,
        recordings: { ...recordingState },
        unavailableRecordings: recordingGroups.filter((group) => ['missing', 'failed'].includes(recordingState[group])),
        recordingErrors: { ...recordingErrors }, error,
        music: music?.getStatus() ?? { state: options.music ? 'loading' : 'missing', volume: musicVolume,
          muted: musicMuted, activeVoices: 0, error: null } };
    },
    dispose() {
      if (disposal) return disposal;
      disposed = true;
      revision++;
      disconnectAll();
      disposal = (async () => {
        if (context) await closeAudioContext(context);
      })();
      return disposal;
    },
  };
}
