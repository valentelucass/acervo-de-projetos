import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import incomeFixture from '../../../../assets/data/brazil-household-income-2025.json';
import { formatRegionalIncome, parseRegionalIndicators, regionIncome, regionalIncomeClass,
  regionalIncomeClasses, regionalIncomeColor, regionalIncomeGradient, regionalIncomeLabel,
  regionalIncomeLayer, regionalIncomeNoDataColor } from './regional-indicators';

function altered(path: string, value: unknown): unknown {
  const raw = structuredClone(incomeFixture) as unknown as Record<string, unknown>;
  const parts = path.split('.');
  let current = raw;
  for (const part of parts.slice(0, -1)) current = current[part] as Record<string, unknown>;
  current[parts[parts.length - 1]] = value;
  return raw;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('documented Brazilian UF income', () => {
  it('reads all 27 authored observations with source, date, nominal currency and a separate national reference', () => {
    const catalog = parseRegionalIndicators(incomeFixture);
    expect(catalog.year).toBe(2025);
    expect(catalog.countryCode).toBe('BRA');
    expect(catalog.indicator.id).toBe('householdIncomePerCapita');
    expect(catalog.indicator.priceBasis).toBe('nominal');
    expect(catalog.indicator.unit).toBe('BRL/person/month');
    expect(catalog.source.url).toBe('https://www.ibge.gov.br/biblioteca/visualizacao/periodicos/3100/rdpc_2025.pdf');
    expect(catalog.source.publishedAt).toBe('2026-02-27');
    expect(Object.keys(catalog.regions)).toHaveLength(27);
    expect(Object.keys(catalog.regionIdToUf)).toHaveLength(27);
    expect(catalog.national.value).toBe(2316);
    expect(regionIncome(catalog, 'BRA-1311')?.value).toBe(2956);
    expect(regionIncome(catalog, 'BRA-593')?.value).toBe(1219);
    expect(regionIncome(catalog, 'BRA-599')?.value).toBe(4538);
    expect(regionalIncomeLayer).toBe(7);
    expect(regionalIncomeLabel).toBe('Renda por UF');
  });

  it('binds each metric to the exact packaged geography, independent of feature iteration order', () => {
    const geography = JSON.parse(readFileSync(new URL('../../../../assets/maps/generated/regions/BRA.json', import.meta.url), 'utf8')) as {
      features: { id: string; properties: { ufCode: string; isoCode: string; ibgeCode: string } }[];
    };
    const catalog = parseRegionalIndicators(incomeFixture);
    expect(geography.features).toHaveLength(27);
    for (const feature of [...geography.features].reverse()) {
      const state = catalog.regions[feature.properties.ufCode];
      expect(state.regionId).toBe(feature.id);
      expect(state.ibgeCode).toBe(feature.properties.ibgeCode);
      expect(state.isoCode).toBe(feature.properties.isoCode);
      expect(regionIncome(catalog, feature.id)).toBe(state.householdIncomePerCapita);
    }
  });

  it('keeps the statistical Roraima observation distinct from its judicial fiscal reference', () => {
    const catalog = parseRegionalIndicators(incomeFixture);
    expect(regionIncome(catalog, 'BRA-670')?.value).toBe(1878);
    expect(catalog.regions.RR.judicialFiscalReference?.value).toBe(1764);
    expect(catalog.regions.RR.judicialFiscalReference?.isStatisticalObservation).toBe(false);
    expect(catalog.regions.RR.notes.join(' ')).toContain('1.764');
  });

  it('never lends country, municipality or unknown-region values from a national or neighboring observation', () => {
    const catalog = parseRegionalIndicators(incomeFixture);
    for (const id of ['BRA', 'SP', 'BR-SP', '3550308', 'USA-1311', 'BRA-99999', '', 'toString', '__proto__']) {
      expect(regionIncome(catalog, id)).toBeNull();
    }
    expect(regionIncome(null, 'BRA-1311')).toBeNull();
    expect(regionIncome(undefined, 'BRA-1311')).toBeNull();
  });

  it.each([
    ['schemaVersion', 2],
    ['countryCode', 'USA'],
    ['year', 2024],
    ['indicator.id', 'gdpPerCapita'],
    ['indicator.unit', 'USD/person/year'],
    ['indicator.currency', 'USD'],
    ['indicator.period', 'year'],
    ['indicator.priceBasis', 'real'],
    ['source.id', 'unverified-source'],
    ['source.publishedAt', '2025-02-27'],
    ['source.url', 'https://ibge.gov.br.example.com/source.pdf'],
    ['source.releaseUrl', 'http://www.ibge.gov.br/release'],
    ['national.year', 2024],
    ['national.source', 'another-source'],
    ['regions.SP.householdIncomePerCapita.unit', 'USD/person/month'],
    ['regions.SP.householdIncomePerCapita.year', 2026],
    ['regions.SP.householdIncomePerCapita.source', 'another-source'],
    ['regions.SP.householdIncomePerCapita.value', '2956'],
    ['regions.SP.householdIncomePerCapita.value', -1],
    ['regions.SP.householdIncomePerCapita.value', Infinity],
    ['regions.SP.householdIncomePerCapita.value', null],
    ['regions.SP.ufCode', 'RJ'],
    ['regions.SP.isoCode', 'BR-RJ'],
    ['regions.SP.ibgeCode', '33'],
    ['regions.SP.regionId', 'BRA-627'],
    ['regionIdToUf.BRA-1311', 'RJ'],
    ['regions.RR.judicialFiscalReference.isStatisticalObservation', true],
  ])('rejects an incompatible fact or identity at %s', (path, value) => {
    expect(() => parseRegionalIndicators(altered(path as string, value))).toThrow(/Catálogo de renda por UF inválido/);
  });

  it('rejects incomplete coverage and does not replace a missing metric with zero', () => {
    const raw = structuredClone(incomeFixture);
    delete (raw.regions as Record<string, unknown>).SP;
    expect(() => parseRegionalIndicators(raw)).toThrow(/27 UFs/);
    expect(() => parseRegionalIndicators(altered('regions.SP.householdIncomePerCapita', undefined))).toThrow();
    expect(() => parseRegionalIndicators(altered('regionIdToUf.BRA-1311', undefined))).toThrow();
    for (const value of [null, [], undefined, 'data']) expect(() => parseRegionalIndicators(value)).toThrow();
  });

  it('detects a consistently swapped geographic mapping rather than silently coloring another UF', () => {
    const raw = structuredClone(incomeFixture);
    raw.regions.SP.regionId = 'BRA-627';
    raw.regions.RJ.regionId = 'BRA-1311';
    raw.regionIdToUf['BRA-627'] = 'SP';
    raw.regionIdToUf['BRA-1311'] = 'RJ';
    expect(() => parseRegionalIndicators(raw)).toThrow(/regionId/);
  });

  it('preserves a real numeric zero and returns immutable independent observations', () => {
    const raw = structuredClone(incomeFixture);
    raw.regions.SP.householdIncomePerCapita.value = 0;
    const catalog = parseRegionalIndicators(raw);
    expect(regionIncome(catalog, 'BRA-1311')?.value).toBe(0);
    expect(regionalIncomeColor(regionIncome(catalog, 'BRA-1311')?.value)).not.toBe(regionalIncomeNoDataColor);
    raw.regions.SP.householdIncomePerCapita.value = 1234;
    expect(regionIncome(catalog, 'BRA-1311')?.value).toBe(0);
    for (const item of [catalog, catalog.indicator, catalog.source, catalog.national, catalog.regions,
      catalog.regionIdToUf, catalog.regions.SP, catalog.regions.SP.householdIncomePerCapita,
      catalog.regions.RR.notes, catalog.regions.RR.judicialFiscalReference]) {
      expect(Object.isFrozen(item)).toBe(true);
    }
  });
});

describe('independent BRL legend classes', () => {
  it('uses five explicit editorial currency bands with an open final interval', () => {
    expect(regionalIncomeClasses.map((entry) => [entry.min, entry.max])).toEqual([
      [0, 1500], [1500, 2000], [2000, 2500], [2500, 3000], [3000, null],
    ]);
    expect(regionalIncomeClasses.every((entry) => entry.label.includes('R$'))).toBe(true);
    expect(new Set(regionalIncomeClasses.map((entry) => entry.color)).size).toBe(5);
    expect(Object.isFrozen(regionalIncomeClasses)).toBe(true);
    expect(regionalIncomeClasses.every(Object.isFrozen)).toBe(true);
  });

  it('classifies exact boundaries and arbitrarily high finite income without clamping to a 0–100 index', () => {
    for (const entry of regionalIncomeClasses) {
      expect(regionalIncomeClass(entry.min)).toBe(entry);
      expect(regionalIncomeColor(entry.min)).toBe(entry.color);
      if (entry.max !== null) expect(regionalIncomeClass(entry.max - .01)).toBe(entry);
    }
    expect(regionalIncomeClass(100)?.id).toBe('under-1500');
    expect(regionalIncomeClass(2316)?.id).toBe('2000-2500');
    expect(regionalIncomeClass(4538)?.id).toBe('3000-plus');
    expect(regionalIncomeClass(Number.MAX_VALUE)?.id).toBe('3000-plus');
  });

  it('does not substitute zero for an unavailable or invalid income', () => {
    for (const value of [null, undefined, Number.NaN, Infinity, -Infinity, -1, '0', false]) {
      expect(regionalIncomeClass(value as number)).toBeNull();
      expect(regionalIncomeColor(value as number)).toBe(regionalIncomeNoDataColor);
      expect(formatRegionalIncome(value as number)).toBe('Sem dados');
    }
    expect(regionalIncomeClass(0)).toBe(regionalIncomeClasses[0]);
    expect(formatRegionalIncome(2956).replace(/\s/g, ' ')).toBe('R$ 2.956');
    expect(formatRegionalIncome(1499.99).replace(/\s/g, ' ')).toBe('R$ 1.499,99');
    expect(formatRegionalIncome(0).replace(/\s/g, ' ')).toBe('R$ 0');
  });

  it('exposes exactly the same five pigments in the legend and map', () => {
    const swatches = [...regionalIncomeGradient().matchAll(/#([a-f0-9]{6}) (\d+)% (\d+)%/g)];
    expect(swatches.map((match) => Number.parseInt(match[1], 16))).toEqual(regionalIncomeClasses.map((entry) => entry.color));
    expect(swatches.map((match) => [Number(match[2]), Number(match[3])])).toEqual([
      [0, 20], [20, 40], [40, 60], [60, 80], [80, 100],
    ]);
    expect(regionalIncomeClasses.some((entry) => entry.color === regionalIncomeNoDataColor)).toBe(false);
  });
});

describe('local regional indicator loading', () => {
  it('shares a single request and catalog between simultaneous map and legend consumers', async () => {
    vi.resetModules();
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => structuredClone(incomeFixture) });
    vi.stubGlobal('fetch', fetcher);
    const { loadRegionalIndicators } = await import('./regional-indicators');
    const first = loadRegionalIndicators(); const second = loadRegionalIndicators();
    expect(first).toBe(second);
    const [one, two] = await Promise.all([first, second]);
    expect(one).toBe(two);
    expect(await loadRegionalIndicators()).toBe(one);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith('data/brazil-household-income-2025.json');
  });

  it('keeps a failed local load explicit and does not expose fabricated replacement observations', async () => {
    vi.resetModules();
    const fetcher = vi.fn().mockResolvedValue({ ok: false, status: 404 });
    vi.stubGlobal('fetch', fetcher);
    const { loadRegionalIndicators } = await import('./regional-indicators');
    const first = loadRegionalIndicators();
    await expect(first).rejects.toThrow(/404/);
    expect(loadRegionalIndicators()).toBe(first);
    await expect(loadRegionalIndicators()).rejects.toThrow(/404/);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('propagates validation failure rather than caching an incompatible catalog as success', async () => {
    vi.resetModules();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => altered('year', 2024) }));
    const { loadRegionalIndicators } = await import('./regional-indicators');
    await expect(loadRegionalIndicators()).rejects.toThrow(/year/);
  });
});
