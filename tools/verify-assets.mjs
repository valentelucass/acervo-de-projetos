import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, realpath, stat } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve, sep, win32 } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptPath = fileURLToPath(import.meta.url);
const defaultRoot = resolve(dirname(scriptPath), '..');
const sha256Pattern = /^[a-f\d]{64}$/i;
export const cloudStyleIndexSha256 = '43eff3e74f6fc77d0ffa355ea6b86534ceaa82696fb6443cb63c9581c7256198';
const cloudStyleSourceIndex = 'art/cloud-studies/cloud-styles-v1.json';
const cloudStyleDeployedDirectory = 'frontend/public/art/clouds';
const cloudStyleIds = ['compact-cumulus', 'low-banks', 'thin-sparse', 'dense-shadowed'];

function assertContained(base, candidate, label) {
  const remainder = relative(base, candidate);
  assert.ok(remainder && remainder !== '..' && !remainder.startsWith(`..${sep}`)
    && !isAbsolute(remainder), `${label}: path escapes its permitted directory`);
}

async function containedFile(base, assetPath, projectRoot, label) {
  assert.equal(typeof assetPath, 'string', `${label}: path must be a string`);
  assert.ok(assetPath.length && !assetPath.includes('\0') && !assetPath.includes(':')
    && !isAbsolute(assetPath) && !win32.isAbsolute(assetPath), `${label}: invalid relative path`);
  const normalized = assetPath.replaceAll('\\', '/');
  assert.ok(normalized.split('/').every((part) => part && part !== '.' && part !== '..'),
    `${label}: path traversal or empty segments are not allowed`);
  const candidate = resolve(base, normalized);
  assertContained(base, candidate, label);
  const actual = await realpath(candidate);
  assertContained(base, actual, label);
  assertContained(projectRoot, actual, label);
  assert.ok((await stat(actual)).isFile(), `${label}: expected a regular file`);
  return actual;
}

function assertHash(value, label) {
  assert.ok(typeof value === 'string' && sha256Pattern.test(value), `${label}: invalid SHA-256`);
}

/** Preflight the four original PNGs before publishing any of their runtime copies. */
export async function readCloudStyleSources(projectDirectory = defaultRoot) {
  const projectRoot = await realpath(resolve(projectDirectory));
  const assetsRoot = await realpath(resolve(projectRoot, 'assets'));
  const metadataPath = await containedFile(assetsRoot, cloudStyleSourceIndex, projectRoot, 'cloud styles index');
  const metadataBytes = await readFile(metadataPath);
  assert.equal(createHash('sha256').update(metadataBytes).digest('hex'), cloudStyleIndexSha256,
    'Cloud styles index changed; review its asset pins before updating the tooling');
  const metadata = JSON.parse(metadataBytes.toString('utf8'));
  assert.equal(metadata.schemaVersion, 1, 'Unsupported cloud styles schema');
  assert.ok(Array.isArray(metadata.styles) && metadata.styles.length === cloudStyleIds.length,
    'Cloud styles index must contain exactly four approved variants');
  const ids = new Set();
  const images = new Set();
  const sources = [];
  for (const style of metadata.styles) {
    assert.ok(style && typeof style === 'object' && cloudStyleIds.includes(style.id) && !ids.has(style.id),
      'Unknown or duplicate cloud style id');
    ids.add(style.id);
    assert.ok(typeof style.image === 'string' && /^[a-z0-9-]+\.png$/.test(style.image)
      && !images.has(style.image), `${style.id}: invalid or duplicate PNG filename`);
    images.add(style.image);
    assertHash(style.sha256, style.id);
    assert.ok([style.width, style.height].every((value) => Number.isSafeInteger(value) && value > 0 && value <= 4096),
      `${style.id}: invalid PNG dimensions`);
    assert.ok(Number.isSafeInteger(style.bytes) && style.bytes > 0 && style.bytes <= 16 * 1024 * 1024,
      `${style.id}: invalid PNG byte count`);
    const path = await containedFile(dirname(metadataPath), style.image, projectRoot, style.id);
    const bytes = await readFile(path);
    assert.equal(bytes.length, style.bytes, `${style.id}: PNG byte count differs`);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), style.sha256, `${style.id}: PNG hash differs`);
    assert.ok(bytes.length >= 33, `${style.id}: truncated PNG header`);
    assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${style.id}: expected PNG`);
    assert.equal(bytes.readUInt32BE(8), 13, `${style.id}: invalid IHDR size`);
    assert.equal(bytes.subarray(12, 16).toString('ascii'), 'IHDR', `${style.id}: missing IHDR`);
    assert.equal(bytes.readUInt32BE(16), style.width, `${style.id}: PNG width differs`);
    assert.equal(bytes.readUInt32BE(20), style.height, `${style.id}: PNG height differs`);
    assert.equal(bytes[24], 8, `${style.id}: expected 8-bit PNG`);
    assert.equal(bytes[25], 6, `${style.id}: expected RGBA PNG`);
    sources.push({ style, path, bytes });
  }
  return { metadata, metadataBytes, metadataPath, sources };
}

function assertBounds(bounds, expected, label) {
  assert.ok(Array.isArray(bounds) && bounds.length === 4 && bounds.every(Number.isFinite),
    `${label}: bounds must contain four finite numbers`);
  const [west, south, east, north] = bounds;
  assert.ok(west >= -180 && east <= 180 && south >= -90 && north <= 90
    && west < east && south < north, `${label}: invalid geographic bounds`);
  if (expected) assert.deepEqual(bounds, expected, `${label}: geographic coverage differs from the expected grid`);
}

export async function verifyAssets(projectDirectory = defaultRoot) {
  const projectRoot = await realpath(resolve(projectDirectory));
  const assetsRoot = await realpath(resolve(projectRoot, 'assets'));
  assertContained(projectRoot, assetsRoot, 'assets');
  const manifestPath = await containedFile(assetsRoot, 'manifest.json', projectRoot, 'manifest');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  assert.equal(manifest.schemaVersion, 1, 'Unsupported asset manifest schema');
  assert.ok(Array.isArray(manifest.assets), 'Asset manifest requires an assets array');
  const fileHashes = new Map();
  const assetIds = new Set();
  let verifiedAssets = 0;
  let deployedCopies = 0;
  let skippedEntries = 0;
  const provenanceOnlyEntries = [];

  async function verifyFile(base, file, expectedHash, label, expectedBytes) {
    assertHash(expectedHash, label);
    const path = await containedFile(base, file, projectRoot, label);
    let value = fileHashes.get(path);
    if (!value) {
      const hash = createHash('sha256');
      for await (const chunk of createReadStream(path)) hash.update(chunk);
      value = { sha256: hash.digest('hex'), bytes: (await stat(path)).size };
      fileHashes.set(path, value);
    }
    if (value.sha256 !== expectedHash.toLowerCase()) {
      const authoringHint = label === 'terrain authoring script'
        ? '\nTerrain authoring changed. Regenerate the terrain and update assets/manifest.json before building.'
        : '';
      throw new Error(`${label}: SHA-256 mismatch\nFile: ${relative(projectRoot, path)}\nExpected: ${expectedHash.toLowerCase()}\nActual: ${value.sha256}${authoringHint}`);
    }
    if (expectedBytes !== undefined) {
      assert.ok(Number.isSafeInteger(expectedBytes) && expectedBytes >= 0, `${label}: invalid byte count`);
      assert.equal(value.bytes, expectedBytes, `${label}: byte count mismatch`);
    }
    return path;
  }

  for (const asset of manifest.assets) {
    assert.ok(asset && typeof asset === 'object' && !Array.isArray(asset), 'Invalid asset entry');
    assert.ok(typeof asset.id === 'string' && asset.id.length, 'Asset entry requires an id');
    assert.ok(!assetIds.has(asset.id), `Duplicate asset id: ${asset.id}`);
    assetIds.add(asset.id);
    if (asset.path === undefined || asset.sha256 === undefined) {
      if (asset.path === undefined && asset.sha256 !== undefined) {
        assertHash(asset.sha256, asset.id);
        provenanceOnlyEntries.push(asset.id);
      }
      skippedEntries += 1;
      continue;
    }
    await verifyFile(assetsRoot, asset.path, asset.sha256, asset.id, asset.bytes);
    verifiedAssets += 1;
    if (asset.deployedPath !== undefined) {
      await verifyFile(projectRoot, asset.deployedPath, asset.sha256, `${asset.id} deployed copy`, asset.bytes);
      deployedCopies += 1;
    }
  }

  const terrainPath = await containedFile(assetsRoot, 'maps/terrain/terrain.json', projectRoot, 'terrain metadata');
  const terrainBytes = await readFile(terrainPath);
  const terrainHash = createHash('sha256').update(terrainBytes).digest('hex');
  await verifyFile(projectRoot, 'frontend/public/maps/terrain/terrain.json', terrainHash, 'deployed terrain metadata');
  const terrain = JSON.parse(terrainBytes.toString('utf8'));
  assert.equal(terrain.schemaVersion, 1, 'Unsupported terrain schema');
  assert.equal(terrain.projection, 'equirectangular', 'Unexpected terrain projection');
  assertHash(terrain.sourceSha256, 'terrain source');
  const sourceEntry = manifest.assets.find((asset) => typeof asset.sha256 === 'string'
    && asset.sha256.toLowerCase() === terrain.sourceSha256.toLowerCase());
  assert.ok(sourceEntry, 'Terrain source hash must identify a provenance record in the manifest');
  const sourceUrl = new URL(terrain.sourceUrl);
  assert.equal(sourceUrl.protocol, 'https:', 'Terrain source must identify its HTTPS origin');
  assert.equal(sourceEntry.source, terrain.sourceUrl, 'Terrain source URL must match its manifest entry');
  assert.ok(typeof terrain.sourceVersion === 'string' && terrain.sourceVersion.trim(),
    'Terrain source version must be recorded');
  if (terrain.method?.script !== undefined) {
    assert.equal(terrain.method.script, 'tools/prepare-pixel-terrain.py', 'Unexpected terrain authoring script');
    await verifyFile(projectRoot, terrain.method.script, terrain.method.scriptSha256, 'terrain authoring script');
    const ocean = terrain.method.oceanTexture;
    const oceanEntry = manifest.assets.find((asset) => asset.id === 'atlas-ocean-water');
    assert.ok(ocean && oceanEntry, 'Original ocean artwork must be pinned as a terrain input');
    assert.equal(ocean.path, `assets/${oceanEntry.path}`, 'Ocean input path differs from manifest');
    assert.equal(ocean.sha256, oceanEntry.sha256, 'Ocean input hash differs from manifest');
    await verifyFile(projectRoot, ocean.path, ocean.sha256, 'terrain ocean input');
  }
  assert.ok(terrain.base && terrain.detail, 'Terrain metadata requires base and detail');
  assert.equal(terrain.base.width, 2048, 'Terrain base width must be 2048');
  assert.equal(terrain.base.height, 1024, 'Terrain base height must be 1024');
  assertBounds(terrain.base.bounds, [-180, -90, 180, 90], 'terrain base');
  assert.ok(Number.isFinite(terrain.detail.minZoom) && terrain.detail.minZoom > 0, 'Invalid detail minZoom');
  assert.ok(Array.isArray(terrain.detail.tiles), 'Terrain detail requires a tiles array');
  assert.ok(terrain.detail.tiles.length > 0, 'Terrain requires detail tiles');
  assert.ok(Number.isInteger(terrain.detail.maxResidentTiles) && terrain.detail.maxResidentTiles >= 1
    && terrain.detail.maxResidentTiles <= terrain.detail.tiles.length, 'Invalid resident tile limit');
  const sample = terrain.detail.tiles[0];
  assert.ok(sample && typeof sample === 'object', 'Invalid first terrain tile');
  assertBounds(sample.bounds, undefined, 'first terrain tile');
  const longitudeStep = sample.bounds[2] - sample.bounds[0];
  const latitudeStep = sample.bounds[3] - sample.bounds[1];
  const columns = 360 / longitudeStep;
  const rows = 180 / latitudeStep;
  assert.ok(Number.isInteger(columns) && columns > 0 && Number.isInteger(rows) && rows > 0,
    'Terrain tile bounds must divide the global coverage into a regular grid');
  assert.equal(terrain.detail.tiles.length, rows * columns, 'Terrain requires a complete global tile grid');
  const terrainRoot = await realpath(dirname(terrainPath));
  const publicTerrainRoot = await realpath(resolve(projectRoot, 'frontend/public/maps/terrain'));
  assertContained(projectRoot, publicTerrainRoot, 'deployed terrain');
  const tileIds = new Set();
  const tileFiles = new Set();
  async function verifyTerrainImage(image, label) {
    await verifyFile(terrainRoot, image.file, image.sha256, label);
    await verifyFile(publicTerrainRoot, image.file, image.sha256, `${label} deployed copy`);
  }
  await verifyTerrainImage(terrain.base, 'terrain base');
  for (const tile of terrain.detail.tiles) {
    assert.ok(tile && typeof tile === 'object', 'Invalid terrain tile');
    const match = typeof tile.id === 'string' && /^r(\d+)-c(\d+)$/.exec(tile.id);
    assert.ok(match, 'Terrain tile id must use stable r{row}-c{column} coordinates');
    assert.ok(!tileIds.has(tile.id), `Duplicate terrain tile id: ${tile.id}`);
    assert.ok(!tileFiles.has(tile.file), `Duplicate terrain tile file: ${tile.file}`);
    tileIds.add(tile.id);
    tileFiles.add(tile.file);
    const row = Number(match[1]);
    const column = Number(match[2]);
    assert.ok(row < rows && column < columns && tile.id === `r${row}-c${column}`,
      `${tile.id}: tile id falls outside the derived grid`);
    assert.ok(tile.file === `tiles/${tile.id}.jpg` || tile.file === `tiles/${tile.id}.png`,
      `${tile.id}: unexpected tile filename`);
    const west = -180 + column * longitudeStep;
    const north = 90 - row * latitudeStep;
    assertBounds(tile.bounds, [west, north - latitudeStep, west + longitudeStep, north], tile.id);
    assert.equal(tile.width, 900, `${tile.id}: prepared width must be 900`);
    assert.equal(tile.height, 900, `${tile.id}: prepared height must be 900`);
    await verifyTerrainImage(tile, tile.id);
  }

  const miniatureIndex = manifest.assets.find((asset) => asset.id === 'atlas-miniature-world-index');
  assert.ok(miniatureIndex, 'The miniature atlas metadata must be in the manifest');
  const miniaturePath = await containedFile(assetsRoot, miniatureIndex.path, projectRoot, 'miniature metadata');
  const miniature = JSON.parse(await readFile(miniaturePath, 'utf8'));
  assert.equal(miniature.schemaVersion, 1, 'Unsupported miniature atlas schema');
  assert.equal(miniature.image, 'miniature-world-v2.png', 'Unexpected miniature atlas filename');
  const atlasEntry = manifest.assets.find((asset) => asset.id === 'atlas-miniature-world-image');
  assert.ok(atlasEntry, 'The miniature image must be in the manifest');
  assert.equal(miniature.sha256, atlasEntry.sha256, 'Miniature metadata image hash differs');
  const atlasPath = await containedFile(assetsRoot, atlasEntry.path, projectRoot, 'miniature image');
  const png = await readFile(atlasPath);
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'Miniature art must be PNG');
  assert.equal(png.readUInt32BE(16), miniature.width, 'Miniature PNG width differs');
  assert.equal(png.readUInt32BE(20), miniature.height, 'Miniature PNG height differs');
  assert.equal(png[25], 6, 'Miniature PNG must include RGBA alpha');
  for (const kind of ['tree', 'mountain', 'houses', 'towers', 'industry', 'ship']) {
    const frame = miniature.sprites?.[kind];
    assert.ok(frame && [frame.x, frame.y, frame.width, frame.height].every(Number.isSafeInteger),
      `${kind}: invalid miniature frame coordinates`);
    assert.ok(frame.x >= 0 && frame.y >= 0 && frame.width > 0 && frame.height > 0
      && frame.x + frame.width <= miniature.width && frame.y + frame.height <= miniature.height,
      `${kind}: miniature frame exceeds the PNG`);
  }
  const cloudEntry = manifest.assets.find((asset) => asset.id === 'atlas-pixel-cloud');
  assert.ok(cloudEntry, 'Cloud artwork must be in the manifest');
  const cloudPath = await containedFile(assetsRoot, cloudEntry.path, projectRoot, 'cloud art');
  const cloud = await readFile(cloudPath);
  assert.equal(cloud.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'Cloud art must be PNG');
  assert.equal(cloud[25], 6, 'Cloud PNG must include RGBA alpha');
  const cloudStyles = await readCloudStyleSources(projectRoot);
  await verifyFile(assetsRoot, cloudStyleSourceIndex, cloudStyleIndexSha256, 'cloud styles index');
  await verifyFile(projectRoot, `${cloudStyleDeployedDirectory}/cloud-styles-v1.json`,
    cloudStyleIndexSha256, 'cloud styles deployed index');
  for (const { style } of cloudStyles.sources) {
    await verifyFile(assetsRoot, `art/cloud-studies/${style.image}`, style.sha256, style.id, style.bytes);
    await verifyFile(projectRoot, `${cloudStyleDeployedDirectory}/${style.image}`, style.sha256,
      `${style.id} deployed copy`, style.bytes);
  }
  verifiedAssets += cloudStyles.sources.length + 1;
  deployedCopies += cloudStyles.sources.length + 1;
  return { verifiedAssets, deployedCopies, skippedEntries, provenanceOnlyEntries, verifiedFiles: fileHashes.size,
    miniatureAtlas: { dimensions: [miniature.width, miniature.height], frames: 6, format: 'RGBA PNG' },
    cloudSprite: { dimensions: [cloud.readUInt32BE(16), cloud.readUInt32BE(20)], format: 'RGBA PNG' },
    cloudStyles: { variants: cloudStyles.sources.length, sourceIndex: cloudStyleSourceIndex,
      indexSha256: cloudStyleIndexSha256, deployedDirectory: cloudStyleDeployedDirectory,
      files: cloudStyles.sources.map(({ style }) => ({ id: style.id, image: style.image,
        dimensions: [style.width, style.height], format: 'RGBA PNG' })) },
    terrain: { base: [terrain.base.width, terrain.base.height], tiles: tileIds.size,
      grid: [rows, columns], bounds: [-180, -90, 180, 90], sourceAsset: sourceEntry.id,
      sourceVerification: sourceEntry.path ? 'Local source SHA-256 verified'
        : 'Provenance record only; authoring archive is not part of the distributed assets',
      validation: 'SHA-256 and dimensions/bounds metadata; image headers are not decoded' } };
}

if (process.argv[1] && resolve(process.argv[1]) === scriptPath) {
  try {
    console.log(JSON.stringify(await verifyAssets(), null, 2));
  } catch (error) {
    console.error(`Asset verification failed: ${error.message}`);
    process.exitCode = 1;
  }
}
