import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';

it('packages the official instrumental unchanged with its source and CC BY attribution', async () => {
  const roots = [new URL('../../public/audio/music/', import.meta.url), new URL('../../../assets/audio/music/', import.meta.url)];
  const hash = '4fbdcb27a1412782f6422d1bf6f3544cf88d751c35387daf4b44dff50856cae4';
  for (const root of roots) {
    const bytes = await readFile(new URL('elementary-scott-buckley.mp3', root));
    expect(bytes.length).toBe(5_472_312);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(hash);
    const provenance = JSON.parse(await readFile(new URL('provenance.json', root), 'utf8'));
    expect(provenance.assets[0]).toMatchObject({ sha256: hash, artist: 'Scott Buckley', year: 2017,
      license: 'CC-BY-4.0', sourcePage: 'https://www.scottbuckley.com.au/library/elementary/',
      encodedDurationSeconds: 136.777143 });
    const credits = await readFile(new URL('credits.txt', root), 'utf8');
    expect(credits).toContain("'Elementary' by Scott Buckley");
    expect(credits).toContain('https://creativecommons.org/licenses/by/4.0/');
  }
});
