import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, lstat, mkdir, realpath, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brazilManifestEntries, prepareBrazilRegions } from './prepare-brazil-regions.mjs';
import { cloudStyleIndexSha256, readCloudStyleSources } from './verify-assets.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
async function prepareCloudStyles() {
  // Validate all four originals before publishing any copy. The index is written last.
  const { metadataBytes, sources } = await readCloudStyleSources(root);
  const directory = resolve(root, 'frontend/public/art/clouds');
  await mkdir(directory, { recursive: true });
  const actualRoot = await realpath(root);
  const actualDirectory = await realpath(directory);
  const remainder = relative(actualRoot, actualDirectory);
  assert.ok(remainder && remainder !== '..' && !remainder.startsWith(`..${sep}`)
    && !isAbsolute(remainder), 'Cloud styles output directory escapes the project');
  async function publish(name, bytes) {
    const destination = resolve(actualDirectory, name);
    try {
      const existing = await lstat(destination);
      assert.ok(existing.isFile() && !existing.isSymbolicLink(), `Unsafe cloud styles destination: ${name}`);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    await writeFile(destination, bytes);
  }
  for (const { style, bytes } of sources) await publish(style.image, bytes);
  await publish('cloud-styles-v1.json', metadataBytes);
  return { variants: sources.length, indexSha256: cloudStyleIndexSha256,
    deployedDirectory: 'frontend/public/art/clouds',
    files: sources.map(({ style }) => ({ id: style.id, image: style.image, sha256: style.sha256, bytes: style.bytes })) };
}
const cloudStyles = await prepareCloudStyles();
if (process.argv.includes('--clouds-only')) {
  console.log(JSON.stringify({ cloudStyles }, null, 2));
  process.exit(0);
}
const version = 'Natural Earth v5.1.2';
const definitions = {
  coarse: ['ne-50m-admin-0-countries.geojson', '3e458fc036ad0a66411f2c1e6cac49c5d7bfb81cb1123bc513b22511a2b7fdeb'],
  detail: ['ne-10m-admin-0-countries.geojson', '239eec57ac17f100a11e2536cffc56752c318b50ae765b0918ff7aab4ce8f255'],
  regions: ['ne-10m-admin-1-states-provinces.geojson', '22d0e3ad85eb3e27f17cabf8ba2d50e554fbc27a87796ff891d958185da62fb5'],
  places: ['ne-10m-populated-places.geojson', '9b8e3de09048ef00dfc70357dbb9fa324493f214b5e0ae4daf1aa79a8d10116b'],
};
const sourceIds = {
  coarse: 'natural-earth-admin0-50m', detail: 'natural-earth-admin0-10m',
  regions: 'natural-earth-admin1-10m', places: 'natural-earth-populated-places-10m',
};
const sourceSizes = new Map();
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const text = (value) => typeof value === 'string' && value.trim() ? value.trim() : undefined;
const optionalText = (key, value) => text(value) ? { [key]: text(value) } : {};
const compareIds = (a, b) => a.properties.id < b.properties.id ? -1 : a.properties.id > b.properties.id ? 1 : 0;
const validPoint = (point) => Array.isArray(point) && point.length >= 2
  && Number.isFinite(point[0]) && Math.abs(point[0]) <= 180
  && Number.isFinite(point[1]) && Math.abs(point[1]) <= 90;
const labelPoint = (longitude, latitude) => validPoint([longitude, latitude])
  ? { labelPoint: [longitude, latitude] } : {};
const labelMetadata = (rank, minZoom) => ({
  ...(Number.isFinite(rank) && rank >= 0 ? { labelRank: rank } : {}),
  ...(Number.isFinite(minZoom) && minZoom >= 0 ? { minZoom } : {}),
});
async function readSource([file, expectedHash]) {
  const bytes = await readFile(resolve(root, 'assets/maps/source', file));
  assert.equal(digest(bytes), expectedHash, `${file}: source hash mismatch; review the manifest before updating`);
  sourceSizes.set(file, bytes.length);
  const data = JSON.parse(bytes.toString('utf8'));
  assert.equal(data.type, 'FeatureCollection', `${file}: expected GeoJSON FeatureCollection`);
  assert.ok(Array.isArray(data.features), `${file}: features must be an array`);
  return data.features;
}
const sources = Object.fromEntries(await Promise.all(Object.entries(definitions)
  .map(async ([key, definition]) => [key, await readSource(definition)])));

function countryFeature({ properties, geometry }) {
  const code = text(properties.ADM0_A3);
  assert.ok(code, 'Country requires stable ADM0_A3');
  return { type: 'Feature', id: code, properties: {
    id: code, code, name: text(properties.ADMIN) ?? text(properties.NAME) ?? code,
    ...optionalText('namePt', properties.NAME_PT),
    ...labelPoint(properties.LABEL_X, properties.LABEL_Y),
    ...labelMetadata(properties.LABELRANK, properties.MIN_ZOOM),
  }, geometry };
}
const originalCoarse = sources.coarse.map(countryFeature);
assert.equal(originalCoarse.length, 242, 'The complete 50m ADM0 catalog must remain available');
const detail = sources.detail.map(countryFeature).sort(compareIds);
assert.equal(detail.length, 258, 'The complete 10m ADM0 catalog must remain available');
const countryCodes = new Set(detail.map(({ properties }) => properties.code));
assert.equal(countryCodes.size, detail.length, 'Duplicate ADM0 identifiers');
for (const { properties } of originalCoarse) {
  assert.ok(countryCodes.has(properties.code), `Detailed map is missing existing country ${properties.code}`);
}
// Keep all original 50m geometry intact. Add units absent at 50m from
// the detailed source, making the selectable catalog identical at both LODs.
const originalCodes = new Set(originalCoarse.map(({ properties }) => properties.code));
const coarseFallbacks = detail.filter(({ properties }) => !originalCodes.has(properties.code));
const coarse = [...originalCoarse, ...coarseFallbacks].sort(compareIds);
const referenceCounts = { BRA: 27, USA: 51, CAN: 13, CUB: 16 };
for (const code of Object.keys(referenceCounts)) assert.ok(countryCodes.has(code), `Missing initial country ${code}`);

const regions = sources.regions
  .map(({ properties, geometry }) => {
    const id = text(properties.adm1_code);
    assert.ok(id, 'Region requires stable adm1_code');
    return { type: 'Feature', id, properties: {
      id, code: id, countryCode: properties.adm0_a3,
      name: text(properties.name) ?? text(properties.name_en) ?? id,
      ...optionalText('namePt', properties.name_pt),
      ...optionalText('isoCode', properties.iso_3166_2),
      ...labelPoint(properties.longitude, properties.latitude),
      ...labelMetadata(properties.labelrank, properties.min_zoom),
    }, geometry };
  }).sort(compareIds);
for (const [code, count] of Object.entries(referenceCounts)) {
  assert.equal(regions.filter(({ properties }) => properties.countryCode === code).length, count,
    `${code}: unexpected ADM1 count`);
}
assert.ok(regions.some(({ properties }) => properties.countryCode === 'BRA' && properties.isoCode === 'BR-DF'),
  'Brazil must include Distrito Federal among its 27 units');

// Country and place layers do not always use the same code convention. Use
// authoritative ISO aliases first, then the place's source sovereign code.
const countryAliases = new Map();
for (const { properties } of sources.detail) {
  for (const alias of [properties.ISO_A3, properties.ISO_A3_EH, properties.ADM0_ISO]) {
    if (typeof alias !== 'string' || !/^[A-Z]{3}$/.test(alias)) continue;
    const candidates = countryAliases.get(alias) ?? new Set();
    candidates.add(properties.ADM0_A3);
    countryAliases.set(alias, candidates);
  }
}
function canonicalCountry(code) {
  if (countryCodes.has(code)) return code;
  const candidates = countryAliases.get(code);
  return candidates?.size === 1 ? [...candidates][0] : undefined;
}
const placeCountryAliases = new Map();
const places = sources.places
  .map(({ properties, geometry }) => {
    assert.ok(Number.isSafeInteger(properties.NE_ID) && properties.NE_ID > 0, 'Place requires a stable NE_ID');
    const countryCode = canonicalCountry(properties.ADM0_A3) ?? canonicalCountry(properties.SOV_A3);
    assert.ok(countryCode, `No ADM0 match for place ${properties.NAME}: ${properties.ADM0_A3}`);
    if (countryCode !== properties.ADM0_A3) placeCountryAliases.set(properties.ADM0_A3, countryCode);
    const id = `NE-${properties.NE_ID}`;
    return { type: 'Feature', id, properties: {
      id, code: id, countryCode,
      ...(countryCode !== properties.ADM0_A3 ? { sourceCountryCode: properties.ADM0_A3 } : {}),
      name: text(properties.NAME) ?? text(properties.NAME_EN) ?? id,
      ...optionalText('namePt', properties.NAME_PT),
      ...labelPoint(...geometry.coordinates),
      ...labelMetadata(properties.LABELRANK, properties.MIN_ZOOM),
      isCapital: properties.ADM0CAP === 1,
    }, geometry };
  }).sort(compareIds);
for (const code of Object.keys(referenceCounts)) {
  assert.ok(places.some(({ properties }) => properties.countryCode === code && properties.isCapital),
    `Missing reference capital for ${code}`);
}
function validateFeature(feature, expectedGeometry) {
  assert.equal(feature.type, 'Feature');
  assert.ok(feature.properties.id && feature.properties.code && feature.properties.name);
  assert.ok(expectedGeometry.includes(feature.geometry.type), `Unexpected geometry for ${feature.properties.id}`);
  if (feature.properties.countryCode) assert.ok(countryCodes.has(feature.properties.countryCode));
  if (feature.geometry.type === 'Point') {
    assert.ok(validPoint(feature.geometry.coordinates), `Invalid point for ${feature.properties.id}`);
    return;
  }
  const polygons = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
  for (const polygon of polygons) {
    assert.ok(polygon.length > 0, `Missing exterior ring for ${feature.properties.id}`);
    for (const ring of polygon) {
      assert.ok(ring.length >= 4 && ring.every(validPoint), `Invalid ring for ${feature.properties.id}`);
      assert.deepEqual(ring[0], ring.at(-1), `Unclosed ring for ${feature.properties.id}`);
    }
  }
}
const collections = [
  ['world.json', coarse, '1:50,000,000; 16 missing units retain 1:10,000,000 geometry'],
  ['world-detail.json', detail, '1:10,000,000'],
  ['world-places.json', places, '1:10,000,000'],
];
assert.equal(regions.length, 4596, 'Every source ADM1 feature must be preserved');
assert.equal(places.length, 7342, 'Every source populated place must be preserved');
const regionsByCountry = new Map();
for (const region of regions) {
  const countryRegions = regionsByCountry.get(region.properties.countryCode) ?? [];
  countryRegions.push(region);
  regionsByCountry.set(region.properties.countryCode, countryRegions);
}
const regionIndex = [...regionsByCountry.entries()].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
  .map(([countryCode, features]) => ({ countryCode, file: `regions/${countryCode}.json`, features: features.length }));
for (const entry of regionIndex) collections.push([entry.file, regionsByCountry.get(entry.countryCode), '1:10,000,000']);
const reports = [];
for (const [filename, features, scale] of collections) {
  const ids = new Set();
  for (const feature of features) {
    validateFeature(feature, filename.includes('places') ? ['Point'] : ['Polygon', 'MultiPolygon']);
    assert.ok(!ids.has(feature.properties.id), `Duplicate identifier in ${filename}: ${feature.properties.id}`);
    ids.add(feature.properties.id);
  }
  const data = { type: 'FeatureCollection', metadata: {
    source: version, sourceScale: scale, coordinates: 'WGS84 longitude,latitude',
    scope: 'Global ADM0 catalog; complete source geometries retained without continent or bounding-box clipping',
    minZoomMeaning: 'Original Natural Earth cartographic zoom, not the application camera multiplier',
    populationData: 'Not exported; these assets do not define current population or simulation indicators',
  }, features };
  const result = `${JSON.stringify(data)}\n`;
  reports.push({ filename, features: features.length, bytes: Buffer.byteLength(result), sha256: digest(result), result });
}
const indexResult = `${JSON.stringify({ schemaVersion: 1, source: version, totalFeatures: regions.length,
  countries: regionIndex })}\n`;
reports.push({ filename: 'world-regions.json', features: regions.length, bytes: Buffer.byteLength(indexResult),
  sha256: digest(indexResult), result: indexResult });
// Validate every collection before publishing either copy of the prepared data.
for (const { filename, result } of reports) {
  for (const directory of ['assets/maps/generated', 'frontend/public/maps']) {
    const destination = resolve(root, directory, filename);
    await mkdir(dirname(destination), { recursive: true });
    await writeFile(destination, result);
  }
}
// Replace only Brazil after the global Natural Earth publication. This stage is
// offline, retains compatible identities, and validates the unchanged index.
const brazil = await prepareBrazilRegions({ root });
const brazilManifest = await brazilManifestEntries({ root, report: brazil });
const brazilOutput = reports.find(({ filename }) => filename === 'regions/BRA.json');
assert.ok(brazilOutput, 'Global report must contain the Brazilian region asset');
Object.assign(brazilOutput, { features: brazil.output.features, bytes: brazil.output.bytes,
  sha256: brazil.output.sha256, result: await readFile(resolve(root, brazil.output.deployedPath), 'utf8') });
// Keep the shared asset manifest under its single editor. Produce exact entries
// for the owner to merge after the terrain migration, without concurrent edits.
const licenseUrl = 'https://www.naturalearthdata.com/about/terms-of-use/';
const sourceEntries = Object.entries(definitions).map(([key, [file, sha256]]) => ({
  id: sourceIds[key], path: `maps/source/${file}`,
  source: `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/${file.replaceAll('-', '_')}`,
  version: 'Natural Earth repository tag v5.1.2', bytes: sourceSizes.get(file), sha256,
  license: 'public-domain', licenseUrl, credit: 'Made with Natural Earth',
  status: 'incorporated-through-global-map-pipeline', transform: 'node tools/prepare-maps.mjs',
  purpose: key === 'places' ? 'Named settlement positions and cartographic priority, without population estimates'
    : key === 'regions' ? 'Global ADM1 geometry, published in separate country files'
      : 'Complete global ADM0 source geometry',
  limitations: ['Cartographic source, not a current census or calibrated simulation scenario',
    'Source territorial conventions include non-sovereign and disputed units; scenario review remains necessary',
    '10m and 50m denote cartographic map scales, not meters per pixel'],
}));
const preparedEntries = reports.map(({ filename, features, bytes, sha256 }) => filename === 'regions/BRA.json'
  ? brazilManifest.prepared : ({
  id: filename.startsWith('regions/') ? `atlas-world-regions-${filename.slice(8, -5).toLowerCase()}`
    : `atlas-${filename.slice(0, -5)}`,
  path: `maps/generated/${filename}`, deployedPath: `frontend/public/maps/${filename}`,
  source: 'Reproducible derivative of pinned Natural Earth sources',
  derivedFrom: filename === 'world.json' ? [sourceIds.coarse, sourceIds.detail]
    : filename === 'world-detail.json' ? [sourceIds.detail]
      : filename === 'world-places.json' ? [sourceIds.places, sourceIds.detail] : [sourceIds.regions, sourceIds.detail],
  version: 'v2 global, Natural Earth repository tag v5.1.2', features, bytes, sha256,
  license: 'public-domain', licenseUrl, credit: 'Made with Natural Earth',
  status: 'prepared-and-incorporated-visual-qa-pending', transform: 'node tools/prepare-maps.mjs',
  limitations: ['Not a complete political scenario or proof of current administrative boundaries',
    'Source minZoom is a cartographic rank, not the application camera multiplier',
    'Geometry and names do not implement cities, buildings or simulation indicators'],
}));
await writeFile(resolve(root, 'assets/maps/generated/world-manifest-entries.json'), `${JSON.stringify({ schemaVersion: 1,
  replacesIds: [...Object.values(sourceIds), 'atlas-americas-coarse', 'atlas-americas-detail',
    'atlas-americas-regions', 'atlas-americas-places', ...brazilManifest.sources.map(({ id }) => id),
    brazilManifest.prepared.id], assets: [...sourceEntries, ...brazilManifest.sources, ...preparedEntries] }, null, 2)}\n`);
const regionReports = reports.filter(({ filename }) => filename.startsWith('regions/'));
console.log(JSON.stringify({ sourceVersion: version, cloudStyles, countriesAndTerritories: detail.length,
  originalCoarseFeatures: originalCoarse.length,
  coarseFallbackCodes: coarseFallbacks.map(({ properties }) => properties.code),
  referenceRegions: referenceCounts,
  brazilRegions: { source: brazil.sourceId, sourcePeriod: brazil.sourcePeriod, ...brazil.output, statistics: brazil.statistics },
  regions: regions.length, places: places.length, placeCountryAliases: Object.fromEntries(placeCountryAliases),
  regionFiles: { count: regionReports.length, bytes: regionReports.reduce((sum, report) => sum + report.bytes, 0),
    largestBytes: Math.max(...regionReports.map(({ bytes }) => bytes)) },
  outputs: reports.filter(({ filename }) => !filename.startsWith('regions/')).map(({ result: _result, ...report }) => report),
}, null, 2));
