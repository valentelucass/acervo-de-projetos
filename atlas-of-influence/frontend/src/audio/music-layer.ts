export interface MusicStatus {
  state: 'missing' | 'loading' | 'ready' | 'failed';
  volume: number;
  muted: boolean;
  activeVoices: number;
  error: string | null;
}

/** One decoded instrumental, one voice. Uses the host context and master bus. */
export function createMusicLayer(context: AudioContext, output: AudioNode, bytes: ArrayBuffer,
  initialVolume: number, initialMuted: boolean) {
  const level = context.createGain();
  level.gain.value = 0;
  level.connect(output);
  let volume = initialVolume;
  let muted = initialMuted;
  let state: MusicStatus['state'] = 'loading';
  let error: string | null = null;
  let disposed = false;
  let buffer: AudioBuffer | null = null;
  let voice: AudioBufferSourceNode | null = null;
  let envelope: GainNode | null = null;

  function apply() {
    const now = context.currentTime;
    level.gain.cancelScheduledValues(now);
    level.gain.setTargetAtTime(muted ? 0 : volume, now, .3);
  }
  function release() {
    if (voice) { voice.onended = null; voice.disconnect(); }
    envelope?.disconnect();
    voice = null;
    envelope = null;
  }
  function play() {
    if (disposed || !buffer || voice) return;
    const source = context.createBufferSource();
    const fade = context.createGain();
    voice = source;
    envelope = fade;
    source.buffer = buffer;
    source.playbackRate.value = 1;
    const now = context.currentTime;
    const duration = buffer.duration;
    const fadeSeconds = Math.min(3, duration / 4);
    fade.gain.setValueAtTime(0, now);
    fade.gain.linearRampToValueAtTime(1, now + fadeSeconds);
    fade.gain.setValueAtTime(1, now + duration - fadeSeconds);
    fade.gain.linearRampToValueAtTime(0, now + duration);
    source.connect(fade).connect(level);
    source.onended = () => { release(); play(); };
    source.start(now, 0, duration);
  }
  const ready = Promise.resolve().then(() => disposed ? null : context.decodeAudioData(bytes.slice(0))).then((decoded) => {
    if (disposed || !decoded) return;
    if (!Number.isFinite(decoded.duration) || decoded.duration <= 0 || decoded.duration > 180) {
      throw new Error('Music exceeds the supported duration (180 seconds).');
    }
    buffer = decoded;
    state = 'ready';
    apply();
    play();
  }).catch((cause: unknown) => {
    if (disposed) return;
    state = 'failed';
    error = cause instanceof Error ? cause.message : String(cause);
    release();
  });
  return {
    ready,
    setVolume(value: number) { if (!disposed) { volume = value; apply(); } },
    setMuted(value: boolean) { if (!disposed) { muted = value; apply(); } },
    getStatus(): MusicStatus { return { state, volume, muted, activeVoices: voice ? 1 : 0, error }; },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (voice) { voice.onended = null; try { voice.stop(); } catch { /* Already ended. */ } }
      release();
      buffer = null;
      level.disconnect();
    },
  };
}
