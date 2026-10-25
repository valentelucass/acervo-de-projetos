import type { AmbientRecordingGroup } from './ambient-engine';

export interface AmbientRecordingLoadOptions {
  signal?: AbortSignal;
  baseUrl?: URL;
  fetcher?: typeof fetch;
}

export interface AmbientRecordingLoadResult {
  recordings: Partial<Record<AmbientRecordingGroup, ArrayBuffer[]>>;
  failures: string[];
}

const assets = [
  { group: 'gulls', file: 'gull-harbour-henner1964.mp3' },
  { group: 'gulls', file: 'gull-overhead-alienxxx.mp3' },
  { group: 'birds', file: 'forest-magnesus.mp3' },
  { group: 'birds', file: 'forest-shelbyshark.mp3' },
] as const;
// Four fixed files, each strictly below 1 MB, keep the total strictly below 4 MB.
const byteLimit = 1_000_000;

function abortError(): DOMException {
  return new DOMException('Ambient recording loading was canceled.', 'AbortError');
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw abortError();
}

function assertLocal(url: URL, origin: string): void {
  if (origin === 'null' || url.origin !== origin || !['http:', 'https:'].includes(url.protocol)
      || url.username || url.password) {
    throw new Error('Ambient recordings must use the document origin.');
  }
}

async function boundedBytes(response: Response, signal?: AbortSignal, limit = byteLimit): Promise<ArrayBuffer> {
  const declaredBytes = Number(response.headers.get('content-length'));
  if (Number.isFinite(declaredBytes) && declaredBytes >= limit) {
    void response.body?.cancel().catch(() => undefined);
    throw new Error('Recording exceeds the local byte limit.');
  }
  if (!response.body) throw new Error('Recording has no audio bytes.');
  const reader = response.body.getReader();
  const cancelRead = () => { void reader.cancel().catch(() => undefined); };
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  signal?.addEventListener('abort', cancelRead, { once: true });
  try {
    while (true) {
      throwIfAborted(signal);
      const { done, value } = await reader.read();
      throwIfAborted(signal);
      if (done) break;
      bytes += value.byteLength;
      if (bytes >= limit) throw new Error('Recording exceeds the local byte limit.');
      chunks.push(value);
    }
    if (bytes === 0) throw new Error('Recording has no audio bytes.');
    const result = new Uint8Array(bytes);
    let offset = 0;
    for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.byteLength; }
    return result.buffer;
  } catch (error) {
    cancelRead();
    throw error;
  } finally {
    signal?.removeEventListener('abort', cancelRead);
    reader.releaseLock();
  }
}

async function withAbort<T>(pending: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return pending;
  throwIfAborted(signal);
  let onAbort = () => {};
  const canceled = new Promise<never>((_, reject) => {
    onAbort = () => reject(abortError());
    signal.addEventListener('abort', onAbort, { once: true });
  });
  try {
    const result = await Promise.race([pending, canceled]);
    throwIfAborted(signal);
    return result;
  } finally {
    signal.removeEventListener('abort', onAbort);
  }
}

/** Load packaged bytes once before constructing the mixer. No audio context or global cache. */
export async function loadAmbientRecordings(
  options: AmbientRecordingLoadOptions = {},
): Promise<AmbientRecordingLoadResult> {
  const { signal } = options;
  throwIfAborted(signal);
  const origin = new URL(document.location.href).origin;
  const baseUrl = options.baseUrl ?? new URL(`${import.meta.env.BASE_URL}audio/`, document.baseURI);
  assertLocal(baseUrl, origin);
  const fetcher = options.fetcher ?? fetch;
  const pending = Promise.allSettled(assets.map(async ({ file }) => {
    throwIfAborted(signal);
    const url = new URL(file, baseUrl);
    assertLocal(url, origin);
    const response = await fetcher(url, { signal, mode: 'same-origin', redirect: 'error',
      credentials: 'same-origin' });
    throwIfAborted(signal);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    if (response.url) assertLocal(new URL(response.url), origin);
    return boundedBytes(response, signal);
  }));
  const settled = await withAbort(pending, signal);
  throwIfAborted(signal);
  const recordings: AmbientRecordingLoadResult['recordings'] = {};
  const failures: string[] = [];
  settled.forEach((result, index) => {
    const asset = assets[index];
    if (result.status === 'fulfilled') {
      (recordings[asset.group] ??= []).push(result.value);
    } else {
      const reason: unknown = result.reason;
      failures.push(`${asset.file}: ${reason instanceof Error ? reason.message : String(reason)}`);
    }
  });
  return { recordings, failures };
}

/** Fixed packaged instrumental; no external URLs, redirects, autoplay or context creation. */
export async function loadSoundtrack(options: AmbientRecordingLoadOptions = {}): Promise<ArrayBuffer> {
  const { signal } = options;
  throwIfAborted(signal);
  const origin = new URL(document.location.href).origin;
  const base = options.baseUrl ?? new URL(`${import.meta.env.BASE_URL}audio/`, document.baseURI);
  assertLocal(base, origin);
  const url = new URL('music/elementary-scott-buckley.mp3', base);
  assertLocal(url, origin);
  const pending = (async () => {
    const response = await (options.fetcher ?? fetch)(url, { signal, mode: 'same-origin', redirect: 'error', credentials: 'same-origin' });
    throwIfAborted(signal);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    if (response.url) assertLocal(new URL(response.url), origin);
    return boundedBytes(response, signal, 8_000_000);
  })();
  return withAbort(pending, signal);
}
