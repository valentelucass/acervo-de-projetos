import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadAmbientRecordings, loadSoundtrack } from './recordings';

const files = ['gull-harbour-henner1964.mp3', 'gull-overhead-alienxxx.mp3',
  'forest-magnesus.mp3', 'forest-shelbyshark.mp3'];

beforeEach(() => {
  vi.stubGlobal('document', { baseURI: 'https://atlas.local/index.html',
    location: { href: 'https://atlas.local/index.html' } });
});
afterEach(() => { vi.unstubAllGlobals(); });

function bytes(value: number): Response {
  return new Response(new Uint8Array([value, value + 1]));
}

describe('packaged ambient recording loading', () => {
  it('loads one packaged soundtrack and rejects remote and oversized input', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(bytes(1));
    expect(new Uint8Array(await loadSoundtrack({ fetcher }))).toEqual(new Uint8Array([1, 2]));
    expect(String(fetcher.mock.calls[0][0])).toBe('https://atlas.local/audio/music/elementary-scott-buckley.mp3');
    await expect(loadSoundtrack({ fetcher, baseUrl: new URL('https://remote.invalid/') })).rejects.toThrow('document origin');
    fetcher.mockResolvedValueOnce(new Response(new Uint8Array([1]), { headers: { 'content-length': '8000000' } }));
    await expect(loadSoundtrack({ fetcher })).rejects.toThrow('byte limit');
  });
  it('fetches exactly four local files and preserves asset order across completion order', async () => {
    const complete: Array<(response: Response) => void> = [];
    const fetcher = vi.fn<typeof fetch>(() => new Promise((resolve) => { complete.push(resolve); }));
    const loading = loadAmbientRecordings({ fetcher });
    expect(fetcher.mock.calls.map(([input]) => String(input))).toEqual(
      files.map((file) => `https://atlas.local/audio/${file}`));
    complete[3](bytes(4)); complete[1](bytes(2)); complete[2](bytes(3)); complete[0](bytes(1));
    const result = await loading;
    expect(result.failures).toEqual([]);
    expect(result.recordings.gulls?.map((buffer) => [...new Uint8Array(buffer)])).toEqual([[1, 2], [2, 3]]);
    expect(result.recordings.birds?.map((buffer) => [...new Uint8Array(buffer)])).toEqual([[3, 4], [4, 5]]);
    expect(fetcher).toHaveBeenCalledTimes(4);
    for (const [, options] of fetcher.mock.calls) {
      expect(options).toMatchObject({ mode: 'same-origin', redirect: 'error', credentials: 'same-origin' });
    }
  });

  it('preserves successful variants and the other group after HTTP and network failures', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response('', { status: 404 }))
      .mockResolvedValueOnce(bytes(2)).mockRejectedValueOnce(new Error('unavailable'))
      .mockResolvedValueOnce(bytes(4));
    const result = await loadAmbientRecordings({ fetcher });
    expect(result.recordings.gulls).toHaveLength(1);
    expect(result.recordings.birds).toHaveLength(1);
    expect(result.failures).toEqual([`${files[0]}: HTTP 404`, `${files[2]}: unavailable`]);
  });

  it('rejects a remote base before issuing requests', async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(loadAmbientRecordings({ fetcher, baseUrl: new URL('https://remote.invalid/audio/') }))
      .rejects.toThrow('document origin');
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('compares with the actual document origin when baseURI points elsewhere', async () => {
    vi.stubGlobal('document', { baseURI: 'https://remote.invalid/index.html',
      location: { href: 'https://atlas.local/index.html' } });
    const fetcher = vi.fn<typeof fetch>();
    await expect(loadAmbientRecordings({ fetcher })).rejects.toThrow('document origin');
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('accepts an explicit same-origin asset directory and rejects a remote response URL', async () => {
    const response = bytes(1);
    Object.defineProperty(response, 'url', { value: 'https://remote.invalid/gull.mp3' });
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(response)
      .mockImplementation(async () => bytes(2));
    const result = await loadAmbientRecordings({ fetcher, baseUrl: new URL('https://atlas.local/previews/audio/') });
    expect(String(fetcher.mock.calls[0][0])).toBe(`https://atlas.local/previews/audio/${files[0]}`);
    expect(result.failures).toEqual([`${files[0]}: Ambient recordings must use the document origin.`]);
    expect(result.recordings.gulls).toHaveLength(1);
    expect(result.recordings.birds).toHaveLength(2);
  });

  it('rejects an already aborted load without requests', async () => {
    const controller = new AbortController();
    controller.abort('caller canceled');
    const fetcher = vi.fn<typeof fetch>();
    await expect(loadAmbientRecordings({ fetcher, signal: controller.signal }))
      .rejects.toMatchObject({ name: 'AbortError' });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('rejects promptly and never delivers late results when a fetcher ignores cancellation', async () => {
    const controller = new AbortController();
    const complete: Array<(response: Response) => void> = [];
    const fetcher = vi.fn<typeof fetch>(() => new Promise((resolve) => { complete.push(resolve); }));
    const delivered = vi.fn();
    const loading = loadAmbientRecordings({ fetcher, signal: controller.signal });
    void loading.then(delivered, () => undefined);
    const rejected = expect(loading).rejects.toMatchObject({ name: 'AbortError' });
    controller.abort();
    await rejected;
    for (const resolve of complete) resolve(bytes(1));
    await Promise.resolve(); await Promise.resolve();
    expect(delivered).not.toHaveBeenCalled();
    expect(fetcher).toHaveBeenCalledTimes(4);
    expect(fetcher.mock.calls.every(([, options]) => options?.signal === controller.signal)).toBe(true);
  });

  it('cancels an in-progress body read on abort', async () => {
    const controller = new AbortController();
    const canceled = vi.fn();
    const response = new Response(new ReadableStream({ start() {}, cancel: canceled }));
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(response)
      .mockImplementation(async () => bytes(1));
    const loading = loadAmbientRecordings({ fetcher, signal: controller.signal });
    const rejected = expect(loading).rejects.toMatchObject({ name: 'AbortError' });
    await Promise.resolve();
    controller.abort();
    await rejected;
    expect(canceled).toHaveBeenCalledTimes(1);
  });

  it('enforces declared and actual byte limits without losing successful assets', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(new Uint8Array([1]), { headers: { 'content-length': '1000000' } }))
      .mockResolvedValueOnce(new Response(new Uint8Array(1_000_000)))
      .mockResolvedValueOnce(bytes(3)).mockResolvedValueOnce(new Response());
    const result = await loadAmbientRecordings({ fetcher });
    expect(result.recordings.gulls).toBeUndefined();
    expect(result.recordings.birds).toHaveLength(1);
    expect(result.failures).toEqual([`${files[0]}: Recording exceeds the local byte limit.`,
      `${files[1]}: Recording exceeds the local byte limit.`, `${files[3]}: Recording has no audio bytes.`]);
  });

  it('cancels an oversized declared body before reading even when cancellation stays pending', async () => {
    const canceled = vi.fn(() => new Promise<void>(() => {}));
    const read = vi.fn();
    const body = new ReadableStream<Uint8Array>({ pull: read, cancel: canceled }, { highWaterMark: 0 });
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(body, { headers: { 'content-length': '1000000' } }))
      .mockImplementation(async () => bytes(1));
    const result = await loadAmbientRecordings({ fetcher });
    expect(canceled).toHaveBeenCalledTimes(1);
    expect(read).not.toHaveBeenCalled();
    expect(result.failures).toEqual([`${files[0]}: Recording exceeds the local byte limit.`]);
    expect(result.recordings.gulls).toHaveLength(1);
    expect(result.recordings.birds).toHaveLength(2);
  });
});
