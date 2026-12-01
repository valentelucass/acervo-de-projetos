import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { brazilManifestEntries, buildBrazilRegions, prepareBrazilRegions, validateBrazilRegions } from './prepare-brazil-regions.mjs';

const prepared = await buildBrazilRegions();

test('official snapshot preserves all 27 units, islands, names and compatible identities', () => {
  const byUf = new Map(prepared.collection.features.map((feature) => [feature.properties.ufCode, feature]));
  assert.equal(byUf.size, 27);
  assert.equal(byUf.get('DF').properties.namePt, 'Distrito Federal');
  assert.equal(byUf.get('SP').properties.namePt, 'São Paulo');
  assert.equal(byUf.get('RO').properties.namePt, 'Rondônia');
  assert.equal(byUf.get('GO').properties.namePt, 'Goiás');
  assert.equal(byUf.get('DF').properties.id, 'BRA-599');
  assert.equal(byUf.get('SP').properties.id, 'BRA-1311');
  assert.equal(byUf.get('DF').properties.ibgeCode, '53');
  assert.equal(byUf.get('SP').properties.isoCode, 'BR-SP');
  assert.equal(prepared.statistics.polygons, 98);
  assert.equal(prepared.statistics.vertices, 51987);
  assert.ok(Buffer.byteLength(prepared.serialized) < 1024 * 1024);
  assert.equal(prepared.collection.metadata.sourcePeriod, null, 'Annual archive must not date the unversioned API mesh');
});

test('preparation is deterministic and published copies reproduce byte for byte', async () => {
  const second = await buildBrazilRegions();
  assert.equal(second.serialized, prepared.serialized);
  const report = await prepareBrazilRegions({ check: true });
  assert.equal(report.output.features, 27);
  assert.equal(report.output.bytes, Buffer.byteLength(prepared.serialized));
  assert.ok(report.indexEffects.every((index) => index.brazilFeatures === 27 && index.changed === false));
});

test('manifest keeps official sources and annual reference distinct from the deployed API derivative', async () => {
  const report = await prepareBrazilRegions({ check: true });
  const manifest = await brazilManifestEntries({ report });
  assert.equal(manifest.sources.length, 32);
  assert.equal(new Set(manifest.sources.map((source) => source.id)).size, 32);
  assert.ok(manifest.sources.every((source) => !('deployedPath' in source)));
  assert.equal(manifest.prepared.deployedPath, 'frontend/public/maps/regions/BRA.json');
  assert.equal(manifest.prepared.referencePeriod, null);
  assert.equal(manifest.prepared.sha256, report.output.sha256);
  const archive = manifest.sources.find((source) => source.id === 'ibge-brazil-uf-2025-reference');
  assert.equal(archive.referencePeriod, 2025);
  assert.ok(!manifest.prepared.derivedFrom.includes(archive.id), 'The annual SHP is not the runtime geometry');
  assert.ok(manifest.sources.some((source) => source.id === 'ibge-brazil-uf-metadata-53-2026-10-21'));
  assert.ok(manifest.prepared.derivedFrom.includes('natural-earth-admin1-10m'), 'Preserved legacy IDs need their source');
  assert.equal(manifest.prepared.license, 'IBGE-data-terms-with-attribution');
});

test('missing or duplicated units cannot silently replace the Brazilian asset', () => {
  const missing = structuredClone(prepared.collection);
  missing.features.pop();
  assert.throws(() => validateBrazilRegions(missing), /exactly 27/);
  const duplicate = structuredClone(prepared.collection);
  duplicate.features[1] = structuredClone(duplicate.features[0]);
  assert.throws(() => validateBrazilRegions(duplicate), /Duplicate UF/);
});

test('unclosed rings and invalid geographic coordinates are rejected', () => {
  const unclosed = structuredClone(prepared.collection);
  const polygon = unclosed.features.find((feature) => feature.geometry.type === 'Polygon');
  polygon.geometry.coordinates[0].at(-1)[0] += 0.01;
  assert.throws(() => validateBrazilRegions(unclosed), /Unclosed/);
  const invalid = structuredClone(prepared.collection);
  const invalidPolygon = invalid.features.find((feature) => feature.geometry.type === 'Polygon');
  invalidPolygon.geometry.coordinates[0][0][0] = 181;
  invalidPolygon.geometry.coordinates[0].at(-1)[0] = 181;
  assert.throws(() => validateBrazilRegions(invalid), /Invalid ring or coordinate/);
});

test('anchors outside their UF and corrupted Portuguese names are rejected', () => {
  const outside = structuredClone(prepared.collection);
  outside.features[0].properties.labelPoint = [0, 0];
  assert.throws(() => validateBrazilRegions(outside), /outside simplified geometry/);
  const damaged = structuredClone(prepared.collection);
  const df = damaged.features.find((feature) => feature.properties.ufCode === 'DF');
  df.properties.name = df.properties.namePt = 'Federal';
  assert.throws(() => validateBrazilRegions(damaged), /Distrito Federal/);
});

test('source changes fail the pinned snapshot before any output is written', async () => {
  const temporaryRoot = await mkdtemp(join(tmpdir(), 'atlas-brazil-regions-'));
  try {
    const source = join(temporaryRoot, 'assets/maps/source/ibge');
    await mkdir(source, { recursive: true });
    await writeFile(join(source, 'snapshot-provenance.json'), '{}\n');
    await assert.rejects(prepareBrazilRegions({ root: temporaryRoot }), /pinned SHA-256 mismatch/);
    await assert.rejects(readFile(join(temporaryRoot, 'assets/maps/generated/regions/BRA.json')), { code: 'ENOENT' });
  } finally {
    assert.equal(dirname(resolve(temporaryRoot)), resolve(tmpdir()));
    assert.ok(basename(temporaryRoot).startsWith('atlas-brazil-regions-'));
    await rm(temporaryRoot, { recursive: true, force: true });
  }
});
