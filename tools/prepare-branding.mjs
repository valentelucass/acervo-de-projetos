import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lstat, mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptPath = fileURLToPath(import.meta.url);
const defaultRoot = resolve(dirname(scriptPath), '..');
const indexName = 'branding-v1.json';
const nativeIconName = 'atlas-icon-v1.ico';
const requiredRuntimeFiles = ['atlas-mark-v1.png', 'atlas-logo-v1.png', 'favicon-v1.png', nativeIconName];
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');

function contained(base, candidate, label) {
  const remainder = relative(base, candidate);
  assert.ok(remainder && remainder !== '..' && !remainder.startsWith(`..${sep}`)
    && !isAbsolute(remainder), `${label}: caminho fora do diretório permitido`);
}

async function directory(path, root, label, create) {
  if (create) {
    // Check the existing parent before creating anything through a junction/link.
    contained(root, await realpath(dirname(path)), label);
    await mkdir(path, { recursive: true });
  }
  const actual = await realpath(path);
  contained(root, actual, label);
  assert.ok((await lstat(actual)).isDirectory(), `${label}: diretório esperado`);
  return actual;
}

async function existingFile(directoryPath, file, label) {
  const candidate = resolve(directoryPath, file);
  contained(directoryPath, candidate, label);
  const details = await lstat(candidate);
  assert.ok(details.isFile() && !details.isSymbolicLink(), `${label}: arquivo regular sem link esperado`);
  const actual = await realpath(candidate);
  contained(directoryPath, actual, label);
  return actual;
}

async function publicationPath(directoryPath, file) {
  const destination = resolve(directoryPath, file);
  contained(directoryPath, destination, file);
  try {
    const details = await lstat(destination);
    assert.ok(details.isFile() && !details.isSymbolicLink(), `${file}: destino não é arquivo regular seguro`);
    contained(directoryPath, await realpath(destination), file);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  return destination;
}

function pngDimensions(bytes, label) {
  assert.ok(bytes.length >= 33 && bytes.subarray(0, 8).equals(pngSignature), `${label}: assinatura PNG inválida`);
  assert.equal(bytes.readUInt32BE(8), 13, `${label}: tamanho de IHDR inválido`);
  assert.equal(bytes.toString('ascii', 12, 16), 'IHDR', `${label}: IHDR ausente`);
  const width = bytes.readUInt32BE(16); const height = bytes.readUInt32BE(20);
  assert.ok(width > 0 && height > 0, `${label}: dimensões PNG inválidas`);
  assert.equal(bytes[24], 8, `${label}: PNG deve ter oito bits por canal`);
  assert.equal(bytes[25], 6, `${label}: PNG deve ter canais RGBA`);
  assert.equal(bytes[26], 0, `${label}: compressão PNG inválida`);
  assert.equal(bytes[27], 0, `${label}: filtro PNG inválido`);
  assert.ok(bytes[28] === 0 || bytes[28] === 1, `${label}: entrelaçamento PNG inválido`);
  return { width, height };
}

function verifyIco(bytes, entry) {
  assert.ok(Array.isArray(entry.sizes) && entry.sizes.length > 0
    && entry.sizes.every((size) => Number.isSafeInteger(size) && size >= 1 && size <= 256)
    && new Set(entry.sizes).size === entry.sizes.length, `${entry.file}: resoluções ICO inválidas`);
  assert.ok(bytes.length >= 6, `${entry.file}: cabeçalho ICO incompleto`);
  assert.equal(bytes.readUInt16LE(0), 0, `${entry.file}: campo reservado ICO inválido`);
  assert.equal(bytes.readUInt16LE(2), 1, `${entry.file}: tipo ICO inválido`);
  const count = bytes.readUInt16LE(4);
  assert.equal(count, entry.sizes.length, `${entry.file}: quantidade de imagens ICO divergente`);
  const directoryEnd = 6 + count * 16;
  assert.ok(bytes.length >= directoryEnd, `${entry.file}: diretório ICO incompleto`);
  const sizes = []; const payloads = [];
  for (let image = 0; image < count; image++) {
    const offset = 6 + image * 16;
    const width = bytes[offset] || 256; const height = bytes[offset + 1] || 256;
    assert.equal(width, height, `${entry.file}: imagem ICO deve ser quadrada`);
    assert.equal(bytes[offset + 3], 0, `${entry.file}: entrada ICO inválida`);
    const length = bytes.readUInt32LE(offset + 8); const start = bytes.readUInt32LE(offset + 12);
    assert.ok(length > 0 && start >= directoryEnd && start + length <= bytes.length,
      `${entry.file}: payload ICO fora do arquivo`);
    assert.ok(!payloads.some((payload) => start < payload.end && start + length > payload.start),
      `${entry.file}: payloads ICO sobrepostos`);
    const payload = bytes.subarray(start, start + length);
    if (payload.subarray(0, 8).equals(pngSignature)) {
      const dimensions = pngDimensions(payload, `${entry.file}/${width}`);
      assert.equal(dimensions.width, width, `${entry.file}: largura PNG interna divergente`);
      assert.equal(dimensions.height, height, `${entry.file}: altura PNG interna divergente`);
    } else {
      assert.ok(payload.length >= 40 && payload.readUInt32LE(0) >= 40,
        `${entry.file}: payload deve ser PNG ou bitmap DIB`);
      assert.equal(payload.readInt32LE(4), width, `${entry.file}: largura DIB divergente`);
      assert.equal(Math.abs(payload.readInt32LE(8)), height * 2, `${entry.file}: altura DIB divergente`);
    }
    sizes.push(width); payloads.push({ start, end: start + length });
  }
  assert.deepEqual(sizes.toSorted((a, b) => a - b), entry.sizes.toSorted((a, b) => a - b),
    `${entry.file}: resoluções ICO divergentes do índice`);
}

function validateEntry(entry, ids, names) {
  assert.ok(record(entry) && typeof entry.id === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.id)
    && !ids.has(entry.id), 'Marca: id ausente, inválido ou duplicado');
  assert.ok(typeof entry.file === 'string' && /^[a-z0-9]+(?:[a-z0-9-]*[a-z0-9])?\.(png|ico)$/.test(entry.file)
    && !names.has(entry.file), `${entry.id}: nome de arquivo inseguro ou duplicado`);
  assert.ok(entry.format === 'png' || entry.format === 'ico', `${entry.file}: formato não suportado`);
  assert.ok(entry.file.endsWith(`.${entry.format}`), `${entry.file}: extensão e formato divergentes`);
  assert.ok(Number.isSafeInteger(entry.bytes) && entry.bytes > 0, `${entry.file}: quantidade de bytes inválida`);
  assert.ok(typeof entry.sha256 === 'string' && /^[a-f\d]{64}$/.test(entry.sha256), `${entry.file}: SHA-256 inválido`);
  if (entry.format === 'png') assert.ok(Number.isSafeInteger(entry.width) && entry.width > 0
    && Number.isSafeInteger(entry.height) && entry.height > 0, `${entry.file}: dimensões ausentes ou inválidas`);
  ids.add(entry.id); names.add(entry.file);
}

/** Validate sources first; publish only the runtime assets and preserve authoring originals. */
export async function prepareBranding({ verifyOnly = false, projectDirectory = defaultRoot } = {}) {
  const root = await realpath(projectDirectory);
  const sourceDirectory = await directory(resolve(root, 'assets/art/branding'), root, 'fontes de marca', false);
  const metadataPath = await existingFile(sourceDirectory, indexName, 'índice de marca');
  const metadataBytes = await readFile(metadataPath);
  const metadata = JSON.parse(metadataBytes.toString('utf8'));
  assert.ok(record(metadata) && metadata.schemaVersion === 1, 'Marca: versão do índice inválida');
  assert.ok(Array.isArray(metadata.assets) && metadata.assets.length > 0
    && Array.isArray(metadata.originals), 'Marca: listas de assets/originais inválidas');
  const ids = new Set(); const names = new Set(); const sources = new Map();
  for (const entry of [...metadata.assets, ...metadata.originals]) {
    validateEntry(entry, ids, names);
    const path = await existingFile(sourceDirectory, entry.file, entry.file);
    const bytes = await readFile(path);
    assert.equal(bytes.length, entry.bytes, `${entry.file}: tamanho divergente do índice`);
    assert.equal(digest(bytes), entry.sha256, `${entry.file}: hash divergente do índice`);
    if (entry.format === 'png') {
      const dimensions = pngDimensions(bytes, entry.file);
      assert.equal(dimensions.width, entry.width, `${entry.file}: largura divergente do índice`);
      assert.equal(dimensions.height, entry.height, `${entry.file}: altura divergente do índice`);
    } else verifyIco(bytes, entry);
    sources.set(entry.file, bytes);
  }
  for (const file of requiredRuntimeFiles) assert.ok(metadata.assets.some((entry) => entry.file === file),
    `${file}: asset obrigatório ausente do índice de runtime`);

  const publicDirectory = await directory(resolve(root, 'frontend/public/branding'), root, 'publicação web', !verifyOnly);
  const nativeDirectory = await directory(resolve(root, 'frontend/native/resources'), root, 'recurso nativo', !verifyOnly);
  const publications = await Promise.all(metadata.assets.map(async (entry) => ({ file: entry.file,
    path: await publicationPath(publicDirectory, entry.file), bytes: sources.get(entry.file) })));
  const publicIndex = await publicationPath(publicDirectory, indexName);
  const nativeIcon = await publicationPath(nativeDirectory, nativeIconName);
  if (!verifyOnly) {
    for (const item of publications) await writeFile(item.path, item.bytes);
    await writeFile(nativeIcon, sources.get(nativeIconName));
    // Readers never see an index referring to assets that have not been copied.
    await writeFile(publicIndex, metadataBytes);
  }
  for (const item of publications) assert.ok((await readFile(item.path)).equals(item.bytes),
    `${item.file}: cópia web divergente`);
  assert.ok((await readFile(nativeIcon)).equals(sources.get(nativeIconName)), 'Marca: cópia ICO nativa divergente');
  assert.ok((await readFile(publicIndex)).equals(metadataBytes), 'Marca: índice publicado divergente');
  return { assets: metadata.assets.length, originals: metadata.originals.length,
    copies: publications.length + 2, indexSha256: digest(metadataBytes) };
}

if (process.argv[1] && resolve(process.argv[1]) === scriptPath) {
  try {
    const arguments_ = process.argv.slice(2);
    assert.ok(arguments_.length === 0 || (arguments_.length === 1 && arguments_[0] === '--verify'),
      'Uso: node tools/prepare-branding.mjs [--verify]');
    const result = await prepareBranding({ verifyOnly: arguments_[0] === '--verify' });
    console.log(`Marca ${arguments_[0] === '--verify' ? 'verificada' : 'preparada'}: ${result.assets} assets, `
      + `${result.originals} originais e ${result.copies} cópias; índice ${result.indexSha256}.`);
  } catch (error) {
    console.error(`Marca: ${error.message}`);
    process.exitCode = 1;
  }
}
