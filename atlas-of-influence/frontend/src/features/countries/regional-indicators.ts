import { balanceMapNoDataColor } from '../map/materials/map-balance-style';

export const regionalIncomeLayer = 7;
export const regionalIncomeLabel = 'Renda por UF';
export const regionalIncomeNoDataColor = balanceMapNoDataColor;
const incomeSourceId = 'ibge-pnad-rdpc-2025';
const incomeUnit = 'BRL/person/month';

export interface RegionalIncomeMetric {
  readonly value: number;
  readonly year: 2025;
  readonly unit: typeof incomeUnit;
  readonly source: typeof incomeSourceId;
}
export interface RegionalIncomeRegion {
  readonly ufCode: string;
  readonly ibgeCode: string;
  readonly isoCode: string;
  readonly regionId: string;
  readonly name: string;
  readonly householdIncomePerCapita: RegionalIncomeMetric;
  readonly notes: readonly string[];
  readonly judicialFiscalReference?: RegionalIncomeMetric & {
    readonly purpose: string;
    readonly case: string;
    readonly isStatisticalObservation: false;
  };
}
export interface RegionalIncomeCatalog {
  readonly schemaVersion: 1;
  readonly countryCode: 'BRA';
  readonly year: 2025;
  readonly indicator: {
    readonly id: 'householdIncomePerCapita';
    readonly name: string;
    readonly unit: typeof incomeUnit;
    readonly currency: 'BRL';
    readonly period: 'month';
    readonly priceBasis: 'nominal';
    readonly definition: string;
    readonly distinction: string;
    readonly comparability: string;
  };
  readonly source: {
    readonly id: typeof incomeSourceId;
    readonly name: string;
    readonly url: string;
    readonly releaseUrl: string;
    readonly publishedAt: '2026-02-27';
    readonly attribution: string;
    readonly license: string;
  };
  readonly national: RegionalIncomeMetric;
  readonly regions: Readonly<Record<string, RegionalIncomeRegion>>;
  readonly regionIdToUf: Readonly<Record<string, string>>;
}

// Identity binding to the packaged IBGE / Natural Earth ADM1 catalog. These are
// identifiers, never fallback observations or estimates of state income.
const ufIdentity: Readonly<Record<string, readonly [string, string]>> = {
  AC: ['12', 'BRA-576'], AL: ['27', 'BRA-623'], AM: ['13', 'BRA-592'], AP: ['16', 'BRA-681'],
  BA: ['29', 'BRA-624'], CE: ['23', 'BRA-621'], DF: ['53', 'BRA-599'], ES: ['32', 'BRA-625'],
  GO: ['52', 'BRA-1294'], MA: ['21', 'BRA-593'], MG: ['31', 'BRA-601'], MS: ['50', 'BRA-600'],
  MT: ['51', 'BRA-602'], PA: ['15', 'BRA-594'], PB: ['25', 'BRA-626'], PE: ['26', 'BRA-1313'],
  PI: ['22', 'BRA-622'], PR: ['41', 'BRA-613'], RJ: ['33', 'BRA-627'], RN: ['24', 'BRA-628'],
  RO: ['11', 'BRA-595'], RR: ['14', 'BRA-670'], RS: ['43', 'BRA-612'], SC: ['42', 'BRA-614'],
  SE: ['28', 'BRA-629'], SP: ['35', 'BRA-1311'], TO: ['17', 'BRA-596'],
};

function invalid(path: string): never {
  throw new Error('Catálogo de renda por UF inválido: ' + path);
}
function record(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return invalid(path);
  return value as Record<string, unknown>;
}
function text(value: unknown, path: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) return invalid(path);
  return value;
}
function exact<T extends string | number>(value: unknown, expected: T, path: string): T {
  if (value !== expected) return invalid(path);
  return expected;
}
function officialUrl(value: unknown, path: string): string {
  const source = text(value, path);
  let parsed: URL;
  try { parsed = new URL(source); } catch { return invalid(path); }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password
    || !(parsed.hostname === 'ibge.gov.br' || parsed.hostname.endsWith('.ibge.gov.br'))) return invalid(path);
  return source;
}
function metric(value: unknown, path: string): RegionalIncomeMetric {
  const raw = record(value, path);
  if (typeof raw.value !== 'number' || !Number.isFinite(raw.value) || raw.value < 0) return invalid(path + '.value');
  return Object.freeze({
    value: raw.value,
    year: exact(raw.year, 2025, path + '.year'),
    unit: exact(raw.unit, incomeUnit, path + '.unit'),
    source: exact(raw.source, incomeSourceId, path + '.source'),
  });
}

/** Reject mismatched years, units, sources or geography before any observation reaches the map. */
export function parseRegionalIndicators(input: unknown): RegionalIncomeCatalog {
  const raw = record(input, 'root');
  const schemaVersion = exact(raw.schemaVersion, 1, 'schemaVersion');
  const countryCode = exact(raw.countryCode, 'BRA', 'countryCode');
  const year = exact(raw.year, 2025, 'year');
  const indicator = record(raw.indicator, 'indicator');
  const source = record(raw.source, 'source');
  const regions = record(raw.regions, 'regions');
  const lookup = record(raw.regionIdToUf, 'regionIdToUf');
  if (Object.keys(regions).length !== 27 || Object.keys(lookup).length !== 27) invalid('coverage: 27 UFs required');
  const parsedRegions: Record<string, RegionalIncomeRegion> = {};
  const parsedLookup: Record<string, string> = {};
  for (const [uf, [ibgeCode, regionId]] of Object.entries(ufIdentity)) {
    if (!Object.hasOwn(regions, uf)) invalid('regions.' + uf);
    const region = record(regions[uf], 'regions.' + uf);
    exact(region.ufCode, uf, uf + '.ufCode');
    exact(region.ibgeCode, ibgeCode, uf + '.ibgeCode');
    exact(region.isoCode, 'BR-' + uf, uf + '.isoCode');
    exact(region.regionId, regionId, uf + '.regionId');
    if (!Object.hasOwn(lookup, regionId)) invalid('regionIdToUf.' + regionId);
    exact(lookup[regionId], uf, 'regionIdToUf.' + regionId);
    const notes = region.notes === undefined ? [] : region.notes;
    if (!Array.isArray(notes)) invalid(uf + '.notes');
    const parsedNotes = Object.freeze(notes.map((note, index) => text(note, uf + '.notes.' + index)));
    let judicialFiscalReference: RegionalIncomeRegion['judicialFiscalReference'];
    if (region.judicialFiscalReference !== undefined) {
      if (uf !== 'RR') invalid(uf + '.judicialFiscalReference');
      const reference = record(region.judicialFiscalReference, uf + '.judicialFiscalReference');
      if (reference.isStatisticalObservation !== false) invalid(uf + '.isStatisticalObservation');
      judicialFiscalReference = Object.freeze({
        ...metric(reference, uf + '.judicialFiscalReference'),
        purpose: text(reference.purpose, uf + '.judicialFiscalReference.purpose'),
        case: text(reference.case, uf + '.judicialFiscalReference.case'),
        isStatisticalObservation: false,
      });
    }
    parsedRegions[uf] = Object.freeze({
      ufCode: uf, ibgeCode, isoCode: 'BR-' + uf, regionId, name: text(region.name, uf + '.name'),
      householdIncomePerCapita: metric(region.householdIncomePerCapita, uf + '.householdIncomePerCapita'),
      notes: parsedNotes, ...(judicialFiscalReference ? { judicialFiscalReference } : {}),
    });
    parsedLookup[regionId] = uf;
  }
  return Object.freeze({
    schemaVersion, countryCode, year,
    indicator: Object.freeze({
      id: exact(indicator.id, 'householdIncomePerCapita', 'indicator.id'),
      name: text(indicator.name, 'indicator.name'),
      unit: exact(indicator.unit, incomeUnit, 'indicator.unit'),
      currency: exact(indicator.currency, 'BRL', 'indicator.currency'),
      period: exact(indicator.period, 'month', 'indicator.period'),
      priceBasis: exact(indicator.priceBasis, 'nominal', 'indicator.priceBasis'),
      definition: text(indicator.definition, 'indicator.definition'),
      distinction: text(indicator.distinction, 'indicator.distinction'),
      comparability: text(indicator.comparability, 'indicator.comparability'),
    }),
    source: Object.freeze({
      id: exact(source.id, incomeSourceId, 'source.id'), name: text(source.name, 'source.name'),
      url: officialUrl(source.url, 'source.url'), releaseUrl: officialUrl(source.releaseUrl, 'source.releaseUrl'),
      publishedAt: exact(source.publishedAt, '2026-02-27', 'source.publishedAt'),
      attribution: text(source.attribution, 'source.attribution'), license: text(source.license, 'source.license'),
    }),
    national: metric(raw.national, 'national'),
    regions: Object.freeze(parsedRegions), regionIdToUf: Object.freeze(parsedLookup),
  });
}

let pendingCatalog: Promise<RegionalIncomeCatalog> | undefined;

/** One small packaged resource and one shared promise; failures stay explicit until the page reloads. */
export function loadRegionalIndicators(): Promise<RegionalIncomeCatalog> {
  pendingCatalog ??= fetch('data/brazil-household-income-2025.json').then((response) => {
    if (!response.ok) throw new Error('Não foi possível carregar a renda por UF (' + response.status + ').');
    return response.json() as Promise<unknown>;
  }).then(parseRegionalIndicators);
  return pendingCatalog;
}

/** Exact ADM1 ID only. A country, municipality, missing catalog or unknown region never borrows a value. */
export function regionIncome(catalog: RegionalIncomeCatalog | null | undefined, regionId: string): RegionalIncomeMetric | null {
  if (!catalog || typeof regionId !== 'string' || !Object.hasOwn(catalog.regionIdToUf, regionId)) return null;
  const uf = catalog.regionIdToUf[regionId];
  return catalog.regions[uf]?.householdIncomePerCapita ?? null;
}

export interface RegionalIncomeClass {
  readonly id: string;
  readonly min: number;
  /** Exclusive upper bound; null means that the last class is open-ended. */
  readonly max: number | null;
  readonly label: string;
  readonly rangeLabel: string;
  readonly color: number;
}

function incomeClass(id: string, min: number, max: number | null, label: string, color: number): RegionalIncomeClass {
  return Object.freeze({ id, min, max, label, rangeLabel: label, color });
}

/** Editorial BRL/person/month bands, not quantiles, social thresholds or the synthetic 0–100 scale. */
export const regionalIncomeClasses: readonly RegionalIncomeClass[] = Object.freeze([
  incomeClass('under-1500', 0, 1500, '< R$ 1.500', 0x682277),
  incomeClass('1500-2000', 1500, 2000, 'R$ 1.500–<2.000', 0x2863ba),
  incomeClass('2000-2500', 2000, 2500, 'R$ 2.000–<2.500', 0x00a998),
  incomeClass('2500-3000', 2500, 3000, 'R$ 2.500–<3.000', 0xb8d43b),
  incomeClass('3000-plus', 3000, null, '≥ R$ 3.000', 0xffeb83),
]);

export function regionalIncomeClass(value: number | null | undefined): RegionalIncomeClass | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;
  return regionalIncomeClasses.find((entry) => value >= entry.min && (entry.max === null || value < entry.max)) ?? null;
}
export function regionalIncomeColor(value: number | null | undefined): number {
  return regionalIncomeClass(value)?.color ?? regionalIncomeNoDataColor;
}

/** Equal-width class swatches. The final open-ended band has no proportional numeric width. */
export function regionalIncomeGradient(): string {
  return 'linear-gradient(90deg in srgb, ' + regionalIncomeClasses.map((entry, index) =>
    '#' + entry.color.toString(16).padStart(6, '0') + ' ' + index * 20 + '% ' + (index + 1) * 20 + '%').join(', ') + ')';
}

const brlFormat = new Intl.NumberFormat('pt-BR', {
  style: 'currency', currency: 'BRL', minimumFractionDigits: 0, maximumFractionDigits: 2,
});

export function formatRegionalIncome(value: number | null | undefined): string {
  return regionalIncomeClass(value) ? brlFormat.format(value as number) : 'Sem dados';
}
