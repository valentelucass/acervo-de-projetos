import type { Country } from '../../core/native/bridge';
import type { CountryCatalogEntry } from './country-catalog';
import { countryDisplayName } from './country-presentation';

export type CountryFilter = 'all' | 'scenario';
export function geographicName(country: Pick<CountryCatalogEntry, 'code' | 'name' | 'namePt'>): string {
  return countryDisplayName(country.code, country.name, country.namePt);
}
function normalizeSearch(value: string): string {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-BR');
}
export function fallbackGeography(code: string, name = code, namePt?: string): CountryCatalogEntry {
  return { code, name, namePt, flag: { status: 'unavailable', alt: `Bandeira de ${name}` }, sourceIds: [] };
}
// Keep map selection available if the optional local facts catalog cannot be read.
export function readMapCountries(data: unknown): CountryCatalogEntry[] {
  if (!data || typeof data !== 'object' || !('features' in data) || !Array.isArray(data.features)) throw new Error('Catálogo geográfico inválido.');
  const unique = new Map<string, CountryCatalogEntry>();
  for (const feature of data.features) {
    const properties = feature?.properties;
    if (!properties || typeof properties.code !== 'string' || !properties.code || typeof properties.name !== 'string' || !properties.name) continue;
    unique.set(properties.code, fallbackGeography(properties.code, properties.name,
      typeof properties.namePt === 'string' ? properties.namePt : undefined));
  }
  if (unique.size === 0) throw new Error('Catálogo geográfico vazio.');
  return [...unique.values()];
}
export function countryChoices(geographies: readonly CountryCatalogEntry[], countries: readonly Country[]): CountryCatalogEntry[] {
  const byCode = new Map(geographies.map((country) => [country.code, country]));
  for (const country of countries) if (!byCode.has(country.code)) byCode.set(country.code, fallbackGeography(country.code, country.name));
  return [...byCode.values()].sort((a, b) => geographicName(a).localeCompare(geographicName(b), 'pt-BR'));
}
export function filterCountries(countries: readonly CountryCatalogEntry[], query: string, filter: CountryFilter,
  simulatedCodes: ReadonlySet<string>): CountryCatalogEntry[] {
  const search = normalizeSearch(query.trim());
  return countries.filter((country) => (filter === 'all' || simulatedCodes.has(country.code))
    && normalizeSearch(`${geographicName(country)} ${country.name} ${country.code} ${country.capital ?? ''}`).includes(search));
}
