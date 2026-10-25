/** Factual observations are separate from the campaign/bridge contract. */
export type CountryReferenceMetric = 'population' | 'gdp' | 'gdpPerCapita' | 'area';

export interface CountryReferenceSource {
  id: string;
  name: string;
  url: string;
  license: string;
  licenseUrl: string;
}

export interface CountryReferenceObservation {
  value: number;
  year: number;
  unit: string;
  source: CountryReferenceSource;
  indicatorCode: string;
  indicatorUrl: string;
  description: string;
  footnote?: string;
  observationStatus?: string;
}

export interface CountryFactualReference {
  /** Map identity, including the documented aliases KOS, PSX and SDS. */
  code: string;
  countryCode: string;
  iso3: string | null;
  name: string;
  collectedAt: string;
  population: CountryReferenceObservation | null;
  gdp: CountryReferenceObservation | null;
  gdpPerCapita: CountryReferenceObservation | null;
  area: CountryReferenceObservation | null;
  metricNotes?: Partial<Record<CountryReferenceMetric, string>>;
  codeNote?: string;
}

export interface CountryReferenceCatalog {
  schemaVersion: 1;
  generatedAt: string;
  source: CountryReferenceSource;
  countryCount: number;
  catalogCount: number;
  /** Only explicitly mapped countries with their own source observations. */
  byCode: ReadonlyMap<string, CountryFactualReference>;
}

const definitions = {
  population: { code: 'SP.POP.TOTL', unit: 'people' },
  gdp: { code: 'NY.GDP.MKTP.CD', unit: 'current USD' },
  gdpPerCapita: { code: 'NY.GDP.PCAP.CD', unit: 'current USD/person' },
  area: { code: 'AG.SRF.TOTL.K2', unit: 'km²' },
} as const;
const metricNames = Object.keys(definitions) as CountryReferenceMetric[];
const aliases: Readonly<Record<string, string>> = { KOS: 'XKX', PSX: 'PSE', SDS: 'SSD' };
const codePattern = /^[A-Z]{3}$/;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string'
  && value.trim().length > 0 && value.length <= 12000;
function isHttps(value: unknown): value is string {
  if (!isText(value)) return false;
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password; }
  catch { return false; }
}

/** Validate source identity, units and dates before any factual number reaches the HUD. */
export function readCountryReference(value: unknown): CountryReferenceCatalog {
  if (!isRecord(value) || value.schemaVersion !== 1 || !isText(value.generatedAt)
    || !/^\d{4}-\d{2}-\d{2}T/.test(value.generatedAt) || !Number.isFinite(Date.parse(value.generatedAt))
    || !isRecord(value.source) || !isRecord(value.indicators) || !isRecord(value.countries)
    || !isRecord(value.mapCodeToCountryCode) || !isRecord(value.coverage) || !Object.keys(value.countries).length
    || !Object.keys(value.mapCodeToCountryCode).length) {
    throw new Error('O catálogo de dados de referência está inválido ou incompleto.');
  }
  const rawSource = value.source;
  if (!isText(rawSource.id) || !isText(rawSource.name) || !isHttps(rawSource.url)
    || !isText(rawSource.license) || !isHttps(rawSource.licenseUrl)) {
    throw new Error('A fonte dos dados de referência está inválida.');
  }
  const source: CountryReferenceSource = {
    id: rawSource.id, name: rawSource.name, url: rawSource.url,
    license: rawSource.license, licenseUrl: rawSource.licenseUrl,
  };
  const indicators = new Map<CountryReferenceMetric, { url: string; description: string }>();
  for (const key of metricNames) {
    const indicator = value.indicators[key];
    if (!isRecord(indicator) || indicator.code !== definitions[key].code
      || indicator.unit !== definitions[key].unit || indicator.source !== source.id
      || !isHttps(indicator.url) || !isText(indicator.description)) {
      throw new Error('Um indicador de referência tem fonte, definição ou unidade inválida.');
    }
    indicators.set(key, { url: indicator.url, description: indicator.description });
  }
  const countries = new Map<string, CountryFactualReference>();
  const excludedCodes = isRecord(value.selection) && Array.isArray(value.selection.excludedCodes)
    ? value.selection.excludedCodes : [];
  for (const [code, entry] of Object.entries(value.countries)) {
    if (!codePattern.test(code) || !isRecord(entry) || entry.worldBankCode !== code
      || !(entry.iso3 === code || (code === 'XKX' && entry.iso3 === null))
      || !isText(entry.name) || excludedCodes.includes(code)
      || (entry.codeNote !== undefined && !isText(entry.codeNote))
      || ['balances', 'treasury', 'profile', 'workforceShares', 'policyOptions'].some((key) => entry[key] !== undefined)) {
      throw new Error('Uma identidade de referência está inválida ou mistura dados de campanha.');
    }
    const metrics = {} as Record<CountryReferenceMetric, CountryReferenceObservation | null>;
    const metricNotes: Partial<Record<CountryReferenceMetric, string>> = {};
    if (entry.metricNotes !== undefined) {
      if (!isRecord(entry.metricNotes)) throw new Error('Uma nota de referência está inválida.');
      for (const [key, note] of Object.entries(entry.metricNotes)) {
        if (!metricNames.includes(key as CountryReferenceMetric) || !isText(note)) throw new Error('Uma nota de referência está inválida.');
        metricNotes[key as CountryReferenceMetric] = note;
      }
    }
    for (const key of metricNames) {
      const observation = entry[key];
      if (observation === null) { metrics[key] = null; continue; }
      if (!isRecord(observation) || typeof observation.value !== 'number'
        || !Number.isFinite(observation.value) || observation.value < 0
        || (key === 'population' && !Number.isSafeInteger(observation.value))
        || !Number.isInteger(observation.year) || Number(observation.year) < 1800 || Number(observation.year) > 2100
        || observation.source !== source.id || observation.unit !== definitions[key].unit
        || (observation.footnote !== undefined && !isText(observation.footnote))
        || (observation.observationStatus !== undefined && !isText(observation.observationStatus))) {
        throw new Error('Uma observação de referência exige valor, ano, unidade e fonte válidos.');
      }
      const indicator = indicators.get(key)!;
      metrics[key] = {
        value: observation.value, year: Number(observation.year), unit: definitions[key].unit,
        source, indicatorCode: definitions[key].code, indicatorUrl: indicator.url,
        description: indicator.description,
        ...(observation.footnote === undefined ? {} : { footnote: observation.footnote as string }),
        ...(observation.observationStatus === undefined ? {} : { observationStatus: observation.observationStatus as string }),
      };
    }
    countries.set(code, { code, countryCode: code, iso3: entry.iso3 as string | null,
      name: entry.name, collectedAt: value.generatedAt, ...metrics,
      ...(Object.keys(metricNotes).length ? { metricNotes } : {}),
      ...(entry.codeNote === undefined ? {} : { codeNote: entry.codeNote as string }) });
  }
  const byCode = new Map<string, CountryFactualReference>();
  for (const [mapCode, countryCode] of Object.entries(value.mapCodeToCountryCode)) {
    if (!codePattern.test(mapCode)) throw new Error('Uma identidade do mapa está inválida.');
    if (countryCode === null) continue;
    if (typeof countryCode !== 'string' || countryCode !== (aliases[mapCode] ?? mapCode) || !countries.has(countryCode)) {
      throw new Error('A associação territorial de referência está inválida.');
    }
    byCode.set(mapCode, { ...countries.get(countryCode)!, code: mapCode });
  }
  const catalogCount = Object.keys(value.mapCodeToCountryCode).length;
  if (catalogCount !== 258 || value.coverage.catalogUnits !== catalogCount
    || value.coverage.countries !== countries.size || value.coverage.mappedCatalogUnits !== byCode.size) {
    throw new Error('A cobertura do catálogo de referência está incompleta.');
  }
  return { schemaVersion: 1, generatedAt: value.generatedAt, source,
    countryCount: countries.size, catalogCount, byCode };
}

let cached: CountryReferenceCatalog | undefined;
let pending: Promise<CountryReferenceCatalog> | undefined;
export function cachedCountryReference(): CountryReferenceCatalog | undefined { return cached; }

/** Reads the packaged snapshot only. Cancellation of one panel cannot cancel another consumer. */
export function loadCountryReference(signal?: AbortSignal): Promise<CountryReferenceCatalog> {
  if (signal?.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'));
  if (!pending) {
    pending = cached ? Promise.resolve(cached) : fetch(`${import.meta.env.BASE_URL}data/country-reference.json`)
      .then((response) => {
        if (!response.ok) throw new Error('Não foi possível carregar os dados de referência locais.');
        return response.json() as Promise<unknown>;
      }).then(readCountryReference).then((catalog) => { cached = catalog; return catalog; })
      .catch((error: unknown) => { pending = undefined; throw error; });
  }
  const shared = pending;
  if (!signal) return shared;
  return new Promise((resolve, reject) => {
    const abort = () => reject(new DOMException('Aborted', 'AbortError'));
    signal.addEventListener('abort', abort, { once: true });
    shared.then((catalog) => {
      signal.removeEventListener('abort', abort);
      if (signal.aborted) abort(); else resolve(catalog);
    }, (error: unknown) => { signal.removeEventListener('abort', abort); reject(error); });
  });
}
