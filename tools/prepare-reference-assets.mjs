import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, realpath, lstat, writeFile } from 'node:fs/promises';
import { dirname, relative, resolve, sep, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = await realpath(resolve(dirname(fileURLToPath(import.meta.url)), '..'));
const definitions = [
  ['leadership-reference-2026-10-22', 'data/leadership-reference.json', 'frontend/public/data/leadership-reference.json'],
  ['atlas-leadership-credits', 'art/leaders/credits-2026-10-22.txt', 'frontend/public/art/leaders/credits-2026-10-22.txt'],
  ['atlas-music-elementary-scott-buckley', 'audio/music/elementary-scott-buckley.mp3', 'frontend/public/audio/music/elementary-scott-buckley.mp3'],
  ['atlas-music-provenance-json', 'audio/music/provenance.json', 'frontend/public/audio/music/provenance.json'],
  ['atlas-music-credits-txt', 'audio/music/credits.txt', 'frontend/public/audio/music/credits.txt'],
  ['atlas-minister-portraits-image', 'art/ministers/minister-portraits-v1.png', 'frontend/public/art/ministers/minister-portraits-v1.png'],
  ['atlas-minister-portraits-index', 'art/ministers/minister-portraits-v1.json', 'frontend/public/art/ministers/minister-portraits-v1.json'],
  ['atlas-country-reference', 'data/country-reference.json', 'frontend/public/data/country-reference.json'],
  ['atlas-brazil-household-income-2025', 'data/brazil-household-income-2025.json', 'frontend/public/data/brazil-household-income-2025.json'],
  ['atlas-black-marble-2016-grid', 'maps/night-lights/black-marble-2016-grid.json', 'frontend/public/maps/night-lights/black-marble-2016-grid.json'],
];
const manifest = JSON.parse(await readFile(resolve(root, 'assets/manifest.json'), 'utf8'));
for (const entry of manifest.assets.filter(({ id }) => typeof id === 'string' && id.startsWith('leader-photo-'))) {
  assert.ok(/^art\/leaders\/[a-z0-9-]+\.(jpg|png|webp)$/.test(entry.path), 'Invalid leadership image path');
  assert.equal(entry.deployedPath, `frontend/public/${entry.path}`, 'Invalid leadership image destination');
  definitions.push([entry.id, entry.path, entry.deployedPath]);
}
const verifyOnly = process.argv.includes('--verify');
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
function contained(path) {
  const part = relative(root, path);
  assert.ok(part && part !== '..' && !part.startsWith(`..${sep}`) && !isAbsolute(part), 'Reference path escapes project');
}

// Offline only. Updating a source requires an explicit review of the manifest pin.
const prepared = [];
for (const [id, source, deployedPath] of definitions) {
  const entry = manifest.assets.find((asset) => asset.id === id);
  assert.ok(entry && entry.path === source && entry.deployedPath === deployedPath, `${id}: missing or inconsistent manifest entry`);
  const sourceFile = await realpath(resolve(root, 'assets', source));
  contained(sourceFile);
  const bytes = await readFile(sourceFile);
  assert.equal(bytes.length, entry.bytes, `${id}: source size differs`);
  assert.equal(digest(bytes), entry.sha256, `${id}: source hash differs`);
  if (source.endsWith('.json')) JSON.parse(bytes.toString('utf8'));
  prepared.push({ id, bytes, target: resolve(root, deployedPath) });
}
for (const { id, bytes, target } of prepared) {
  contained(target);
  if (!verifyOnly) await mkdir(dirname(target), { recursive: true });
  contained(await realpath(dirname(target)));
  try { const metadata = await lstat(target); assert.ok(metadata.isFile() && !metadata.isSymbolicLink(), `${id}: unsafe destination`); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (verifyOnly) assert.ok((await readFile(target)).equals(bytes), `${id}: deployed copy differs`);
  else await writeFile(target, bytes);
}
console.log(JSON.stringify({ mode: verifyOnly ? 'verified-offline' : 'prepared-offline', references: prepared.length,
  bytes: prepared.reduce((total, entry) => total + entry.bytes.length, 0) }));
