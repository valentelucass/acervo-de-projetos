import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CountryFlag } from './country-flag';
import { countryFlagUrl, readCountryCatalog } from './country-catalog';
import type { CountryCatalog, CountryCatalogEntry } from './country-catalog';

type CatalogData = Omit<CountryCatalog, 'byCode'>;
const fixture = (): CatalogData => JSON.parse(readFileSync(new URL('../../../public/country-catalog/catalog.json', import.meta.url), 'utf8')) as CatalogData;
const raw = fixture();
const changeFirst = (patch: Partial<CountryCatalogEntry>) => ({ ...raw,
  countries: raw.countries.map((entry, index) => index === 0 ? { ...entry, ...patch } : entry) });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('packaged geographic catalog', () => {
  it('matches exactly all 258 selectable geographic units, without duplicates or parent profiles', () => {
    const map = JSON.parse(readFileSync(new URL('../../../public/maps/world.json', import.meta.url), 'utf8')) as {
      features: { properties: { code: string } }[] };
    const catalog = readCountryCatalog(raw);
    expect([...catalog.byCode.keys()].sort()).toEqual(map.features.map((entry) => entry.properties.code).sort());
    expect(catalog.countries).toHaveLength(258);
    expect(catalog.byCode.get('BRA')?.capital).toBe('Brasília');
    expect(catalog.byCode.get('SDS')?.namePt).toBe('Sudão do Sul');
    expect(catalog.byCode.get('BRI')?.capital).toBeUndefined();
    expect(catalog.byCode.get('KAB')?.languages).toBeUndefined();
    expect(catalog.byCode.get('IOA')?.currencies).toBeUndefined();
  });

  it('uses documented explicit symbols and honest exceptions rather than code or sovereignty guesses', () => {
    const catalog = readCountryCatalog(raw);
    for (const [code, file] of Object.entries({ BRA: 'br', USA: 'us', CAN: 'ca', CUB: 'cu', FRA: 'fr', NOR: 'no',
      SDS: 'ss', PSX: 'ps', TWN: 'tw', KOS: 'xk', NCL: 'fr', SPM: 'fr', WLF: 'fr', ESB: 'gb',
      AFG: 'afghanistan-emirate', SOL: 'somaliland', CYN: 'cy-north', SAH: 'eh' })) {
      expect(catalog.byCode.get(code)?.flag.file).toBe(`flags/${file}.svg`);
    }
    expect(catalog.byCode.get('AFG')?.flag.alt).toContain('2021');
    expect(catalog.byCode.get('AFG')?.flag.alternatives?.[0].alt).toContain('2025');
    expect(catalog.byCode.get('AFG')?.flag.alternatives?.[0].file).toBe('flags/af.svg');
    for (const code of ['ATA', 'BRI', 'BRT', 'CNM', 'KAB', 'KAS', 'SPI', 'USG']) {
      expect(catalog.byCode.get(code)?.flag.status).toBe('not-applicable');
      expect(catalog.byCode.get(code)?.flag.note).toBeTruthy();
    }
    expect(catalog.countries.filter((entry) => entry.flag.status === 'available')).toHaveLength(246);
    expect(catalog.countries.filter((entry) => entry.flag.status === 'unavailable')).toHaveLength(0);
  });

  it('has every selected SVG locally with identical source bytes, declared hashes and no active/external content', () => {
    const files = new Set<string>();
    for (const country of readCountryCatalog(raw).countries) {
      for (const flag of [country.flag, ...(country.flag.alternatives ?? [])]) {
      if (!flag.file) continue;
      files.add(flag.file.replace('flags/', ''));
      const bytes = readFileSync(new URL(`../../../public/country-catalog/${flag.file}`, import.meta.url));
      expect(bytes.length).toBe(flag.bytes);
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(flag.sha256);
      const basename = flag.file.replace('flags/', '');
      const sourceDirectory = flag.sourceId === 'commons-afg' ? 'afghanistan-flags'
        : flag.sourceId?.startsWith('commons-') ? 'supplemental-flags' : 'flags-source';
      const source = readFileSync(new URL(`../../../../assets/data/country-catalog/${sourceDirectory}/${basename}`, import.meta.url));
      expect(bytes.equals(source)).toBe(true);
      expect(bytes.toString()).not.toMatch(/<(?:script|foreignObject|image|iframe|object)\b|\bon[a-z]+\s*=|<!ENTITY|<!DOCTYPE/i);
      for (const match of bytes.toString().matchAll(/(?:href\s*=\s*["']([^"']+)|url\(\s*["']?([^\s)'";]+))/gi)) {
        expect((match[1] ?? match[2]).startsWith('#')).toBe(true);
      }
      }
    }
    expect(files.size).toBe(234);
    expect(readdirSync(new URL('../../../public/country-catalog/flags', import.meta.url)).sort()).toEqual([...files].sort());
    const syria = readFileSync(new URL('../../../public/country-catalog/flags/sy.svg', import.meta.url), 'utf8');
    expect(syria).toContain('#007a3d');
    expect(syria).toContain('#ce1126');
  });

  it('keeps demographic/simulation indicators and undated numeric areas out of geographic facts', () => {
    for (const country of readCountryCatalog(raw).countries) {
      for (const key of ['population', 'gdp', 'balances', 'treasury', 'profile', 'areaKm2']) expect(country).not.toHaveProperty(key);
    }
    const catalog = readCountryCatalog(raw);
    expect(catalog.byCode.get('CUB')?.currencies).toEqual(['Peso cubano (CUP)']);
    expect(catalog.byCode.get('BGR')?.currencies).toEqual(['Euro (EUR)']);
    expect(catalog.byCode.get('CMR')?.currencies?.some((currency) => currency.endsWith('(XAF)'))).toBe(true);
    const currencies = catalog.countries.flatMap((entry) => entry.currencies ?? []).join(' ');
    expect(currencies).not.toMatch(/\((?:BGN|CUC|HRK|SLL|ZWL)\)/);
    expect(catalog.sources.find((source) => source.id === 'ibge-countries')?.referenceDate).toBeNull();
    expect(catalog.sources.find((source) => source.id === 'six-currencies')?.referenceDate).toBe('2026-09-17');
  });

  it('rejects incomplete/duplicate catalogs, untraceable data, simulation fields and numeric areas without a year', () => {
    expect(() => readCountryCatalog({ ...raw, countries: raw.countries.slice(1) })).toThrow(/incompleto/);
    expect(() => readCountryCatalog({ ...raw, countries: [raw.countries[0], ...raw.countries.slice(0, -1)] })).toThrow();
    expect(() => readCountryCatalog(changeFirst({ sourceIds: ['unknown'] }))).toThrow();
    expect(() => readCountryCatalog(changeFirst({ areaKm2: 123 }))).toThrow(/ano/);
    expect(() => readCountryCatalog({ ...raw, countries: [{ ...raw.countries[0], population: 123 }, ...raw.countries.slice(1)] })).toThrow(/simulação/);
  });

  it('rejects remote/traversing flag files and forbids a guessed file on unavailable symbols', () => {
    const first = raw.countries[0];
    for (const file of ['https://example.com/br.svg', '../br.svg', 'flags/%2e%2e/br.svg', 'flags/br.svg?x=1']) {
      expect(() => readCountryCatalog(changeFirst({ flag: { ...first.flag, file } }))).toThrow();
      expect(countryFlagUrl({ ...first.flag, file })).toBeUndefined();
    }
    expect(() => readCountryCatalog(changeFirst({ flag: { ...first.flag, status: 'unavailable', file: 'flags/af.svg' } }))).toThrow();
  });
});

describe('local loading and presentation', () => {
  it('coalesces local fetches, isolates caller cancellation and reuses the parsed catalog', async () => {
    vi.resetModules();
    let finish!: (response: Response) => void;
    const waiting = new Promise<Response>((resolve) => { finish = resolve; });
    const fetcher = vi.fn((input: unknown) => { void input; return waiting; }); vi.stubGlobal('fetch', fetcher);
    const { loadCountryCatalog } = await import('./country-catalog');
    const abort = new AbortController();
    const first = loadCountryCatalog(abort.signal).catch((error: unknown) => error);
    const second = loadCountryCatalog();
    abort.abort(); finish(new Response(JSON.stringify(raw), { status: 200 }));
    expect(await first).toMatchObject({ name: 'AbortError' });
    const catalog = await second;
    expect(catalog.byCode.size).toBe(258);
    expect(await loadCountryCatalog()).toBe(catalog);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0][0]).toBe(`${import.meta.env.BASE_URL}country-catalog/catalog.json`);
    await expect(loadCountryCatalog(abort.signal)).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('allows retry after the packaged asset fails instead of caching a permanent error', async () => {
    vi.resetModules();
    const fetcher = vi.fn().mockResolvedValueOnce(new Response('', { status: 404 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(raw), { status: 200 }));
    vi.stubGlobal('fetch', fetcher);
    const { loadCountryCatalog } = await import('./country-catalog');
    await expect(loadCountryCatalog()).rejects.toThrow(/local/);
    expect((await loadCountryCatalog()).byCode.size).toBe(258);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('renders accessible local flags, decorative images and a neutral fallback without another country flag', () => {
    const brazil = readCountryCatalog(raw).byCode.get('BRA')!;
    const specialArea = readCountryCatalog(raw).byCode.get('BRI')!;
    const flag = renderToStaticMarkup(createElement(CountryFlag, { code: 'BRA', country: brazil }));
    expect(flag).toContain('country-catalog/flags/br.svg');
    expect(flag).toContain('alt="Bandeira exibida para Brasil"');
    const decorative = renderToStaticMarkup(createElement(CountryFlag, { code: 'BRA', country: brazil, decorative: true }));
    expect(decorative).toContain('alt=""'); expect(decorative).toContain('aria-hidden="true"');
    const missing = renderToStaticMarkup(createElement(CountryFlag, { code: 'BRI', country: specialArea }));
    expect(missing).toContain('role="img"'); expect(missing).toContain('aria-label='); expect(missing).not.toContain('<img');
    const mismatched = renderToStaticMarkup(createElement(CountryFlag, { code: 'CHN', country: brazil }));
    expect(mismatched).not.toContain('br.svg'); expect(mismatched).toContain('CHN');
  });
});
