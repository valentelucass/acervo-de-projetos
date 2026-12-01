import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readCountryReference } from './country-reference';

const raw = JSON.parse(readFileSync(new URL('../../../../assets/data/country-reference.json', import.meta.url), 'utf8'));
afterEach(() => { vi.unstubAllGlobals(); });

describe('documented country references', () => {
  it('reads the sourced snapshot and preserves Brazil population independently of campaign fixtures', () => {
    const catalog = readCountryReference(raw);
    expect(catalog.byCode.size).toBe(216);
    expect(catalog.catalogCount).toBe(258);
    expect(catalog.byCode.get('BRA')?.population).toMatchObject({
      value: 212812405, year: 2025, unit: 'people', indicatorCode: 'SP.POP.TOTL',
      source: { id: 'world-bank-wdi' },
    });
    expect(catalog.byCode.get('BRA')).not.toHaveProperty('treasury');
    expect(catalog.byCode.get('CUB')?.population?.year).toBe(2025);
    expect(catalog.byCode.get('CUB')?.gdp?.year).toBe(2020);
    expect(catalog.byCode.get('CAN')?.area).toBeNull();
    expect(catalog.byCode.get('CAN')?.metricNotes?.area).toContain('divergência de escopo');
    expect(catalog.byCode.get('CAN')?.population?.footnote).toBe('Preliminary.');
  });

  it('resolves only documented map aliases and does not borrow values for uncovered territories', () => {
    const catalog = readCountryReference(raw);
    expect(catalog.byCode.get('KOS')).toMatchObject({ code: 'KOS', countryCode: 'XKX', iso3: null, area: null });
    expect(catalog.byCode.get('PSX')?.countryCode).toBe('PSE');
    expect(catalog.byCode.get('SDS')?.countryCode).toBe('SSD');
    expect(catalog.byCode.has('WLD')).toBe(false);
    for (const code of ['TWN', 'ATA', 'CYN', 'JEY', 'GGY']) expect(catalog.byCode.has(code)).toBe(false);
    expect(catalog.byCode.get('VGB')?.gdp).toBeNull();
    const borrowed = structuredClone(raw);
    borrowed.mapCodeToCountryCode.TWN = 'CHN';
    expect(() => readCountryReference(borrowed)).toThrow(/territorial/);
  });

  it('rejects observations without a year, wrong units/sources and unsafe reference links', () => {
    for (const changes of [{ year: undefined }, { value: -1 }, { value: NaN }, { unit: 'USD' }, { source: 'unknown' }]) {
      const changed = structuredClone(raw);
      Object.assign(changed.countries.BRA.population, changes);
      expect(() => readCountryReference(changed)).toThrow(/observação/);
    }
    const unsafe = structuredClone(raw);
    unsafe.indicators.population.url = 'javascript:alert(1)';
    expect(() => readCountryReference(unsafe)).toThrow(/indicador/);
    const mixed = structuredClone(raw);
    mixed.countries.BRA.treasury = 36;
    expect(() => readCountryReference(mixed)).toThrow(/campanha/);
    const incomplete = structuredClone(raw);
    delete incomplete.mapCodeToCountryCode.BRA;
    expect(() => readCountryReference(incomplete)).toThrow(/cobertura/);
  });

  it('keeps a documented zero distinct from unavailable data', () => {
    const changed = structuredClone(raw);
    changed.countries.BRA.population.value = 0;
    expect(readCountryReference(changed).byCode.get('BRA')?.population?.value).toBe(0);
    changed.countries.BRA.population = null;
    expect(readCountryReference(changed).byCode.get('BRA')?.population).toBeNull();
  });
});

describe('local reference loader', () => {
  it('shares one packaged fetch and keeps it alive when another consumer cancels', async () => {
    vi.resetModules();
    let finish!: (response: Response) => void;
    const fetcher = vi.fn(() => new Promise<Response>((resolve) => { finish = resolve; }));
    vi.stubGlobal('fetch', fetcher);
    const { loadCountryReference, cachedCountryReference } = await import('./country-reference');
    const abort = new AbortController();
    const cancelled = loadCountryReference(abort.signal).catch((error: unknown) => error);
    const retained = loadCountryReference();
    abort.abort();
    finish(new Response(JSON.stringify(raw), { status: 200 }));
    expect(await cancelled).toMatchObject({ name: 'AbortError' });
    const catalog = await retained;
    expect(catalog.byCode.get('BRA')?.population?.value).toBe(212812405);
    expect(cachedCountryReference()).toBe(catalog);
    expect(await loadCountryReference()).toBe(catalog);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith(`${import.meta.env.BASE_URL}data/country-reference.json`);
    await expect(loadCountryReference(abort.signal)).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('allows another attempt after a missing or malformed packaged snapshot', async () => {
    vi.resetModules();
    const fetcher = vi.fn().mockResolvedValueOnce(new Response('', { status: 404 }))
      .mockResolvedValueOnce(new Response('{}', { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(raw), { status: 200 }));
    vi.stubGlobal('fetch', fetcher);
    const { loadCountryReference } = await import('./country-reference');
    await expect(loadCountryReference()).rejects.toThrow(/locais/);
    await expect(loadCountryReference()).rejects.toThrow(/inválido/);
    expect((await loadCountryReference()).byCode.size).toBe(216);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });
});
