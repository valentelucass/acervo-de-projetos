import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { leadershipPhotoUrl, readLeadershipReference } from './leadership-reference';

const raw = {
  schemaVersion: 1, consultedOn: '2026-10-22',
  entries: [{
    countryCode: 'BRA', name: 'Pessoa de teste', office: 'Cargo de teste', officeKind: 'head-of-state',
    verifiedAt: '2026-10-22', verificationSources: [{ title: 'Fonte de teste', url: 'https://example.com/office' }],
    photo: { file: 'assets/art/leaders/bra-reference.jpg', imageUrl: 'https://example.com/image.jpg',
      sourcePageUrl: 'https://example.com/photo', author: 'Autoria de teste', licenseId: 'CC-BY-4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by/4.0/', attribution: 'Crédito de teste',
      sha256: 'a'.repeat(64), width: 320, height: 400, mimeType: 'image/jpeg' },
    referenceOnly: true,
  }],
  missing: [{ countryCode: 'CAN', reason: 'Referência ainda não documentada.' }],
};
afterEach(() => { vi.unstubAllGlobals(); });

describe('dated leadership references', () => {
  it('reads the delivered source catalog and verifies every selected local photograph against its recorded hash', () => {
    const delivered = JSON.parse(readFileSync(new URL('../../../../assets/data/leadership-reference.json', import.meta.url), 'utf8'));
    const catalog = readLeadershipReference(delivered);
    expect(catalog.consultedOn).toBe('2026-10-22');
    expect([...catalog.byCode.keys()].sort()).toEqual(['ARG', 'BRA', 'CAN', 'CHN', 'CUB', 'DEU', 'FRA', 'GBR', 'IND', 'JPN', 'RUS', 'USA']);
    expect(catalog.missing).toEqual([]);
    for (const entry of catalog.entries) {
      expect(entry.verificationSources.length).toBeGreaterThan(0);
      expect(entry.referenceOnly).toBe(true);
      const photo = entry.photo!;
      expect(photo).not.toBeNull();
      const bytes = readFileSync(new URL(`../../../../${photo.file}`, import.meta.url));
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(photo.sha256);
      expect(leadershipPhotoUrl(photo)).toBe(`${import.meta.env.BASE_URL}${photo.file.slice('assets/'.length)}`);
    }
  });

  it('keeps identity, verification dates and photograph attribution together without a campaign role', () => {
    const catalog = readLeadershipReference(raw);
    const reference = catalog.byCode.get('BRA')!;
    expect(reference).toMatchObject({ countryCode: 'BRA', consultedOn: '2026-10-22', verifiedAt: '2026-10-22', referenceOnly: true });
    expect(reference.verificationSources).toEqual([{ name: 'Fonte de teste', url: 'https://example.com/office' }]);
    expect(reference.photo?.attribution).toBe('Crédito de teste');
    expect(leadershipPhotoUrl(reference.photo)).toBe(`${import.meta.env.BASE_URL}art/leaders/bra-reference.jpg`);
    expect(catalog.byCode.has('CAN')).toBe(false);
    expect(catalog.missing).toEqual(raw.missing);
  });

  it('accepts a sourced identity without a photograph so missing art cannot invent or erase the leader', () => {
    const noPhoto = { ...raw, entries: [{ ...raw.entries[0], photo: null }] };
    const reference = readLeadershipReference(noPhoto).byCode.get('BRA')!;
    expect(reference.name).toBe('Pessoa de teste');
    expect(reference.photo).toBeNull();
    expect(leadershipPhotoUrl(reference.photo)).toBeUndefined();
  });

  it('rejects unverified entries, mixed character ratings, duplicate identity and malformed dates', () => {
    for (const changes of [{ verificationSources: [] }, { referenceOnly: false }, { verifiedAt: '' }, { corruption: 50 }]) {
      expect(() => readLeadershipReference({ ...raw, entries: [{ ...raw.entries[0], ...changes }] })).toThrow();
    }
    expect(() => readLeadershipReference({ ...raw, consultedOn: '2026-02-31' })).toThrow();
    expect(() => readLeadershipReference({ ...raw, entries: [raw.entries[0], raw.entries[0]] })).toThrow();
    expect(() => readLeadershipReference({ ...raw, missing: [{ countryCode: 'BRA', reason: 'Ausente' }] })).toThrow();
  });

  it('rejects remote/traversing image paths, executable source links and photographs without a license', () => {
    for (const changes of [{ file: '../leaders/bra.jpg' }, { file: 'https://example.com/bra.jpg' },
      { file: 'assets/art/leaders/../bra.jpg' }, { file: 'assets/art/leaders/%2e%2e/bra.jpg' },
      { licenseId: '' }, { licenseUrl: 'javascript:alert(1)' }, { mimeType: 'image/svg+xml' }]) {
      expect(() => readLeadershipReference({ ...raw, entries: [{ ...raw.entries[0], photo: { ...raw.entries[0].photo, ...changes } }] })).toThrow();
    }
    expect(() => readLeadershipReference({ ...raw, entries: [{ ...raw.entries[0], verificationSources: ['javascript:alert(1)'] }] })).toThrow();
  });
});

describe('local leadership loading', () => {
  it('coalesces local metadata requests and isolates caller cancellation without fetching photographs', async () => {
    vi.resetModules();
    let finish!: (response: Response) => void;
    const fetcher = vi.fn(() => new Promise<Response>((resolve) => { finish = resolve; }));
    vi.stubGlobal('fetch', fetcher);
    const { loadLeadershipReference, cachedLeadershipReference } = await import('./leadership-reference');
    const abort = new AbortController();
    const cancelled = loadLeadershipReference(abort.signal).catch((error: unknown) => error);
    const retained = loadLeadershipReference();
    abort.abort(); finish(new Response(JSON.stringify(raw), { status: 200 }));
    expect(await cancelled).toMatchObject({ name: 'AbortError' });
    const catalog = await retained;
    expect(cachedLeadershipReference()).toBe(catalog);
    expect(await loadLeadershipReference()).toBe(catalog);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith(`${import.meta.env.BASE_URL}data/leadership-reference.json`);
    await expect(loadLeadershipReference(abort.signal)).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('allows another attempt after missing metadata', async () => {
    vi.resetModules();
    const fetcher = vi.fn().mockResolvedValueOnce(new Response('', { status: 404 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(raw), { status: 200 }));
    vi.stubGlobal('fetch', fetcher);
    const { loadLeadershipReference } = await import('./leadership-reference');
    await expect(loadLeadershipReference()).rejects.toThrow(/locais/);
    expect((await loadLeadershipReference()).byCode.get('BRA')?.name).toBe('Pessoa de teste');
  });
});
