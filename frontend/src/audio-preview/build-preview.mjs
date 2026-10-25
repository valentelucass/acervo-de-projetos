import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { rolldown } from 'rolldown';

const directory = path.dirname(fileURLToPath(import.meta.url));
const frontend = path.resolve(directory, '../..');
const output = process.argv[2];
if (!output || !path.isAbsolute(output)) throw new Error('Pass an absolute output HTML filename.');
const bundle = await rolldown({ input: path.join(directory, 'index.ts') });
const result = await bundle.generate({ format: 'iife', name: 'AtlasAudioPreview', minify: true });
await bundle.close();
const recordings = { gulls: [], birds: [] };
const provenance = JSON.parse(await readFile(path.join(frontend, 'public/audio/provenance.json'), 'utf8'));
for (const [group, file] of [
  ['gulls', 'gull-harbour-henner1964.mp3'], ['gulls', 'gull-overhead-alienxxx.mp3'],
  ['birds', 'forest-magnesus.mp3'], ['birds', 'forest-shelbyshark.mp3'],
]) {
  const bytes = await readFile(path.join(frontend, 'public/audio', file));
  const source = provenance.assets.find((entry) => entry.file === file);
  if (!source || bytes.length !== source.bytes || createHash('sha256').update(bytes).digest('hex') !== source.sha256) {
    throw new Error(`Audio provenance mismatch: ${file}`);
  }
  recordings[group].push(bytes.toString('base64'));
}
let html = await readFile(path.join(directory, 'template.html'), 'utf8');
html = html.replace('__RECORDINGS__', JSON.stringify(recordings))
  .replace('/*__SCRIPT__*/', result.output[0].code.replaceAll('</script', '<\\/script'));
await mkdir(path.dirname(output), { recursive: true });
await writeFile(output, html);
console.log(JSON.stringify({ output, bytes: Buffer.byteLength(html), embeddedRecordings: 4, externalRuntimeRequests: 0 }));
