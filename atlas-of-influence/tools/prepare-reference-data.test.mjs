import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateCountryReference } from './prepare-country-reference.mjs';
import { buildBrazilHouseholdIncome, validateBrazilHouseholdIncome } from './prepare-brazil-household-income.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = async (path) => JSON.parse(await readFile(resolve(root, path), 'utf8'));
const countries = await readJson('assets/data/country-reference.json');
const income = await readJson('assets/data/brazil-household-income-2025.json');

test('published reference keeps persons, years, units and explicit missing values', () => {
  const coverage = validateCountryReference(countries);
  assert.equal(coverage.countries, 216);
  assert.equal(coverage.indicators.population.available, 216);
  assert.deepEqual(countries.countries.BRA.population, { value: 212812405, year: 2025, source: 'world-bank-wdi', unit: 'people' });
  assert.equal(countries.countries.CUB.gdp.year, 2020);
  assert.equal(countries.countries.ERI.gdp.year, 2011);
  assert.equal(countries.countries.PRK.gdp, null);
  assert.equal(countries.countries.XKX.area, null);
  assert.equal(countries.countries.CAN.population.footnote, 'Preliminary.');
});

test('special territories do not inherit their sovereign country totals', () => {
  assert.equal(countries.mapCodeToCountryCode.BRA, 'BRA');
  assert.equal(countries.mapCodeToCountryCode.BRI, null);
  assert.equal(countries.mapCodeToCountryCode.KAB, null);
  assert.equal(countries.mapCodeToCountryCode.IOA, null);
  assert.equal(countries.mapCodeToCountryCode.CLP, null);
  assert.equal(countries.mapCodeToCountryCode.KOS, 'XKX');
  assert.equal(countries.mapCodeToCountryCode.PSX, 'PSE');
  assert.equal(countries.mapCodeToCountryCode.SDS, 'SSD');
  assert.equal(countries.countries.XKX.iso3, null);
  assert.equal(countries.countries.WLD, undefined);
  assert.equal(countries.countries.CHI, undefined);
});

test('ambiguous upstream surface areas remain auditable without becoming displayed facts', () => {
  for (const [code, rawValue] of [['CAN', 15634410], ['BMU', 4290]]) {
    assert.equal(countries.countries[code].area, null);
    const retained = countries.provenance.qualityExclusions.find((row) => row.countryCode === code && row.indicator === 'area');
    assert.equal(retained.observation.value, rawValue);
    assert.equal(retained.observation.year, 2024);
    assert.equal(retained.observation.source, 'world-bank-wdi');
    assert.ok(retained.comparison.url.startsWith('https://'));
  }
});

test('invalid population scale and fabricated zero do not pass the reference gate', () => {
  const scaleError = structuredClone(countries);
  scaleError.countries.BRA.population.value = 12_000_000;
  assert.throws(() => validateCountryReference(scaleError), /Brazil population scale/);
  const fabricatedZero = structuredClone(countries);
  fabricatedZero.countries.PRK.gdp = { value: 0, year: 2025, source: 'world-bank-wdi', unit: 'current USD' };
  assert.throws(() => validateCountryReference(fabricatedZero));
});

test('all 27 official income rows resolve exactly to the current Brazil map identities', async () => {
  const mapBytes = await readFile(resolve(root, 'assets/maps/generated/regions/BRA.json'));
  const rebuilt = buildBrazilHouseholdIncome(JSON.parse(mapBytes.toString('utf8')), mapBytes.length);
  assert.deepEqual(rebuilt, income);
  assert.equal(validateBrazilHouseholdIncome(income).federativeUnits, 27);
  assert.equal(income.regions.SP.householdIncomePerCapita.value, 2956);
  assert.equal(income.regions.MA.householdIncomePerCapita.value, 1219);
  assert.equal(income.regions.DF.householdIncomePerCapita.value, 4538);
  assert.equal(income.national.value, 2316);
});

test('Roraima statistical income is distinct from the judicial fiscal reference', () => {
  assert.equal(income.regions.RR.householdIncomePerCapita.value, 1878);
  assert.equal(income.regions.RR.judicialFiscalReference.value, 1764);
  assert.equal(income.regions.RR.judicialFiscalReference.isStatisticalObservation, false);
  const wrongValue = structuredClone(income);
  wrongValue.regions.RR.householdIncomePerCapita.value = 1764;
  assert.throws(() => validateBrazilHouseholdIncome(wrongValue));
  const wrongUnit = structuredClone(income);
  wrongUnit.regions.SP.householdIncomePerCapita.unit = 'current USD/person';
  assert.throws(() => validateBrazilHouseholdIncome(wrongUnit));
});
