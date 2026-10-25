export interface CountryCatalogSource {
  id: string;
  name: string;
  url: string;
  version?: string;
  snapshotDate: string;
  referenceDate?: string | null;
  license: string;
  sha256: string;
  bytes: number;
}

export interface CountryCatalogFlag {
  /** Relative to the packaged country-catalog/ directory. Never an external URL. */
  file?: string;
  alt: string;
  status: 'available' | 'unavailable' | 'not-applicable';
  note?: string;
  sourceId?: string;
  sha256?: string;
  bytes?: number;
  /** Explicitly titled historical/diplomatic variants; never silently substituted. */
  alternatives?: CountryCatalogFlag[];
}

/** Geographic reference only: no simulation indicators or inferred population. */
export interface CountryCatalogEntry {
  code: string;
  name: string;
  namePt?: string;
  capital?: string;
  region?: string;
  subregion?: string;
  areaKm2?: number;
  areaReferenceYear?: number;
  languages?: string[];
  currencies?: string[];
  status?: string;
  sovereignty?: string;
  notes?: string[];
  flag: CountryCatalogFlag;
  sourceIds: string[];
}

export interface CountryCatalog {
  schemaVersion: 1;
  snapshotDate: string;
  sources: CountryCatalogSource[];
  countries: CountryCatalogEntry[];
  byCode: ReadonlyMap<string, CountryCatalogEntry>;
}

const relativeFlag = /^flags\/[a-z0-9-]+\.svg$/;
const date = /^\d{4}-\d{2}-\d{2}$/;
const hash = /^[a-f0-9]{64}$/;
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): value is string => typeof value === 'string'
  && value.trim().length > 0 && value.length <= 2000;
const strings = (value: unknown): value is string[] => Array.isArray(value) && value.every(text);

function validFlag(value: unknown, sourceIds: ReadonlySet<string>, alternative = false): value is CountryCatalogFlag {
  if (!record(value) || !text(value.alt) || !['available', 'unavailable', 'not-applicable'].includes(String(value.status))
    || (value.note !== undefined && !text(value.note))) return false;
  if (value.status === 'available') {
    if (!text(value.file) || !relativeFlag.test(value.file) || !text(value.sourceId) || !sourceIds.has(value.sourceId)
      || !text(value.sha256) || !hash.test(value.sha256) || !Number.isSafeInteger(value.bytes) || Number(value.bytes) < 1) return false;
  } else if (value.file !== undefined) return false;
  return value.alternatives === undefined || (!alternative && Array.isArray(value.alternatives)
    && value.alternatives.length <= 4 && value.alternatives.every((flag) => validFlag(flag, sourceIds, true)));
}

export function readCountryCatalog(value: unknown): CountryCatalog {
  if (!record(value) || value.schemaVersion !== 1 || !text(value.snapshotDate) || !date.test(value.snapshotDate)
    || !Array.isArray(value.sources) || !Array.isArray(value.countries) || value.countries.length !== 258) {
    throw new Error('O catálogo geográfico está inválido ou incompleto.');
  }
  const sourceIds = new Set<string>();
  for (const source of value.sources) {
    if (!record(source) || !text(source.id) || sourceIds.has(source.id) || !text(source.name)
      || !text(source.url) || !source.url.startsWith('https://') || !text(source.license)
      || !text(source.snapshotDate) || !date.test(source.snapshotDate) || !text(source.sha256)
      || !hash.test(source.sha256) || !Number.isSafeInteger(source.bytes) || Number(source.bytes) < 1
      || (source.version !== undefined && !text(source.version))
      || (source.referenceDate !== undefined && source.referenceDate !== null && !text(source.referenceDate))) {
      throw new Error('A procedência do catálogo está inválida.');
    }
    sourceIds.add(source.id);
  }
  const byCode = new Map<string, CountryCatalogEntry>();
  for (const entry of value.countries) {
    if (!record(entry) || !text(entry.code) || !/^[A-Z]{3}$/.test(entry.code) || byCode.has(entry.code)
      || !text(entry.name) || !record(entry.flag) || !text(entry.flag.alt)
      || !['available', 'unavailable', 'not-applicable'].includes(String(entry.flag.status))
      || !strings(entry.sourceIds) || entry.sourceIds.length === 0 || entry.sourceIds.some((id) => !sourceIds.has(id))) {
      throw new Error('Uma unidade do catálogo está inválida.');
    }
    for (const field of ['namePt', 'capital', 'region', 'subregion', 'status', 'sovereignty']) {
      if (entry[field] !== undefined && !text(entry[field])) throw new Error('Um detalhe geográfico está inválido.');
    }
    for (const field of ['languages', 'currencies', 'notes']) {
      if (entry[field] !== undefined && !strings(entry[field])) throw new Error('Uma lista geográfica está inválida.');
    }
    if (entry.areaKm2 !== undefined && (typeof entry.areaKm2 !== 'number' || !Number.isFinite(entry.areaKm2)
      || entry.areaKm2 <= 0 || !Number.isInteger(entry.areaReferenceYear) || Number(entry.areaReferenceYear) < 1800
      || Number(entry.areaReferenceYear) > 2100)) throw new Error('A área requer valor e ano de referência.');
    if (['population', 'gdp', 'balances', 'treasury', 'profile'].some((field) => entry[field] !== undefined)) {
      throw new Error('O catálogo geográfico não contém indicadores da simulação.');
    }
    if (!validFlag(entry.flag, sourceIds)) throw new Error('A bandeira do catálogo está inválida.');
    byCode.set(entry.code, entry as unknown as CountryCatalogEntry);
  }
  return { schemaVersion: 1, snapshotDate: value.snapshotDate,
    sources: value.sources as unknown as CountryCatalogSource[], countries: [...byCode.values()], byCode };
}

export function countryFlagUrl(flag: CountryCatalogFlag): string | undefined {
  return flag.status === 'available' && flag.file && relativeFlag.test(flag.file)
    ? `${import.meta.env.BASE_URL}country-catalog/${flag.file}` : undefined;
}

let cached: CountryCatalog | undefined;
let pending: Promise<CountryCatalog> | undefined;
export function cachedCountryCatalog(): CountryCatalog | undefined { return cached; }

/** Coalesces local asset requests. A caller's cancellation never aborts another consumer. */
export function loadCountryCatalog(signal?: AbortSignal): Promise<CountryCatalog> {
  if (signal?.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'));
  if (!pending) {
    pending = cached ? Promise.resolve(cached) : fetch(`${import.meta.env.BASE_URL}country-catalog/catalog.json`)
      .then((response) => {
        if (!response.ok) throw new Error('Não foi possível carregar o catálogo geográfico local.');
        return response.json() as Promise<unknown>;
      }).then(readCountryCatalog).then((catalog) => { cached = catalog; return catalog; })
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
