import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const tag = 'v5.1.2';
const definitions = [
  { key: 'lakes', bytes: 5043554,
    sha256: '2d036f53dedec578001c5c30c2959ee7d4eebc1306900fa4367c49929ec8f2d9',
    features: 1355, output: 'physical-water.json' },
  { key: 'rivers_lake_centerlines', bytes: 7307743,
    sha256: 'bb854a900ecbd3b408df46d5e16e3e0f974ba55993f9d8b5c26e855273c0905a',
    features: 1455, output: 'physical-rivers.json' },
];
const licenseUrl = 'https://www.naturalearthdata.com/about/terms-of-use/';
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const entries = [];
const reports = [];

function inspectGeometry(geometry, polygon) {
  assert.ok(geometry && (polygon ? ['Polygon', 'MultiPolygon'] : ['LineString', 'MultiLineString'])
    .includes(geometry.type), `Unexpected geometry ${geometry?.type}`);
  const lines = polygon ? (geometry.type === 'Polygon' ? geometry.coordinates : geometry.coordinates.flat())
    : geometry.type === 'LineString' ? [geometry.coordinates] : geometry.coordinates;
  let vertices = 0;
  for (const line of lines) {
    assert.ok(Array.isArray(line) && line.length >= (polygon ? 4 : 2));
    for (const point of line) {
      assert.ok(Array.isArray(point) && point.length === 2 && point.every(Number.isFinite)
        && Math.abs(point[0]) <= 180 && Math.abs(point[1]) <= 90);
      vertices++;
    }
    if (polygon) assert.deepEqual(line[0], line.at(-1), 'Open water ring');
  }
  return vertices;
}

await mkdir(resolve(root, 'assets/maps/source/physical'), { recursive: true });
await mkdir(resolve(root, 'assets/maps/generated'), { recursive: true });
await mkdir(resolve(root, 'frontend/public/maps'), { recursive: true });
for (const definition of definitions) {
  const filename = `ne-10m-${definition.key.replaceAll('_', '-')}.geojson`;
  const path = `maps/source/physical/${filename}`;
  const source = `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/${tag}/geojson/ne_10m_${definition.key}.geojson`;
  const absolutePath = resolve(root, 'assets', path);
  if (process.argv.includes('--download')) {
    const response = await fetch(source);
    assert.ok(response.ok, `Source download failed: ${response.status}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(sha256(bytes), definition.sha256, 'Downloaded source differs from reviewed pin');
    await writeFile(absolutePath, bytes);
  }
  const input = await readFile(absolutePath);
  assert.equal(input.length, definition.bytes);
  assert.equal(sha256(input), definition.sha256, 'Physical source hash differs');
  const data = JSON.parse(input.toString('utf8'));
  assert.equal(data.type, 'FeatureCollection');
  assert.equal(data.features.length, definition.features);
  const polygon = definition.key === 'lakes';
  let vertices = 0;
  const identifiers = new Set();
  const features = data.features.map((feature, index) => {
    vertices += inspectGeometry(feature.geometry, polygon);
    const id = polygon ? `NE-LAKE-${feature.properties.ne_id}` : `NE-RIVER-${index}`;
    assert.ok(!identifiers.has(id), 'Duplicate physical feature');
    identifiers.add(id);
    const properties = feature.properties;
    assert.ok((polygon ? ['Lake', 'Reservoir', 'Alkaline Lake'] : ['River', 'Lake Centerline'])
      .includes(properties.featurecla));
    return { type: 'Feature', properties: {
      id, code: id, name: properties.name || properties.featurecla,
      ...(properties.name_pt ? { namePt: properties.name_pt } : {}),
      featureClass: properties.featurecla, labelRank: properties.scalerank,
      minZoom: properties.min_zoom,
    }, geometry: feature.geometry };
  });
  const output = Buffer.from(`${JSON.stringify({ type: 'FeatureCollection', features })}\n`);
  const outputPath = `maps/generated/${definition.output}`;
  await writeFile(resolve(root, 'assets', outputPath), output);
  await writeFile(resolve(root, 'frontend/public/maps', definition.output), output);
  const limitations = [
    '10m means 1:10,000,000 cartographic scale, not ten-meter ground resolution',
    'Generalized, incomplete, fixed historical source; not a cadastral or current shoreline survey',
    ...(polygon ? ['Seasonal extent and small local reservoirs are not inferred beyond the source geometry']
      : ['Centerlines have no authoritative physical width and do not classify land as water']),
  ];
  const common = { version: `Natural Earth repository tag ${tag}`, license: 'public-domain', licenseUrl,
    credit: 'Made with Natural Earth', transform: 'node tools/prepare-physical-geography.mjs', limitations };
  entries.push({ id: `natural-earth-physical-${definition.key.replaceAll('_', '-')}-10m`, path,
    source, bytes: input.length, sha256: definition.sha256, ...common,
    status: 'incorporated-through-physical-geography-pipeline' });
  entries.push({ id: `atlas-${definition.output.replace('.json', '')}`, path: outputPath, source,
    bytes: output.length, sha256: sha256(output), ...common, status: 'prepared-local-asset',
    deployedPath: `frontend/public/maps/${definition.output}` });
  reports.push({ file: definition.output, features: features.length, vertices,
    bytes: output.length, sha256: sha256(output), geometryPreserved: true });
}
const manifest = { schemaVersion: 1, replacesIds: entries.map((entry) => entry.id), assets: entries };
await writeFile(resolve(root, 'assets/maps/generated/physical-manifest-entries.json'),
  `${JSON.stringify(manifest, null, 2)}\n`);
console.log(JSON.stringify({ sourcesPinned: definitions.length, outputs: reports }, null, 2));
