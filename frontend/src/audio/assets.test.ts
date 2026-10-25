import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';

interface ProvenanceEntry { file: string; bytes: number; sha256: string; sourcePage: string; license: string }
const root = new URL('../../public/audio/', import.meta.url);
const authoring = new URL('../../../assets/audio/', import.meta.url);
describe('packaged natural audio provenance', () => {
  it('ships exactly four compact recordings matching their source hashes and license records', async () => {
    const manifest = JSON.parse(await readFile(new URL('provenance.json', root), 'utf8')) as { assets: ProvenanceEntry[] };
    expect(manifest.assets).toHaveLength(4);
    let total = 0;
    for (const asset of manifest.assets) {
      expect(asset.file).toMatch(/^[a-z0-9-]+\.mp3$/);
      const bytes = await readFile(new URL(asset.file, root));
      expect(bytes.length).toBe(asset.bytes);
      expect(bytes.length).toBeLessThan(1_000_000);
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(asset.sha256);
      expect(createHash('sha256').update(await readFile(new URL(asset.file, authoring))).digest('hex')).toBe(asset.sha256);
      expect(asset.license).toBe('CC0-1.0');
      expect(asset.sourcePage).toMatch(/^https:\/\/freesound.org\/people\/.+\/sounds\/\d+\/$/);
      total += bytes.length;
    }
    expect(total).toBe(1_760_329);
    expect(await readFile(new URL('provenance.json', authoring), 'utf8'))
      .toBe(await readFile(new URL('provenance.json', root), 'utf8'));
  });
});
