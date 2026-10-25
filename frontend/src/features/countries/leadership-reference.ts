export interface LeadershipVerificationSource {
  name: string;
  url: string;
}

export interface LeadershipReferencePhoto {
  /** Authored local asset path; converted to a packaged URL by leadershipPhotoUrl. */
  file: string;
  imageUrl: string;
  sourcePageUrl: string;
  author: string;
  licenseId: string;
  licenseUrl: string;
  attribution: string;
  sha256: string;
  width: number;
  height: number;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
}

/** A dated factual reference, never the campaign's simulated cabinet or character statistics. */
export interface LeadershipReferenceEntry {
  countryCode: string;
  name: string;
  office: string;
  officeKind: string;
  verifiedAt: string;
  consultedOn: string;
  verificationSources: readonly LeadershipVerificationSource[];
  photo: LeadershipReferencePhoto | null;
  referenceOnly: true;
}

export interface LeadershipMissingReference {
  countryCode: string;
  reason: string;
}

export interface LeadershipReferenceCatalog {
  schemaVersion: 1;
  consultedOn: string;
  entries: readonly LeadershipReferenceEntry[];
  byCode: ReadonlyMap<string, LeadershipReferenceEntry>;
  missing: readonly LeadershipMissingReference[];
}

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): value is string => typeof value === 'string'
  && value.trim().length > 0 && value.length <= 4000;
const code = (value: unknown): value is string => typeof value === 'string' && /^[A-Z]{3}$/.test(value);
function https(value: unknown): value is string {
  if (!text(value)) return false;
  try { const parsed = new URL(value); return parsed.protocol === 'https:' && !parsed.username && !parsed.password; }
  catch { return false; }
}
function date(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}
function verificationDate(value: unknown): value is string {
  return date(value) || (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)
    && Number.isFinite(Date.parse(value)));
}
const localPhoto = (value: unknown): value is string => typeof value === 'string'
  && /^assets\/art\/leaders\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|webp)$/.test(value);

export function leadershipPhotoUrl(photo: LeadershipReferencePhoto | null | undefined): string | undefined {
  return photo && localPhoto(photo.file) ? `${import.meta.env.BASE_URL}${photo.file.slice('assets/'.length)}` : undefined;
}

function readPhoto(value: unknown): LeadershipReferencePhoto | null {
  if (value === undefined || value === null) return null;
  if (!record(value) || !localPhoto(value.file) || !https(value.imageUrl) || !https(value.sourcePageUrl)
    || !text(value.author) || !text(value.licenseId) || !https(value.licenseUrl) || !text(value.attribution)
    || typeof value.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(value.sha256)
    || !Number.isInteger(value.width) || Number(value.width) < 1 || Number(value.width) > 32768
    || !Number.isInteger(value.height) || Number(value.height) < 1 || Number(value.height) > 32768
    || !['image/jpeg', 'image/png', 'image/webp'].includes(String(value.mimeType))) {
    throw new Error('Uma imagem de liderança não tem caminho ou atribuição válidos.');
  }
  const expectedType = /\.png$/.test(value.file) ? 'image/png' : /\.webp$/.test(value.file) ? 'image/webp' : 'image/jpeg';
  if (value.mimeType !== expectedType) throw new Error('O formato da imagem de liderança está inválido.');
  return {
    file: value.file, imageUrl: value.imageUrl, sourcePageUrl: value.sourcePageUrl,
    author: value.author, licenseId: value.licenseId, licenseUrl: value.licenseUrl,
    attribution: value.attribution, sha256: value.sha256, width: Number(value.width),
    height: Number(value.height), mimeType: expectedType,
  };
}

export function readLeadershipReference(value: unknown): LeadershipReferenceCatalog {
  if (!record(value) || value.schemaVersion !== 1 || !date(value.consultedOn)
    || !Array.isArray(value.entries) || !Array.isArray(value.missing)) {
    throw new Error('O catálogo de lideranças de referência está inválido.');
  }
  const byCode = new Map<string, LeadershipReferenceEntry>();
  for (const raw of value.entries) {
    if (!record(raw) || !code(raw.countryCode) || byCode.has(raw.countryCode)
      || !text(raw.name) || !text(raw.office) || !text(raw.officeKind) || !verificationDate(raw.verifiedAt)
      || raw.referenceOnly !== true || !Array.isArray(raw.verificationSources) || !raw.verificationSources.length
      || ['skills', 'traits', 'competence', 'loyalty', 'corruption', 'stats', 'ratings'].some((key) => raw[key] !== undefined)) {
      throw new Error('Uma liderança exige identidade, data e fontes, sem avaliações de campanha.');
    }
    const verificationSources = raw.verificationSources.map((source): LeadershipVerificationSource => {
      if (typeof source === 'string' && https(source)) return { name: new URL(source).hostname, url: source };
      if (!record(source) || !https(source.url) || !text(source.name ?? source.title)) {
        throw new Error('Uma fonte de verificação de liderança está inválida.');
      }
      return { name: String(source.name ?? source.title), url: source.url };
    });
    byCode.set(raw.countryCode, {
      countryCode: raw.countryCode, name: raw.name, office: raw.office, officeKind: raw.officeKind,
      verifiedAt: raw.verifiedAt, consultedOn: value.consultedOn, verificationSources,
      photo: readPhoto(raw.photo), referenceOnly: true,
    });
  }
  const missing: LeadershipMissingReference[] = [];
  const missingCodes = new Set<string>();
  for (const item of value.missing) {
    const countryCode = typeof item === 'string' ? item : record(item) ? item.countryCode : undefined;
    const reason = typeof item === 'string' ? 'Referência ainda não documentada.' : record(item) ? item.reason : undefined;
    if (!code(countryCode) || !text(reason) || byCode.has(countryCode) || missingCodes.has(countryCode)) {
      throw new Error('Uma ausência de referência de liderança está inválida.');
    }
    missingCodes.add(countryCode); missing.push({ countryCode, reason });
  }
  return { schemaVersion: 1, consultedOn: value.consultedOn, entries: [...byCode.values()], byCode, missing };
}

let cached: LeadershipReferenceCatalog | undefined;
let pending: Promise<LeadershipReferenceCatalog> | undefined;
export function cachedLeadershipReference(): LeadershipReferenceCatalog | undefined { return cached; }

/** Local metadata only; portrait files are requested separately by the selected dossier. */
export function loadLeadershipReference(signal?: AbortSignal): Promise<LeadershipReferenceCatalog> {
  if (signal?.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'));
  if (!pending) {
    pending = cached ? Promise.resolve(cached) : fetch(`${import.meta.env.BASE_URL}data/leadership-reference.json`)
      .then((response) => {
        if (!response.ok) throw new Error('Não foi possível carregar as lideranças de referência locais.');
        return response.json() as Promise<unknown>;
      }).then(readLeadershipReference).then((catalog) => { cached = catalog; return catalog; })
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
