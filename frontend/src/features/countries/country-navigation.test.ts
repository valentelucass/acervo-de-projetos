import { describe, expect, it } from 'vitest';
import { countryChoices, fallbackGeography, filterCountries, readMapCountries } from './country-navigation';
import { previewSnapshot } from '../../core/native/preview';

describe('country navigation without inventing scenario data', () => {
  it('keeps reference facts when merging the four simulated countries', () => {
    const brazil = { ...fallbackGeography('BRA', 'Brazil'), capital: 'Brasília' };
    const mexico = fallbackGeography('MEX', 'Mexico');
    const choices = countryChoices([brazil, mexico], previewSnapshot.countries);
    expect(choices).toHaveLength(5);
    expect(choices.find((country) => country.code === 'BRA')).toBe(brazil);
    expect(filterCountries(choices, '', 'scenario', new Set(previewSnapshot.countries.map((country) => country.code))))
      .toHaveLength(4);
    expect(choices.find((country) => country.code === 'MEX')).not.toHaveProperty('population');
  });

  it('finds accented names, source names, capitals and codes with one search', () => {
    const choices = [{ ...fallbackGeography('BRA', 'Brazil'), capital: 'Brasília' }, fallbackGeography('CUB', 'Cuba')];
    for (const query of ['  BRASÍLIA ', 'brasilia', 'Brazil', 'bra']) {
      expect(filterCountries(choices, query, 'all', new Set()).map((country) => country.code)).toEqual(['BRA']);
    }
    expect(filterCountries(choices, 'Brasília', 'scenario', new Set(['CUB']))).toEqual([]);
  });

  it('recovers geographic selection from map data without claiming facts or flags', () => {
    const countries = readMapCountries({ features: [{ properties: { code: 'MEX', name: 'Mexico' } },
      { properties: { code: 'MEX', name: 'Mexico' } }, { properties: { name: 'Broken feature' } }] });
    expect(countries).toHaveLength(1);
    expect(countries[0]).toMatchObject({ code: 'MEX', sourceIds: [], flag: { status: 'unavailable' } });
    expect(countries[0]).not.toHaveProperty('capital');
    expect(() => readMapCountries({ features: [] })).toThrow();
  });
});
