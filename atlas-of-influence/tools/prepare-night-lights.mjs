// Offline authoring helper for one pinned NASA grayscale GeoTIFF.
// Usage: node tools/prepare-night-lights.mjs --source <downloaded.tif> [--output <directory>]
// Decodes numerical source samples; produces no edited bitmap or terrain texture.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SOURCE_URL = 'https://assets.science.nasa.gov/content/dam/science/esd/eo/images/imagerecords/144000/144897/BlackMarble_2016_01deg_gray_geo.tif';
const SOURCE_SHA256 = '35fd04c07eb69605e037ecca8f7ce43442a4a109bcac3a84df713661455c1ec8';
const sourcePage = 'https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/';
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const args = process.argv.slice(2);
const arg = (name) => args.includes(name) ? args[args.indexOf(name) + 1] : undefined;
const source = arg('--source');
if (!source) throw new Error('Provide --source pointing to the downloaded, pinned NASA GeoTIFF. No network is used by this helper.');
const out = resolve(arg('--output') ?? resolve(dirname(fileURLToPath(import.meta.url)), '../assets/maps/night-lights'));
const tiff = await readFile(source);
if (hash(tiff) !== SOURCE_SHA256) throw new Error('NASA source SHA-256 differs from the pinned file.');
const little = tiff.toString('ascii', 0, 2) === 'II';
const u16 = (offset) => little ? tiff.readUInt16LE(offset) : tiff.readUInt16BE(offset);
const u32 = (offset) => little ? tiff.readUInt32LE(offset) : tiff.readUInt32BE(offset);
const f64 = (offset) => little ? tiff.readDoubleLE(offset) : tiff.readDoubleBE(offset);
if (u16(2) !== 42) throw new Error('Unsupported TIFF header.');
const ifd = u32(4);
const tags = new Map();
for (let i = 0; i < u16(ifd); i += 1) {
  const at = ifd + 2 + i * 12;
  const tag = u16(at), type = u16(at + 2), count = u32(at + 4);
  const sizes = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 12: 8 };
  if (!sizes[type]) continue;
  const offset = sizes[type] * count <= 4 ? at + 8 : u32(at + 8);
  if (type === 2) tags.set(tag, tiff.toString('ascii', offset, offset + count).replace(/\0+$/, ''));
  else tags.set(tag, Array.from({ length: count }, (_, k) => {
    const p = offset + k * sizes[type];
    return type === 1 ? tiff[p] : type === 3 ? u16(p) : type === 4 ? u32(p) : type === 12 ? f64(p) : u32(p) / u32(p + 4);
  }));
}
const first = (tag) => tags.get(tag)?.[0];
if (first(256) !== 3600 || first(257) !== 1800 || first(259) !== 5 || first(277) !== 3 || first(278) !== 1 || first(317) !== 1 || first(284) !== 1 || tags.get(258)?.join(',') !== '8,8,8') throw new Error('Unexpected pinned TIFF structure.');
if (tags.get(33550)?.join(',') !== '0.1,0.1,0' || tags.get(33922)?.join(',') !== '0,0,0,-180,90,0' || !tags.get(34735)?.includes(4326)) throw new Error('Unexpected source georeferencing.');

function decodeLzw(bytes, expected) {
  let bit = 0, width = 9, next = 258, previous;
  let dictionary = Array.from({ length: 4096 }, (_, i) => i < 256 ? Uint8Array.of(i) : undefined);
  const result = new Uint8Array(expected);
  let used = 0;
  const code = () => {
    if (bit + width > bytes.length * 8) throw new Error('Truncated TIFF LZW stream.');
    let value = 0;
    for (let k = 0; k < width; k += 1, bit += 1) value = (value << 1) | ((bytes[bit >> 3] >> (7 - (bit & 7))) & 1);
    return value;
  };
  while (bit + width <= bytes.length * 8) {
    const value = code();
    if (value === 256) { width = 9; next = 258; previous = undefined; dictionary.fill(undefined, 258); continue; }
    if (value === 257) break;
    let entry = dictionary[value];
    if (!entry && value === next && previous) {
      entry = new Uint8Array(previous.length + 1); entry.set(previous); entry[previous.length] = previous[0];
    }
    if (!entry || used + entry.length > expected) throw new Error('Invalid TIFF LZW entry.');
    result.set(entry, used); used += entry.length;
    if (previous && next < 4096) {
      const added = new Uint8Array(previous.length + 1); added.set(previous); added[previous.length] = entry[0];
      dictionary[next++] = added;
      if (next === (1 << width) - 1 && width < 12) width += 1;
    }
    previous = entry;
  }
  if (used !== expected) throw new Error(`TIFF LZW length ${used}, expected ${expected}.`);
  return result;
}

const sums = new Uint32Array(360 * 180);
let sourceNonzero = 0;
for (let y = 0; y < 1800; y += 1) {
  const start = tags.get(273)[y], length = tags.get(279)[y];
  const row = decodeLzw(tiff.subarray(start, start + length), 3600 * 3);
  for (let x = 0; x < 3600; x += 1) {
    const v = row[x * 3];
    if (v !== row[x * 3 + 1] || v !== row[x * 3 + 2]) throw new Error('Source is no longer grayscale.');
    sourceNonzero += v > 0 ? 1 : 0;
    sums[Math.floor(y / 10) * 360 + Math.floor(x / 10)] += v;
  }
}
const values = Array.from(sums, (sum) => Math.floor(sum / 100 + 0.5));
const grid = { version: 1, id: 'black-marble-2016-grid', year: 2016, width: 360, height: 180, bounds: [-180, -90, 180, 90], rowOrder: 'north-to-south', columnOrder: 'west-to-east', encoding: 'uint8', values };
const json = `${JSON.stringify(grid)}\n`;
const binary = Buffer.from(values);
const sample = (name, lon, lat) => ({ name, lon, lat, x: Math.min(359, Math.max(0, Math.floor(lon + 180))), y: Math.min(179, Math.max(0, Math.floor(90 - lat))), value: values[Math.min(179, Math.max(0, Math.floor(90 - lat))) * 360 + Math.min(359, Math.max(0, Math.floor(lon + 180)))] });
const metadata = {
  version: 1, id: grid.id, sourceYear: 2016, sourceRecordedDate: '2026-10-22',
  source: { title: 'NASA Earth at Night / Black Marble 2016 Grayscale', page: sourcePage, url: SOURCE_URL, sha256: SOURCE_SHA256, bytes: tiff.length, width: 3600, height: 1800, rgbChannelsEqual: true, sampleType: 'uint8 display intensity, not calibrated radiance', crs: 'EPSG:4326', rasterType: 'PixelIsArea', bounds: grid.bounds, pixelScaleDegrees: [0.1, 0.1], pixelTiepoint: [-180, 90], nonzeroPixels: sourceNonzero },
  attribution: 'Source material: NASA Earth Observatory, Black Marble 2016; imagery by Joshua Stevens, using Suomi NPP VIIRS data from Miguel Roman, NASA GSFC. Atlas of Influence derived grid and presentation; no NASA endorsement.',
  rights: { label: 'NASA media usage guidelines', url: 'https://www.nasa.gov/nasa-brand-center/images-and-media/', reviewedDate: '2026-10-22', summary: 'NASA permits factual educational/informational use subject to its media guidelines and credit. Preserve third-party notices when present. No NASA insignia, logo, endorsement or claim of approval. No separate third-party copyright notice was found for this source.' },
  derivation: { method: 'Use R after verifying R=G=B; arithmetic mean of non-overlapping 10x10 source pixels; round half up to uint8.', sourceToGridFactor: [10, 10], transform: 'No gamma, contrast stretch, gain, smoothing, source-value threshold, synthetic city weighting or terrain composite.', zeroPolicy: 'An all-zero source block remains exactly zero. Values below 0.5 round to zero. A zero sample is absence of displayed source intensity, not a missing-observation classification.' },
  grid: { width: grid.width, height: grid.height, bounds: grid.bounds, crs: 'EPSG:4326', rowOrder: grid.rowOrder, columnOrder: grid.columnOrder, cellSizeDegrees: [1, 1], firstCellCenter: [-179.5, 89.5], lastCellCenter: [179.5, -89.5], index: 'y * 360 + x', uv: 'u=(longitude+180)/360; v=(90-latitude)/180; values[y*360+x] is centered at ((x+0.5)/360,(y+0.5)/180).', encoding: 'one unsigned byte per cell, row-major, no header; JSON values match .bin exactly', min: Math.min(...values), max: Math.max(...values), nonzeroCells: values.filter((v) => v > 0).length, cellCount: values.length },
  files: { json: { path: 'black-marble-2016-grid.json', bytes: Buffer.byteLength(json), sha256: hash(json) }, binary: { path: 'black-marble-2016-grid.bin', bytes: binary.length, sha256: hash(binary) } },
  probes: [sample('New York', -74.006, 40.7128), sample('Netherlands', 5.29, 52.13), sample('Sao Paulo', -46.6333, -23.5505), sample('Tokyo', 139.6917, 35.6895), sample('Shanghai', 121.4737, 31.2304), sample('Sahara interior', 15, 24), sample('Amazon interior', -65, -5), sample('North Pacific', -150, 20), sample('South Atlantic', -20, -30)],
  runtimeGuidance: [
    'Use only as historical visual night-light support, never as current wealth, development, population or a game-state metric.',
    'Apply the existing vector land/water authority after sampling. A coarse coastal cell can contain both land and ocean, and bilinear interpolation can spread light into nearby water.',
    'Do not add a global brightness floor. Preserve zero support, clamp latitude and wrap longitude at the antimeridian.',
    'Regional rendering must fade from zoom 16 to exactly zero at zoom 48; local light remains attached to rendered facades/ports.',
    'Decode/upload once and reuse; no runtime remote network. The original TIFF is authoring provenance only, not a shipped runtime asset.'
  ]
};
await mkdir(out, { recursive: true });
await writeFile(resolve(out, 'black-marble-2016-grid.json'), json);
await writeFile(resolve(out, 'black-marble-2016-grid.bin'), binary);
await writeFile(resolve(out, 'metadata.json'), `${JSON.stringify(metadata, null, 2)}\n`);
console.log(JSON.stringify({ output: out, ...metadata.grid, files: metadata.files, probes: metadata.probes }, null, 2));
