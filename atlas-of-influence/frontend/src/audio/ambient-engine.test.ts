import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAmbientEngine } from './ambient-engine';
import type { AmbientEngine } from './ambient-engine';
import type { AmbientMix } from './environment';

class Parameter {
  value = 0;
  cancelAndHoldAtTime = vi.fn(() => this);
  cancelScheduledValues = vi.fn(() => this);
  setValueAtTime = vi.fn((value: number) => { this.value = value; return this; });
  setTargetAtTime = vi.fn((value: number) => { this.value = value; return this; });
  linearRampToValueAtTime = vi.fn((value: number) => { this.value = value; return this; });
}

class Node {
  targets: Node[] = [];
  connect = vi.fn((node: Node) => { this.targets.push(node); return node; });
  disconnect = vi.fn(() => { this.targets = []; });
}

class Gain extends Node { gain = new Parameter(); }
class Pan extends Node { pan = new Parameter(); }
class Filter extends Node { type = 'lowpass'; frequency = new Parameter(); Q = new Parameter(); }
class Compressor extends Node {
  threshold = new Parameter(); knee = new Parameter(); ratio = new Parameter();
  attack = new Parameter(); release = new Parameter();
}

class Buffer {
  duration: number;
  data: Float32Array;
  channels: Float32Array[];
  constructor(samples: number, sampleRate: number, channels = 1) {
    this.duration = samples / sampleRate;
    this.channels = Array.from({ length: channels }, () => new Float32Array(samples));
    this.data = this.channels[0];
  }
  getChannelData = (channel = 0) => this.channels[channel];
}

class Source extends Node {
  loop = false;
  buffer: Buffer | null = null;
  playbackRate = new Parameter();
  onended: (() => void) | null = null;
  playing = false;
  private end: ReturnType<typeof setTimeout> | null = null;
  start = vi.fn((_when?: number, _offset?: number, duration?: number) => {
    this.playing = true;
    if (!this.loop) this.end = setTimeout(() => {
      this.playing = false; this.end = null; this.onended?.();
    }, (duration ?? this.buffer!.duration) * 1000 / this.playbackRate.value);
  });
  stop = vi.fn(() => {
    this.playing = false;
    if (this.end !== null) clearTimeout(this.end);
    this.end = null;
    this.onended?.();
  });
}

class Context {
  state: AudioContextState = 'suspended';
  sampleRate = 64;
  destination = new Node();
  nodes: Node[] = [];
  sources: Source[] = [];
  gains: Gain[] = [];
  filters: Filter[] = [];
  private runningSince = 0;
  private elapsed = 0;
  get currentTime(): number {
    return this.elapsed + (this.state === 'running' ? (Date.now() - this.runningSince) / 1000 : 0);
  }
  run() { if (this.state !== 'closed') { this.runningSince = Date.now(); this.state = 'running'; } }
  resume = vi.fn(async () => { this.run(); });
  suspend = vi.fn(async () => {
    this.elapsed = this.currentTime;
    if (this.state !== 'closed') this.state = 'suspended';
  });
  close = vi.fn(async () => { this.state = 'closed'; });
  decodeAudioData = vi.fn(async (data: ArrayBuffer) => {
    void data;
    return new Buffer(24 * this.sampleRate, this.sampleRate) as unknown as AudioBuffer;
  });
  createBuffer = vi.fn((channels: number, samples: number, sampleRate: number) => new Buffer(samples, sampleRate, channels));
  createBufferSource = () => { const node = new Source(); this.sources.push(node); this.nodes.push(node); return node; };
  createGain = () => { const node = new Gain(); this.gains.push(node); this.nodes.push(node); return node; };
  createStereoPanner = () => { const node = new Pan(); this.nodes.push(node); return node; };
  createBiquadFilter = () => { const node = new Filter(); this.filters.push(node); this.nodes.push(node); return node; };
  createDynamicsCompressor = () => { const node = new Compressor(); this.nodes.push(node); return node; };
}

const engines: AmbientEngine[] = [];
const empty: AmbientMix = { wind: 0, ocean: 0, surf: 0, foliage: 0, gulls: 0, birds: 0, night: 0 };
const bytes = () => new ArrayBuffer(12);

function setup(recordings?: { gulls?: ArrayBuffer[]; birds?: ArrayBuffer[] }, music?: ArrayBuffer) {
  const context = new Context();
  const factory = vi.fn(() => context as unknown as AudioContext);
  const engine = createAmbientEngine({ contextFactory: factory, recordings, music, seed: 47 });
  engines.push(engine);
  return { context, factory, engine };
}

async function settle() { for (let index = 0; index < 12; index++) await Promise.resolve(); }
async function settlePause() { await vi.advanceTimersByTimeAsync(90); await settle(); }

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(0); });
afterEach(async () => {
  await Promise.all(engines.splice(0).map((engine) => engine.dispose()));
  vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals();
});

describe('offline ambient mixer lifecycle', () => {
  it('keeps the soundtrack dormant until activation and under the existing master lifecycle', async () => {
    const { engine, context, factory } = setup(undefined, bytes());
    engine.setMusicVolume(.12);
    engine.setMusicMuted(true);
    expect(factory).not.toHaveBeenCalled();
    await engine.activate(); await settle();
    expect(factory).toHaveBeenCalledTimes(1);
    expect(engine.getStatus().music).toMatchObject({ state: 'ready', activeVoices: 1, volume: .12, muted: true });
    engine.setMusicMuted(false);
    expect(context.state).toBe('running');
    engine.setHidden(true); await settlePause();
    expect(context.state).toBe('suspended');
    expect(engine.getStatus().music.activeVoices).toBe(1);
    engine.setHidden(false); await settle();
    expect(context.state).toBe('running');
    expect(factory).toHaveBeenCalledTimes(1);
    await engine.dispose();
    expect(engine.getStatus().music.activeVoices).toBe(0);
    expect(context.nodes.every((node) => node.targets.length === 0)).toBe(true);
  });

  it('music decoding failure leaves ambience available', async () => {
    const { engine, context } = setup(undefined, bytes());
    context.decodeAudioData.mockRejectedValueOnce(new Error('bad music'));
    await engine.activate(); await settle();
    expect(engine.getStatus()).toMatchObject({ contextState: 'running', loopCount: 4, error: null });
    expect(engine.getStatus().music).toMatchObject({ state: 'failed', activeVoices: 0, error: 'bad music' });
  });

  it('repeats the soundtrack without accumulating voices and keeps its settings independent', async () => {
    const { engine, context } = setup(undefined, bytes());
    await engine.activate(); await settle();
    engine.setMusicMuted(true); engine.setMusicVolume(.31);
    expect(engine.getStatus()).toMatchObject({ muted: false, volume: .7 });
    await vi.advanceTimersByTimeAsync(75_000);
    expect(context.sources.filter((source) => source.playing)).toHaveLength(5);
    expect(engine.getStatus().music).toMatchObject({ activeVoices: 1, muted: true, volume: .31 });
    expect(context.sources.slice(4, -1).every((source) => source.targets.length === 0)).toBe(true);
    await engine.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('disposal during music decoding never starts a late source', async () => {
    const { engine, context } = setup(undefined, bytes());
    let complete!: (buffer: AudioBuffer) => void;
    context.decodeAudioData.mockImplementationOnce(() => new Promise((resolve) => { complete = resolve; }));
    await engine.activate(); await engine.dispose();
    complete(new Buffer(120, 10) as unknown as AudioBuffer); await settle();
    expect(context.sources).toHaveLength(4);
    expect(engine.getStatus().music.activeVoices).toBe(0);
  });
  it('does not create or awaken audio from controls before a player gesture', async () => {
    const { engine, factory } = setup();
    engine.setMix({ ...empty, wind: 1 });
    engine.setHidden(true); engine.setMuted(true); engine.setVolume(0);
    engine.setHidden(false); engine.setMuted(false); engine.setVolume(1);
    await settle();
    expect(factory).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    expect(engine.getStatus()).toMatchObject({ activated: false, contextState: 'uninitialized', loopCount: 0 });
  });

  it('coalesces simultaneous/repeated activation into one context and four fixed noise sources', async () => {
    const { engine, factory, context } = setup();
    const first = engine.activate();
    expect(engine.activate()).toBe(first);
    await first;
    await engine.activate();
    expect(factory).toHaveBeenCalledTimes(1);
    expect(context.resume).toHaveBeenCalledTimes(1);
    expect(context.sources).toHaveLength(4);
    expect(context.sources.every((source) => source.loop && source.start.mock.calls.length === 1)).toBe(true);
    expect(new Set(context.sources.map((source) => source.buffer?.duration)).size).toBe(4);
    expect(context.sources[0].buffer!.channels).toHaveLength(2);
    expect(context.sources[0].buffer!.channels[0]).not.toEqual(context.sources[0].buffer!.channels[1]);
    for (const source of context.sources) {
      expect(source.buffer!.data.at(-1)).toBeCloseTo(source.buffer!.data[0], 6);
      expect(source.buffer!.data.some((sample) => sample !== 0)).toBe(true);
    }
    expect(engine.getStatus()).toMatchObject({ activated: true, contextState: 'running', loopCount: 4, needsGesture: false });
    expect(vi.getTimerCount()).toBe(1);
  });

  it('suspends on hidden, then resumes the existing graph without duplicating loops or timers', async () => {
    const { engine, context } = setup();
    await engine.activate();
    engine.setHidden(true); await settlePause();
    expect(context.state).toBe('suspended');
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(60000);
    engine.setHidden(false); await settle();
    expect(context.state).toBe('running');
    expect(context.resume).toHaveBeenCalledTimes(2);
    expect(context.sources).toHaveLength(4);
    expect(vi.getTimerCount()).toBe(1);
  });

  it('handles controls changed synchronously around activation and a pending suspension', async () => {
    const { engine, context } = setup();
    engine.setHidden(false);
    await engine.activate();
    let complete!: () => void;
    context.suspend.mockImplementationOnce(() => new Promise<void>((resolve) => {
      complete = () => { context.state = 'suspended'; resolve(); };
    }));
    engine.setHidden(true); await vi.advanceTimersByTimeAsync(90);
    engine.setHidden(false); engine.setMuted(true);
    complete(); await settle();
    expect(context.state).toBe('suspended');
    expect(vi.getTimerCount()).toBe(0);
    engine.setMuted(false); await settle();
    expect(context.state).toBe('running');
    expect(context.sources).toHaveLength(4);
  });

  it('pauses for zero/muted volume, clamps invalid volume, and does not resume under a remaining pause reason', async () => {
    const { engine, context } = setup();
    await engine.activate();
    engine.setVolume(-10); await settlePause();
    expect(engine.getStatus()).toMatchObject({ volume: 0, contextState: 'suspended' });
    engine.setMuted(true); engine.setVolume(12); await settle();
    expect(context.state).toBe('suspended');
    expect(engine.getStatus().volume).toBe(1);
    engine.setMuted(false); await settle();
    expect(context.state).toBe('running');
    engine.setVolume(Number.NaN); await settlePause();
    expect(context.state).toBe('suspended');
    expect(vi.getTimerCount()).toBe(0);
    expect(context.sources).toHaveLength(4);
  });

  it('keeps a failed gesture recoverable with the next explicit activate call', async () => {
    const { engine, context, factory } = setup();
    context.resume.mockRejectedValueOnce(new Error('Gesture required'));
    await expect(engine.activate()).resolves.toBeUndefined();
    expect(engine.getStatus()).toMatchObject({ needsGesture: true, error: 'Gesture required', activated: true });
    engine.setHidden(true); engine.setHidden(false); engine.setVolume(.5); await settle();
    expect(context.resume).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
    await engine.activate();
    expect(engine.getStatus()).toMatchObject({ needsGesture: false, error: null, contextState: 'running' });
    expect(factory).toHaveBeenCalledTimes(1);
  });

  it('applies the newest hidden state after a delayed resume completes', async () => {
    const { engine, context } = setup();
    let complete!: () => void;
    context.resume.mockImplementationOnce(() => new Promise<void>((resolve) => {
      complete = () => { context.run(); resolve(); };
    }));
    const activation = engine.activate();
    engine.setHidden(true);
    complete(); await settlePause(); await activation;
    expect(context.state).toBe('suspended');
    expect(engine.getStatus()).toMatchObject({ hidden: true, loopCount: 4, activeVoices: 0 });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('disposes during pending resume/decode, clears every source/connection, and never resurrects', async () => {
    const { engine, context } = setup({ gulls: [bytes()] });
    let completeResume!: () => void;
    let completeDecode!: (value: AudioBuffer) => void;
    context.resume.mockImplementationOnce(() => new Promise<void>((resolve) => {
      completeResume = () => { context.run(); resolve(); };
    }));
    context.decodeAudioData.mockImplementationOnce(() => new Promise<AudioBuffer>((resolve) => { completeDecode = resolve; }));
    const pending = engine.activate();
    const disposal = engine.dispose();
    expect(engine.dispose()).toBe(disposal);
    await disposal;
    completeResume();
    completeDecode(new Buffer(64, 64) as unknown as AudioBuffer);
    await pending; await settle();
    await engine.activate(); engine.setHidden(false); engine.setMuted(false); engine.setVolume(1);
    expect(engine.getStatus()).toMatchObject({ disposed: true, contextState: 'closed', activeVoices: 0, loopCount: 0 });
    expect(context.close).toHaveBeenCalledTimes(1);
    expect(context.sources.every((source) => !source.playing && source.stop.mock.calls.length === 1)).toBe(true);
    expect(context.nodes.every((node) => node.disconnect.mock.calls.length === 1 && node.targets.length === 0)).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('reports unsupported audio without throwing or installing a timer', async () => {
    const engine = createAmbientEngine({ contextFactory: () => { throw new Error('No audio device'); } });
    engines.push(engine);
    await expect(engine.activate()).resolves.toBeUndefined();
    expect(engine.getStatus()).toMatchObject({ error: 'No audio device', activated: false });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('closes a failed partial initialization before allowing a later gesture to create its replacement', async () => {
    const { engine, context: failed, factory } = setup();
    let completeClose!: () => void;
    failed.close.mockImplementationOnce(() => new Promise<void>((resolve) => {
      completeClose = () => { failed.state = 'closed'; resolve(); };
    }));
    failed.createBuffer.mockImplementationOnce(() => { throw new Error('Device initialization failed'); });
    const attempt = engine.activate();
    expect(engine.activate()).toBe(attempt);
    expect(factory).toHaveBeenCalledTimes(1);
    completeClose(); await attempt;
    expect(failed.close).toHaveBeenCalledTimes(1);
    expect(failed.nodes.every((node) => node.targets.length === 0)).toBe(true);
    expect(engine.getStatus()).toMatchObject({ activated: false, contextState: 'uninitialized', needsGesture: true });
    const replacement = new Context();
    factory.mockReturnValue(replacement as unknown as AudioContext);
    await engine.activate();
    expect(factory).toHaveBeenCalledTimes(2);
    expect(engine.getStatus()).toMatchObject({ activated: true, contextState: 'running', needsGesture: false, error: null });
    expect(replacement.sources).toHaveLength(4);
    expect(failed.sources.every((source) => !source.playing)).toBe(true);
  });

  it('shares the pending failed-initialization close with disposal', async () => {
    const { engine, context } = setup();
    let completeClose!: () => void;
    context.createBuffer.mockImplementationOnce(() => { throw new Error('Initialization failed'); });
    context.close.mockImplementationOnce(() => new Promise<void>((resolve) => {
      completeClose = () => { context.state = 'closed'; resolve(); };
    }));
    const attempt = engine.activate();
    const disposal = engine.dispose();
    completeClose(); await attempt; await disposal;
    expect(context.close).toHaveBeenCalledTimes(1);
    expect(engine.getStatus()).toMatchObject({ disposed: true, contextState: 'closed', activeVoices: 0, loopCount: 0 });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not claim activation or allocate another context if cleanup of partial initialization fails', async () => {
    const { engine, context, factory } = setup();
    context.createBuffer.mockImplementationOnce(() => { throw new Error('Initialization failed'); });
    context.close.mockRejectedValueOnce(new Error('Device cleanup failed'));
    await engine.activate();
    await engine.activate();
    expect(engine.getStatus()).toMatchObject({ activated: false, loopCount: 0,
      error: 'Device cleanup failed', needsGesture: false });
    expect(context.resume).not.toHaveBeenCalled();
    expect(factory).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('ambient transitions and recorded wildlife', () => {
  it('retargets rapid mix changes with continuous automation, preserving sources and master headroom', async () => {
    const { engine, context } = setup();
    await engine.activate();
    const sourceCount = context.sources.length;
    const windLevel = context.gains[2].gain;
    engine.setMix({ ...empty, wind: 1, ocean: .6 });
    engine.setMix({ ...empty, surf: .8, foliage: 2, night: 1 });
    expect(windLevel.setTargetAtTime).toHaveBeenLastCalledWith(0, 0, 1.15);
    expect(windLevel.cancelAndHoldAtTime).toHaveBeenCalled();
    expect(context.gains[8].gain.value).toBeCloseTo(.14);
    expect(context.gains[0].gain.value).toBe(.7);
    const limiter = context.nodes.find((node) => node instanceof Compressor) as Compressor;
    expect(limiter.threshold.value).toBeLessThan(0);
    expect(limiter.ratio.value).toBeGreaterThan(1);
    await vi.advanceTimersByTimeAsync(3000);
    expect(context.filters[1].frequency.setTargetAtTime).toHaveBeenCalled();
    expect(context.sources).toHaveLength(sourceCount);
  });

  it('decodes provided bytes only, tolerates failure per group, and keeps procedural beds running', async () => {
    const gull = bytes(); const bird = bytes();
    const { engine, context } = setup({ gulls: [gull], birds: [bird] });
    const fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock);
    context.decodeAudioData.mockRejectedValueOnce(new Error('Corrupt gull'));
    await engine.activate(); await settle();
    expect(engine.getStatus()).toMatchObject({ recordings: { gulls: 'failed', birds: 'ready' },
      unavailableRecordings: ['gulls'], loopCount: 4, contextState: 'running' });
    expect(engine.getStatus().recordingErrors.gulls).toContain('could not be decoded');
    expect(context.decodeAudioData.mock.calls[0][0]).not.toBe(gull);
    expect(fetchMock).not.toHaveBeenCalled();
    engine.setMix({ ...empty, birds: 1 });
    await vi.advanceTimersByTimeAsync(5000);
    expect(context.sources.filter((source) => !source.loop).length).toBeGreaterThan(0);
  });

  it('uses bounded feathered one shots, sparse irregular intervals and one dominant wildlife group', async () => {
    const { engine, context } = setup({ gulls: [bytes()], birds: [bytes()] });
    engine.setMix({ ...empty, gulls: 1, birds: .8 });
    await engine.activate(); await settle();
    let maximum = 0;
    for (let second = 0; second < 160; second++) {
      await vi.advanceTimersByTimeAsync(1000);
      maximum = Math.max(maximum, context.sources.filter((source) => source.playing).length);
      expect(engine.getStatus().activeVoices).toBeLessThanOrEqual(2);
    }
    const shots = context.sources.filter((source) => !source.loop);
    expect(shots.length).toBeGreaterThan(5);
    expect(shots.length).toBeLessThan(19);
    expect(maximum).toBeLessThanOrEqual(6);
    expect(shots.every((source) => source.playbackRate.value >= .96 && source.playbackRate.value <= 1.04)).toBe(true);
    expect(shots.every((source) => source.start.mock.calls[0][2] === 8)).toBe(true);
    const starts = shots.map((source) => source.start.mock.calls[0][0]!);
    const intervals = starts.slice(1).map((start, index) => start - starts[index]);
    expect(intervals.every((interval) => interval >= 9 && interval <= 23)).toBe(true);
    expect(new Set(intervals).size).toBeGreaterThan(1);
    const decodedGull = await context.decodeAudioData.mock.results[0].value;
    expect(shots.every((source) => source.buffer === (decodedGull as unknown as Buffer))).toBe(true);
    for (const shot of shots) {
      const envelope = shot.connect.mock.calls[0][0] as Gain;
      expect(envelope.gain.linearRampToValueAtTime).toHaveBeenCalledTimes(2);
      expect(envelope.gain.linearRampToValueAtTime.mock.calls.at(-1)![0]).toBe(0);
    }
  });

  it('cleans one shots on pause and suppresses calls when wildlife weight is zero', async () => {
    const { engine, context } = setup({ gulls: [bytes()] });
    engine.setMix({ ...empty, gulls: 1 });
    await engine.activate(); await settle();
    await vi.advanceTimersByTimeAsync(5000);
    expect(engine.getStatus().activeVoices).toBe(1);
    engine.setMuted(true); await settlePause();
    expect(engine.getStatus().activeVoices).toBe(0);
    expect(context.sources.filter((source) => !source.loop).every((source) => !source.playing)).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
    engine.setMix({ ...empty, ocean: 1 }); engine.setMuted(false); await settle();
    const existing = context.sources.length;
    await vi.advanceTimersByTimeAsync(60000);
    expect(context.sources).toHaveLength(existing);
  });

  it('lets the mute fade render before suspension, and cancels it when controls immediately return', async () => {
    const { engine, context } = setup();
    await engine.activate();
    engine.setMuted(true);
    expect(context.gains[0].gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 0, .015);
    await vi.advanceTimersByTimeAsync(45);
    expect(context.suspend).not.toHaveBeenCalled();
    engine.setMuted(false); await settle();
    await vi.advanceTimersByTimeAsync(100);
    expect(context.suspend).not.toHaveBeenCalled();
    expect(context.state).toBe('running');
    expect(vi.getTimerCount()).toBe(1);
    engine.setMuted(true); await settlePause();
    expect(context.state).toBe('suspended');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('uses night only as supplied mix information, and limits input recording count', async () => {
    const { engine, context } = setup({ birds: Array.from({ length: 8 }, bytes) });
    engine.setMix({ ...empty, birds: 1, night: 1 });
    await engine.activate(); await settle();
    expect(context.decodeAudioData).toHaveBeenCalledTimes(4);
    expect(context.gains[10].gain.value).toBeCloseTo(.2);
    engine.setMix({ ...empty, birds: 1, night: 0 });
    expect(context.gains[10].gain.value).toBe(1);
  });
});
