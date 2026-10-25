import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const defaultRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sourceDirectory = 'assets/maps/source/ibge';
const provenanceHash = '82978ab57ad9ddfbc46f51cd40bc76c3168d5e458e4f8280a7cdce1cded5ec94';
const legacySource = 'assets/maps/source/ne-10m-admin-1-states-provinces.geojson';
const legacyHash = '22d0e3ad85eb3e27f17cabf8ba2d50e554fbc27a87796ff891d958185da62fb5';
const expectedUfs = new Set('AC AL AP AM BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO'.split(' '));
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const utf8 = new TextDecoder('utf-8', { fatal: true });
const json = (bytes) => JSON.parse(utf8.decode(bytes));
const validPoint = (point) => Array.isArray(point) && point.length === 2
  && point.every(Number.isFinite) && Math.abs(point[0]) <= 180 && Math.abs(point[1]) <= 90;

async function pinnedBytes(root, file, sha256) {
  const bytes = await readFile(resolve(root, file));
  assert.equal(digest(bytes), sha256, `${file}: pinned SHA-256 mismatch; source update requires review`);
  return bytes;
}

function insideRing([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i];
    const [bx, by] = ring[j];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

function polygonList(geometry) {
  assert.ok(geometry && ['Polygon', 'MultiPolygon'].includes(geometry.type), 'Expected polygon geometry');
  return geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
}

function contains(geometry, point) {
  return polygonList(geometry).some(([exterior, ...holes]) => insideRing(point, exterior)
    && !holes.some((hole) => insideRing(point, hole)));
}

export function validateBrazilRegions(collection) {
  assert.equal(collection?.type, 'FeatureCollection');
  assert.equal(collection.features?.length, 27, 'Brazil must contain exactly 27 federative units, including DF');
  const seenUfs = new Set();
  const seenIds = new Set();
  const seenIbgeCodes = new Set();
  const stats = { features: 27, polygons: 0, rings: 0, vertices: 0, bounds: [Infinity, Infinity, -Infinity, -Infinity] };
  for (const feature of collection.features) {
    assert.equal(feature.type, 'Feature');
    const properties = feature.properties;
    assert.equal(properties?.countryCode, 'BRA');
    assert.ok(expectedUfs.has(properties.ufCode), 'Unknown Brazilian UF abbreviation');
    assert.ok(!seenUfs.has(properties.ufCode), 'Duplicate UF abbreviation');
    assert.ok(typeof properties.ibgeCode === 'string' && /^\d{2}$/.test(properties.ibgeCode));
    assert.ok(!seenIbgeCodes.has(properties.ibgeCode), 'Duplicate IBGE UF code');
    assert.ok(typeof properties.id === 'string' && /^BRA-\d+$/.test(properties.id));
    assert.equal(properties.code, properties.id);
    assert.equal(feature.id, properties.id);
    assert.ok(!seenIds.has(properties.id), 'Duplicate region identifier');
    assert.equal(properties.isoCode, `BR-${properties.ufCode}`);
    assert.ok(typeof properties.name === 'string' && properties.name.length > 0 && !properties.name.includes('\uFFFD'));
    assert.equal(properties.namePt, properties.name, 'Portuguese official names must remain intact');
    if (properties.ufCode === 'DF') assert.equal(properties.name, 'Distrito Federal');
    assert.ok(validPoint(properties.labelPoint), 'Invalid label anchor');
    assert.ok(Number.isFinite(properties.labelRank) && properties.labelRank >= 0);
    assert.ok(Number.isFinite(properties.minZoom) && properties.minZoom >= 0);
    seenUfs.add(properties.ufCode);
    seenIds.add(properties.id);
    seenIbgeCodes.add(properties.ibgeCode);
    const polygons = polygonList(feature.geometry);
    assert.ok(Array.isArray(polygons) && polygons.length > 0);
    for (const polygon of polygons) {
      assert.ok(Array.isArray(polygon) && polygon.length > 0, 'Polygon has no exterior ring');
      stats.polygons++;
      for (const ring of polygon) {
        assert.ok(Array.isArray(ring) && ring.length >= 4 && ring.every(validPoint), 'Invalid ring or coordinate');
        assert.deepEqual(ring[0], ring.at(-1), 'Unclosed polygon ring');
        stats.rings++;
        stats.vertices += ring.length;
        for (const [x, y] of ring) {
          assert.ok(x >= -74.5 && x <= -28 && y >= -34.5 && y <= 6, 'Coordinate outside Brazilian geographic bounds');
          stats.bounds[0] = Math.min(stats.bounds[0], x);
          stats.bounds[1] = Math.min(stats.bounds[1], y);
          stats.bounds[2] = Math.max(stats.bounds[2], x);
          stats.bounds[3] = Math.max(stats.bounds[3], y);
        }
      }
    }
    assert.ok(contains(feature.geometry, properties.labelPoint), `${properties.isoCode}: official label anchor outside simplified geometry`);
  }
  assert.deepEqual(seenUfs, expectedUfs, 'The complete official UF set must be preserved');
  return stats;
}

export async function buildBrazilRegions(root = defaultRoot) {
  const provenance = json(await pinnedBytes(root, `${sourceDirectory}/snapshot-provenance.json`, provenanceHash));
  assert.equal(provenance.meshReferencePeriod, null, 'Do not assign the annual archive date to the API mesh');
  const sources = new Map();
  for (const entry of provenance.snapshots) {
    assert.ok(typeof entry.path === 'string' && /^(br-uf-api-snapshot-2026-10-21\.geojson|uf-catalog-2026-10-21\.json|uf-metadata\/\d{2}\.json)$/.test(entry.path));
    const bytes = await pinnedBytes(root, `${sourceDirectory}/${entry.path}`, entry.sha256);
    assert.equal(bytes.length, entry.bytes, `${entry.path}: byte count mismatch`);
    sources.set(entry.path, json(bytes));
  }
  const archive = provenance.referenceArchive;
  assert.equal(archive.path, 'br-uf-2025.zip');
  assert.equal((await pinnedBytes(root, `${sourceDirectory}/${archive.path}`, archive.sha256)).length, archive.bytes);
  const legacy = json(await pinnedBytes(root, legacySource, legacyHash));
  const legacyByIso = new Map(legacy.features.filter(({ properties }) => properties.adm0_a3 === 'BRA')
    .map(({ properties }) => [properties.iso_3166_2, properties]));
  assert.equal(legacyByIso.size, 27, 'Legacy IDs must cover every UF');
  const catalog = sources.get('uf-catalog-2026-10-21.json');
  assert.equal(catalog?.length, 27);
  const catalogByCode = new Map(catalog.map((entry) => [String(entry.id), entry]));
  assert.equal(catalogByCode.size, 27, 'Duplicate official catalog code');
  const mesh = sources.get('br-uf-api-snapshot-2026-10-21.geojson');
  assert.equal(mesh?.type, 'FeatureCollection');
  assert.equal(mesh.features.length, 27);
  const features = mesh.features.map(({ properties, geometry }) => {
    const ibgeCode = properties.codarea;
    const entry = catalogByCode.get(ibgeCode);
    assert.ok(entry && expectedUfs.has(entry.sigla), `No official UF catalog match for ${ibgeCode}`);
    const isoCode = `BR-${entry.sigla}`;
    const previous = legacyByIso.get(isoCode);
    assert.ok(previous, `Missing legacy identity for ${isoCode}`);
    const metadata = sources.get(`uf-metadata/${ibgeCode}.json`);
    assert.equal(metadata?.length, 1);
    assert.equal(metadata[0].id, ibgeCode);
    const center = metadata[0].centroide;
    return { type: 'Feature', id: previous.adm1_code, properties: {
      id: previous.adm1_code, code: previous.adm1_code, countryCode: 'BRA',
      name: entry.nome, namePt: entry.nome, isoCode, ufCode: entry.sigla, ibgeCode,
      labelPoint: [center.longitude, center.latitude], labelRank: previous.labelrank, minZoom: previous.min_zoom,
    }, geometry };
  }).sort((a, b) => a.properties.id < b.properties.id ? -1 : a.properties.id > b.properties.id ? 1 : 0);
  const collection = { type: 'FeatureCollection', metadata: {
    source: 'IBGE API de Malhas v3; pinned latest snapshot collected 2026-10-21',
    sourceSnapshot: '2026-10-21', sourcePeriod: null,
    sourceScale: 'Official simplified API geometry, qualidade=maxima; nominal scale not declared',
    coordinates: 'Geographic longitude,latitude in degrees; the API GeoJSON does not declare a CRS',
    scope: 'Brazil: 26 states and Distrito Federal; every source polygon and island retained',
    geometryTransform: 'None: coordinates and polygon parts preserved exactly as returned by the official API',
    labelSource: 'Official IBGE UF metadata centroids, checked inside each simplified UF polygon',
    identitySource: 'Natural Earth v5.1.2 ADM1 identifiers and cartographic label priority retained for compatibility',
    minZoomMeaning: 'Original Natural Earth cartographic zoom, not the application camera multiplier',
    populationData: 'Not exported; these assets do not define population or simulation indicators',
    annualReference: 'BR_UF_2025.zip is archived separately; it is not the runtime geometry and does not date the API snapshot',
  }, features };
  const statistics = validateBrazilRegions(collection);
  // The official service already supplies a coherent simplified mesh. Do not
  // independently simplify adjacent rings or discard its smaller island parts.
  for (const feature of collection.features) {
    const original = mesh.features.find(({ properties }) => properties.codarea === feature.properties.ibgeCode);
    assert.deepEqual(feature.geometry, original.geometry, 'Official API geometry must remain unchanged');
  }
  const serialized = `${JSON.stringify(collection)}\n`;
  assert.ok(Buffer.byteLength(serialized) <= 3 * 1024 * 1024, 'Runtime regional asset exceeds its 3 MiB budget');
  return { collection, serialized, statistics, provenance };
}

export async function prepareBrazilRegions({ root = defaultRoot, check = false } = {}) {
  const prepared = await buildBrazilRegions(root);
  const { serialized, statistics, provenance } = prepared;
  const output = { path: 'maps/generated/regions/BRA.json', deployedPath: 'frontend/public/maps/regions/BRA.json',
    features: statistics.features, bytes: Buffer.byteLength(serialized), sha256: digest(serialized) };
  // This replacement has exactly the same cardinality as the previous Brazilian
  // entry. Verify both indexes without taking ownership of shared global files.
  const indexEffects = [];
  for (const directory of ['assets/maps/generated', 'frontend/public/maps']) {
    const index = json(await readFile(resolve(root, directory, 'world-regions.json')));
    const brazil = index.countries.filter((entry) => entry.countryCode === 'BRA');
    assert.equal(brazil.length, 1, 'Region index must contain BRA exactly once');
    assert.equal(brazil[0].file, 'regions/BRA.json');
    assert.equal(brazil[0].features, statistics.features, 'BRA index count must remain 27');
    assert.equal(index.totalFeatures, index.countries.reduce((sum, entry) => sum + entry.features, 0));
    indexEffects.push({ index: `${directory}/world-regions.json`, totalFeatures: index.totalFeatures, brazilFeatures: 27, changed: false });
    if (check) assert.equal(await readFile(resolve(root, directory, 'regions/BRA.json'), 'utf8'), serialized,
      `${directory}: Brazilian regions must reproduce byte for byte`);
  }
  const report = { schemaVersion: 1, transform: 'node tools/prepare-brazil-regions.mjs',
    sourceId: 'ibge-brazil-uf-api-snapshot-2026-10-21', sourcePeriod: null,
    sourceProvenance: { path: `${sourceDirectory}/snapshot-provenance.json`, sha256: provenanceHash },
    credit: 'Fonte: IBGE — API de Malhas e API de Localidades. Snapshot coletado em 21/10/2026.',
    license: 'No SPDX license is asserted: keep IBGE attribution and review the official terms before release',
    documentationUrl: provenance.documentationUrl, output, statistics, indexEffects,
    sources: [...provenance.snapshots, provenance.referenceArchive],
    integration: 'Run after prepare-maps.mjs and before merging manifest entries / verify-assets.mjs; replace only BRA prepared entry provenance and hash. The global index cardinality remains unchanged.',
    limitations: ['The API mesh has no declared reference year; the annual 2025 archive is a separate reference.',
      'Official simplified geometry is suitable for the game map, not a cadastral or legal boundary survey.',
      'The API may omit detail present in the full annual SHP; no additional rings or islands were removed by this transform.'],
  };
  if (!check) {
    for (const path of [`assets/${output.path}`, output.deployedPath]) {
      await mkdir(dirname(resolve(root, path)), { recursive: true });
      await writeFile(resolve(root, path), serialized);
    }
    await writeFile(resolve(root, sourceDirectory, 'brazil-regions-report.json'), `${JSON.stringify(report, null, 2)}\n`);
  }
  return report;
}

export async function brazilManifestEntries({ root = defaultRoot, report } = {}) {
  assert.ok(report?.output && report.sourcePeriod === null, 'A validated Brazilian preparation report is required');
  const provenance = json(await pinnedBytes(root, `${sourceDirectory}/snapshot-provenance.json`, provenanceHash));
  const license = 'IBGE-data-terms-with-attribution';
  const licenseUrl = 'https://biblioteca.ibge.gov.br/index.php/biblioteca-catalogo?view=detalhes&id=2102268';
  const licenseNotes = 'Official IBGE terms and methodological notes apply; retain source attribution. No SPDX, Creative Commons, or public-domain license is asserted.';
  const shared = { license, licenseUrl, licenseNotes, credit: report.credit };
  const snapshotId = (entry) => entry.path.startsWith('uf-metadata/')
    ? `ibge-brazil-uf-metadata-${entry.path.slice(12, -5)}-2026-10-21`
    : entry.path.startsWith('uf-catalog') ? 'ibge-brazil-uf-catalog-2026-10-21' : report.sourceId;
  const sources = provenance.snapshots.map((entry) => ({
    id: snapshotId(entry), path: `maps/source/ibge/${entry.path}`, source: entry.url,
    version: 'Official IBGE API snapshot collected 2026-10-21; no reference year asserted',
    referencePeriod: null, collectedAt: entry.collectedAt, bytes: entry.bytes, sha256: entry.sha256,
    ...shared, status: 'pinned-offline-source-not-deployed', transform: report.transform,
    purpose: entry.path.startsWith('uf-metadata/') ? 'Official UF centroid used as a checked label anchor; areas are not exported'
      : entry.path.startsWith('uf-catalog') ? 'Official UTF-8 names, IBGE geocodes and UF abbreviations'
        : 'Official simplified geometry for all 27 Brazilian federative units; no additional simplification',
    limitations: ['The unversioned API snapshot is distinct from the archived annual 2025 mesh.',
      'Source files support offline asset preparation and are not copied into the runtime bundle.'],
  }));
  const archive = provenance.referenceArchive;
  sources.push({ id: 'ibge-brazil-uf-2025-reference', path: `maps/source/ibge/${archive.path}`,
    source: archive.url, version: 'IBGE Malha Municipal Digital 2025, BR_UF_2025',
    referencePeriod: 2025, collectedAt: archive.collectedAt, bytes: archive.bytes, sha256: archive.sha256,
    ...shared, status: 'archived-reference-not-deployed', purpose: archive.purpose,
    limitations: ['This complete annual SHP archive is retained for reference; it is not used as runtime geometry.',
      'Its reference year does not date the independently collected API snapshot.'],
  });
  const sourceIds = provenance.snapshots.map(snapshotId);
  const provenanceBytes = await pinnedBytes(root, `${sourceDirectory}/snapshot-provenance.json`, provenanceHash);
  sources.push({ id: 'ibge-brazil-source-provenance-2026-10-21', path: 'maps/source/ibge/snapshot-provenance.json',
    source: 'Recorded official response URLs, collection timestamps, byte counts and SHA-256 pins',
    derivedFrom: [...sourceIds, 'ibge-brazil-uf-2025-reference'], version: 'IBGE source snapshot provenance v1',
    bytes: provenanceBytes.length, sha256: provenanceHash, ...shared, status: 'pinned-provenance-not-deployed',
  });
  const reportBytes = await readFile(resolve(root, sourceDirectory, 'brazil-regions-report.json'));
  assert.deepEqual(json(reportBytes), report, 'The persisted preparation report must match the validated output');
  sources.push({ id: 'ibge-brazil-regions-preparation-report', path: 'maps/source/ibge/brazil-regions-report.json',
    source: 'Reproducible offline preparation report', derivedFrom: ['ibge-brazil-source-provenance-2026-10-21', 'natural-earth-admin1-10m'],
    version: 'IBGE Brazilian region preparation v1', bytes: reportBytes.length, sha256: digest(reportBytes),
    ...shared, status: 'preparation-evidence-not-deployed', transform: report.transform,
  });
  const prepared = { id: 'atlas-world-regions-bra', ...report.output,
    source: 'IBGE simplified API geometry, official UF names and centroids; Natural Earth legacy identities retained',
    derivedFrom: [...sourceIds, 'ibge-brazil-source-provenance-2026-10-21', 'natural-earth-admin1-10m'],
    version: 'Brazilian UF snapshot collected 2026-10-21; API reference year not declared', referencePeriod: null,
    ...shared, status: 'prepared-and-incorporated-visual-qa-pending', transform: 'node tools/prepare-maps.mjs',
    preparationStage: report.transform, limitations: report.limitations,
  };
  return { sources, prepared };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arguments_ = process.argv.slice(2);
  assert.ok(arguments_.every((argument) => argument === '--check'), 'Only --check is supported; preparation is offline');
  const report = await prepareBrazilRegions({ check: arguments_.includes('--check') });
  console.log(JSON.stringify({ output: report.output, statistics: report.statistics, indexEffects: report.indexEffects,
    sourcePeriod: report.sourcePeriod, sourceProvenance: report.sourceProvenance, checkOnly: arguments_.includes('--check') }, null, 2));
}
