import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sourceId = 'world-bank-wdi';
const outputFile = resolve(root, 'assets/data/country-reference.json');
const cacheDefault = resolve(process.env.LOCALAPPDATA || homedir(), 'AtlasOfInfluence/cache/country-reference-2026-10-22');
const catalogFile = 'assets/data/country-catalog/catalog.json';
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const jsonBytes = (value) => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
const aliases = { KOS: 'XKX', PSX: 'PSE', SDS: 'SSD' };

export const indicatorDefinitions = {
  population: { code: 'SP.POP.TOTL', name: 'População total', unit: 'people', description: 'População residente total, em pessoas, segundo a série WDI.' },
  gdp: { code: 'NY.GDP.MKTP.CD', name: 'PIB nominal', unit: 'current USD', description: 'Produto interno bruto anual a preços correntes, convertido em dólares dos Estados Unidos.' },
  gdpPerCapita: { code: 'NY.GDP.PCAP.CD', name: 'PIB nominal por habitante', unit: 'current USD/person', description: 'PIB anual por habitante a preços correntes. Não representa salário, renda domiciliar ou patrimônio.' },
  area: { code: 'AG.SRF.TOTL.K2', name: 'Área de superfície', unit: 'km²', description: 'Área de superfície, incluindo águas interiores, conforme a definição WDI/FAO. Não é área calculada dos polígonos do mapa.' },
};

const requests = [
  { id: 'countries', filename: 'countries.json', url: 'https://api.worldbank.org/v2/country?format=json&per_page=400' },
  ...Object.values(indicatorDefinitions).flatMap(({ code }) => [
    { id: `values-${code}`, filename: `values-${code}.json`, url: `https://api.worldbank.org/v2/country/all/indicator/${code}?format=json&per_page=400&source=2&mrnev=1&footnote=y` },
    { id: `metadata-${code}`, filename: `metadata-${code}.json`, url: `https://api.worldbank.org/v2/indicator/${code}?format=json&source=2` },
  ]),
];

function apiRows(payload, label) {
  assert.ok(Array.isArray(payload) && payload.length === 2 && Array.isArray(payload[1]), `${label}: invalid World Bank response`);
  assert.equal(Number(payload[0].pages), 1, `${label}: pagination requires review`);
  assert.equal(Number(payload[0].total), payload[1].length, `${label}: incomplete response`);
  return payload[1];
}

export function buildCountryReference(snapshots, catalog, catalogProvenance) {
  const rawCountries = apiRows(snapshots.countries.data, 'countries');
  const excluded = rawCountries.filter((country) => country.region.id === 'NA' || country.id === 'CHI');
  const eligible = rawCountries.filter((country) => country.region.id !== 'NA' && country.id !== 'CHI');
  const countries = {};
  for (const country of eligible.sort((a, b) => a.id.localeCompare(b.id))) {
    assert.match(country.id, /^[A-Z]{3}$/);
    assert.ok(!countries[country.id], `Duplicate country ${country.id}`);
    countries[country.id] = {
      iso3: country.id === 'XKX' ? null : country.id,
      worldBankCode: country.id,
      name: country.name,
      population: null, gdp: null, gdpPerCapita: null, area: null,
      ...(country.id === 'XKX' ? { codeNote: 'XKX é identificador do Banco Mundial para Kosovo; não é código ISO 3166-1 oficialmente atribuído.' } : {}),
    };
  }

  const indicators = {};
  for (const [key, definition] of Object.entries(indicatorDefinitions)) {
    const metadata = apiRows(snapshots[`metadata-${definition.code}`].data, `metadata-${definition.code}`);
    assert.equal(metadata.length, 1);
    assert.equal(metadata[0].id, definition.code);
    assert.equal(metadata[0].source.id, '2');
    indicators[key] = {
      ...definition,
      source: sourceId,
      sourceName: metadata[0].name,
      url: `https://data.worldbank.org/indicator/${definition.code}`,
      upstreamSources: metadata[0].sourceOrganization,
      license: 'CC-BY-4.0',
    };
    const seen = new Set();
    for (const row of apiRows(snapshots[`values-${definition.code}`].data, definition.code)) {
      assert.equal(row.indicator.id, definition.code);
      const country = countries[row.countryiso3code];
      if (!country) continue;
      assert.ok(!seen.has(row.countryiso3code), `${definition.code}: duplicate latest observation`);
      seen.add(row.countryiso3code);
      if (row.value === null) continue;
      assert.ok(Number.isFinite(row.value) && row.value > 0);
      assert.match(row.date, /^\d{4}$/);
      country[key] = {
        value: row.value, year: Number(row.date), source: sourceId, unit: definition.unit,
        ...(row.obs_status ? { observationStatus: row.obs_status } : {}),
        ...(row.footnote ? { footnote: row.footnote } : {}),
      };
    }
  }

  // Preserve the upstream value in the audit trail, but do not present an unresolved
  // discrepancy as a geographic fact. No value from another year is substituted.
  const qualityExclusions = [];
  if (countries.CAN.area?.value > 12_000_000) {
    qualityExclusions.push({
      countryCode: 'CAN', indicator: 'area', observation: countries.CAN.area,
      reason: 'A série WDI retorna 15.634.410 km² em 2024, enquanto a fonte oficial canadense informa 9.984.670 km² para território terrestre e águas interiores. A diferença de escopo não foi esclarecida. A observação foi retida para revisão e não é exibida como área territorial.',
      comparison: { value: 9_984_670, year: 2025, unit: 'km²', scope: 'National terrestrial', source: 'Environment and Climate Change Canada — Canadian Protected and Conserved Areas Database', url: 'https://www.canada.ca/en/environment-climate-change/services/national-wildlife-areas/protected-conserved-areas-database.html' },
    });
    countries.CAN.area = null;
    countries.CAN.metricNotes = { area: 'Área indisponível nesta referência por divergência de escopo entre fontes oficiais; ver provenance.qualityExclusions.' };
  }
  if (countries.BMU.area?.value > 1_000) {
    qualityExclusions.push({
      countryCode: 'BMU', indicator: 'area', observation: countries.BMU.area,
      reason: 'A série WDI retorna 4.290 km² em 2024; publicações do Governo de Bermuda indicam aproximadamente 54 km² de terra. A diferença de escopo não foi esclarecida. A observação foi retida para revisão e não é exibida como área territorial.',
      comparison: { value: 54.4, year: 2008, unit: 'km²', scope: 'Land area', source: 'Government of Bermuda — Environmental Statistics Compendium 2020, Department of Planning', url: 'https://www.gov.bm/sites/default/files/2020_Environmental_Statistics_Compendium_Report_0.pdf' },
      additionalSourceUrl: 'https://www.gov.bm/articles/introduction-marine-resources-enforcement-strategy',
    });
    countries.BMU.area = null;
    countries.BMU.metricNotes = { area: 'Área indisponível nesta referência por divergência de escopo entre fontes oficiais; ver provenance.qualityExclusions.' };
  }

  const mapCodeToCountryCode = {};
  for (const country of [...catalog.countries].sort((a, b) => a.code.localeCompare(b.code))) {
    const candidate = aliases[country.code] || country.code;
    mapCodeToCountryCode[country.code] = countries[candidate] ? candidate : null;
  }
  const generatedAt = Object.values(snapshots).map((snapshot) => snapshot.provenance.retrievedAt).sort().at(-1);
  const coverage = {
    countries: Object.keys(countries).length,
    mappedCatalogUnits: Object.values(mapCodeToCountryCode).filter(Boolean).length,
    catalogUnits: Object.keys(mapCodeToCountryCode).length,
    indicators: Object.fromEntries(Object.keys(indicators).map((key) => {
      const observations = Object.values(countries).map((country) => country[key]).filter(Boolean);
      const years = observations.map((observation) => observation.year);
      return [key, { available: observations.length, missing: Object.keys(countries).length - observations.length, oldestYear: Math.min(...years), newestYear: Math.max(...years) }];
    })),
  };
  const result = {
    schemaVersion: 1, generatedAt,
    source: {
      id: sourceId, name: 'The World Bank — World Development Indicators',
      url: 'https://data.worldbank.org/', apiSourceId: '2', license: 'CC-BY-4.0',
      licenseUrl: 'https://data.worldbank.org/summary-terms-of-use',
      attribution: 'The World Bank: World Development Indicators; fornecedores originais identificados em indicators.*.upstreamSources.',
    },
    selection: {
      rule: 'Última observação não nula de cada país e indicador retornada por mrnev=1; anos podem diferir. Sem interpolação, previsão própria ou substituição por zero.',
      countryFilter: 'Excluir region.id=NA (agregados WDI) e CHI (Channel Islands, agrupamento de Jersey e Guernsey).',
      codeStandard: 'Chaves de três letras do Banco Mundial, compatíveis com ISO 3166-1 salvo XKX, explicitado com iso3=null.',
      excludedCodes: excluded.map((country) => country.id).sort(),
      territorialScope: 'Cobertura estatística da fonte; valores nacionais não são atribuídos a territórios sem observação própria. Diferenças de limites entre fonte e mapa não são resolvidas por este arquivo.',
    },
    indicators, coverage,
    provenance: {
      requests: requests.map((request) => snapshots[request.id].provenance),
      catalog: catalogProvenance,
      qualityExclusions,
    },
    mapCodeToCountryCode, countries,
  };
  validateCountryReference(result);
  return result;
}

export function validateCountryReference(data) {
  assert.equal(data.schemaVersion, 1);
  assert.ok(Number.isFinite(Date.parse(data.generatedAt)));
  assert.equal(data.source.id, sourceId);
  const countries = Object.entries(data.countries);
  assert.ok(countries.length >= 200 && countries.length <= 250, 'Unexpected country coverage');
  assert.equal(countries.length, data.coverage.countries);
  for (const code of data.selection.excludedCodes) assert.ok(!Object.hasOwn(data.countries, code), `${code}: aggregate included`);
  assert.ok(!data.countries.WLD && !data.countries.CHI);
  for (const [code, country] of countries) {
    assert.match(code, /^[A-Z]{3}$/);
    assert.equal(country.worldBankCode, code);
    assert.equal(country.iso3, code === 'XKX' ? null : code);
    assert.ok(typeof country.name === 'string' && country.name.length > 0);
    for (const [key, definition] of Object.entries(indicatorDefinitions)) {
      assert.ok(Object.hasOwn(country, key), `${code}: missing ${key} field`);
      const observation = country[key];
      if (observation === null) continue;
      assert.ok(Number.isFinite(observation.value) && observation.value > 0);
      assert.ok(Number.isInteger(observation.year) && observation.year >= 1960 && observation.year <= Number(data.generatedAt.slice(0, 4)));
      assert.equal(observation.source, sourceId);
      assert.equal(observation.unit, definition.unit);
      if (key === 'population') assert.ok(Number.isSafeInteger(observation.value), `${code}: population must be persons, not millions`);
    }
  }
  assert.ok(data.countries.BRA.population.value > 200_000_000 && data.countries.BRA.population.value < 250_000_000, 'Brazil population scale is invalid');
  for (const code of Object.values(data.mapCodeToCountryCode)) assert.ok(code === null || Object.hasOwn(data.countries, code));
  for (const [alias, code] of Object.entries(aliases)) assert.equal(data.mapCodeToCountryCode[alias], code);
  for (const code of ['BRI', 'KAB', 'CLP', 'IOA', 'CSI', 'ATC', 'TWN']) assert.equal(data.mapCodeToCountryCode[code], null, `${code}: do not inherit parent country statistics`);
  assert.equal(Object.keys(data.mapCodeToCountryCode).length, data.coverage.catalogUnits);
  assert.equal(Object.values(data.mapCodeToCountryCode).filter(Boolean).length, data.coverage.mappedCatalogUnits);
  for (const key of Object.keys(indicatorDefinitions)) {
    const observations = countries.map(([, country]) => country[key]).filter(Boolean);
    assert.equal(observations.length, data.coverage.indicators[key].available);
    assert.equal(countries.length - observations.length, data.coverage.indicators[key].missing);
    assert.equal(Math.min(...observations.map((observation) => observation.year)), data.coverage.indicators[key].oldestYear);
    assert.equal(Math.max(...observations.map((observation) => observation.year)), data.coverage.indicators[key].newestYear);
  }
  assert.equal(data.provenance.requests.length, requests.length);
  for (const request of data.provenance.requests) {
    assert.match(request.sha256, /^[a-f0-9]{64}$/);
    assert.ok(Number.isInteger(request.bytes) && request.bytes > 0 && request.bytes <= 2_000_000);
    assert.ok(Number.isFinite(Date.parse(request.retrievedAt)));
    assert.ok(request.url.startsWith('https://api.worldbank.org/v2/'));
  }
  for (const exclusion of data.provenance.qualityExclusions ?? []) {
    assert.equal(data.countries[exclusion.countryCode][exclusion.indicator], null, 'Retained quality exclusion must not appear as a UI observation');
    assert.ok(exclusion.reason.length > 0);
    assert.ok(Number.isFinite(exclusion.observation.value));
    assert.ok(data.countries[exclusion.countryCode].metricNotes[exclusion.indicator]);
  }
  return data.coverage;
}

async function loadSnapshot(request, cacheDirectory, refresh) {
  const path = resolve(cacheDirectory, request.filename);
  const metaPath = `${path}.metadata.json`;
  if (refresh) {
    const response = await fetch(request.url, { signal: AbortSignal.timeout(25_000), headers: { Accept: 'application/json' } });
    assert.ok(response.ok, `${request.id}: HTTP ${response.status}`);
    const chunks = [];
    let length = 0;
    for await (const chunk of response.body) {
      length += chunk.length;
      assert.ok(length <= 2_000_000, `${request.id}: response exceeds authoring budget`);
      chunks.push(chunk);
    }
    const bytes = Buffer.concat(chunks);
    const data = JSON.parse(bytes.toString('utf8'));
    apiRows(data, request.id);
    const provenance = {
      id: request.id, url: request.url, cacheFile: request.filename,
      retrievedAt: new Date().toISOString(), sha256: digest(bytes), bytes: bytes.length,
      ...(data[0].lastupdated ? { sourceLastUpdated: data[0].lastupdated } : {}),
    };
    await mkdir(cacheDirectory, { recursive: true });
    await writeFile(path, bytes);
    await writeFile(metaPath, jsonBytes(provenance));
    return { data, provenance };
  }
  const bytes = await readFile(path);
  const provenance = JSON.parse(await readFile(metaPath, 'utf8'));
  assert.equal(provenance.url, request.url, `${request.id}: cache URL mismatch`);
  assert.equal(provenance.sha256, digest(bytes), `${request.id}: cache hash mismatch`);
  assert.equal(provenance.bytes, bytes.length);
  return { data: JSON.parse(bytes.toString('utf8')), provenance };
}

async function main() {
  const args = process.argv.slice(2);
  const option = (name, fallback) => { const index = args.indexOf(name); return index < 0 ? fallback : args[index + 1]; };
  const destination = resolve(option('--output', outputFile));
  const cacheDirectory = resolve(option('--cache-dir', cacheDefault));
  const refresh = args.includes('--refresh');
  const prepare = refresh || args.includes('--from-cache');
  if (!prepare) {
    const bytes = await readFile(destination);
    const data = JSON.parse(bytes.toString('utf8'));
    const coverage = validateCountryReference(data);
    console.log(JSON.stringify({ mode: 'offline-verify', file: destination, sha256: digest(bytes), bytes: bytes.length, ...coverage }));
    return;
  }
  const snapshots = {};
  // Authoring only: small requests in bounded pairs, never a runtime dependency.
  for (let index = 0; index < requests.length; index += 2) {
    const pair = requests.slice(index, index + 2);
    const values = await Promise.all(pair.map((request) => loadSnapshot(request, cacheDirectory, refresh)));
    pair.forEach((request, offset) => { snapshots[request.id] = values[offset]; });
  }
  const catalogBytes = await readFile(resolve(root, catalogFile));
  const catalog = JSON.parse(catalogBytes.toString('utf8'));
  const data = buildCountryReference(snapshots, catalog, { file: catalogFile, sha256: digest(catalogBytes), bytes: catalogBytes.length });
  const bytes = jsonBytes(data);
  await mkdir(dirname(destination), { recursive: true });
  await writeFile(destination, bytes);
  console.log(JSON.stringify({ mode: refresh ? 'authoring-refresh' : 'offline-from-cache', file: destination, cacheDirectory, sha256: digest(bytes), bytes: bytes.length, ...data.coverage }));
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
