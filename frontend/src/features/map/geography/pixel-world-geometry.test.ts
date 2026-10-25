import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readPlaces, project } from './map-geometry';
import { cityPlacements, miniatureKinds, readMiniatureAtlas, readWorldFocus, visualDelta } from './pixel-world-geometry';

function atlasFixture() {
  return { schemaVersion: 1, image: 'miniature-world-v1.png', width: 1536, height: 1024,
    sprites: Object.fromEntries(miniatureKinds.map((kind, index) => [kind,
      { x: (index % 3) * 512, y: Math.floor(index / 3) * 512, width: 512, height: 512, anchor: [.5, 1] }])) };
}

describe('pixel miniature asset and camera contracts', () => {
  it('accepts transparent atlas crops and rejects frames or paths outside the asset', () => {
    expect(readMiniatureAtlas(atlasFixture()).sprites.houses.anchor).toEqual([.5, 1]);
    const invalid = atlasFixture();
    invalid.sprites.ship.x = 1500;
    expect(() => readMiniatureAtlas(invalid)).toThrow(/limites/);
    const path = atlasFixture(); path.image = '../other.png';
    expect(() => readMiniatureAtlas(path)).toThrow();
  });

  it('limits camera requests and rejects invalid geographic coordinates', () => {
    expect(readWorldFocus({ countryCode: 'BRA', longitude: -46.328496, latitude: -23.961836, zoom: 1000 })?.zoom).toBe(256);
    expect(readWorldFocus({ countryCode: 'BRA', longitude: NaN, latitude: 0 })).toBeUndefined();
    expect(readWorldFocus({ countryCode: 'BRA', longitude: 200, latitude: 0 })).toBeUndefined();
    expect(visualDelta(60_000, 1000)).toBe(.05);
    expect(visualDelta(1000, 2000)).toBe(0);
    expect(visualDelta(1000, 0)).toBe(0);
  });
});

describe('real locality miniature placement', () => {
  const places = readPlaces(JSON.parse(readFileSync(new URL('../../../../public/maps/world-places.json', import.meta.url), 'utf8')));
  const center = project([-46.328496, -23.961836]);
  const bounds = { minX: center[0] - 8, maxX: center[0] + 8, minY: center[1] - 5, maxY: center[1] + 5 };

  it('prioritizes the focused Santos locality, culls other countries and limits visible objects', () => {
    const cities = cityPlacements(places, 'BRA', bounds, 60, 20);
    expect(cities[0].name).toBe('Santos');
    expect(cities.every((city) => city.code === 'BRA')).toBe(true);
    expect(cities.length).toBeLessThanOrEqual(18);
    for (const city of cities) for (const other of cities) {
      if (city !== other) expect(Math.hypot(city.point[0] - other.point[0], city.point[1] - other.point[1]) * 60).toBeGreaterThanOrEqual(46);
    }
    expect(cityPlacements(places, 'BRA', bounds, 60, 20)).toEqual(cities);
  });

  it('does not invent towns before detail zoom or outside the selected region', () => {
    expect(cityPlacements(places, 'BRA', bounds, 60, 4)).toEqual([]);
    expect(cityPlacements(places, '', bounds, 60, 20)).toEqual([]);
    expect(cityPlacements(places, 'JPN', bounds, 60, 20)).toEqual([]);
  });

  it('keeps neighboring real cities present when zoom crosses the local-ground threshold', () => {
    const denverArea = { minX: 72.691503, maxX: 77.691503, minY: 43.897893, maxY: 46.710393 };
    const before = cityPlacements(places, 'USA', denverArea, 4 * 63.999, 63.999);
    expect(before.some((city) => city.name === 'Denver')).toBe(true);
    const after = cityPlacements(places, 'USA', denverArea, 4 * 64, 64);
    for (const city of before) expect(after.some((other) => other.id === city.id)).toBe(true);
    expect(after.length).toBeLessThanOrEqual(18);
  });
});
