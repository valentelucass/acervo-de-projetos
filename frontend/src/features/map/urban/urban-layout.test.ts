import { describe, expect, it } from 'vitest';
import { buildUrbanLayout } from './urban-layout';
import type { UrbanLayout, UrbanLayoutInput } from './urban-layout';
import type { Coordinate } from '../geography/map-geometry';

const base: UrbanLayoutInput = { id: 'city-reference', name: 'Reference', code: 'BRA',
  point: [133.373034, 108.556734], capital: false, rank: 4 };
const cases: UrbanLayoutInput[] = [
  base,
  { ...base, id: 'regional-reference', rank: 2 },
  { ...base, id: 'capital-reference', capital: true, rank: 1.8 },
  { ...base, id: 'metropolis-reference', rank: 1.2 },
  { ...base, id: 'NE-1159151621', name: 'São Paulo', rank: 1.3 },
  { ...base, id: 'NE-1159151443', name: 'Brasília', capital: true, rank: 1.37 },
];

function residential(layout: UrbanLayout) {
  return layout.buildings.filter((building) => building.kind === 'houses' || building.kind === 'towers');
}

function distanceToStreets(position: Coordinate, layout: UrbanLayout, priority = 3): number {
  return Math.min(...layout.roads.filter((road) => road.priority <= priority).flatMap((road) =>
    road.points.slice(1).map((b, index) => {
      const a = road.points[index]; const dx = b[0] - a[0]; const dy = b[1] - a[1];
      const t = Math.max(0, Math.min(1, ((position[0] - a[0]) * dx + (position[1] - a[1]) * dy) / (dx * dx + dy * dy)));
      return Math.hypot(position[0] - a[0] - t * dx, position[1] - a[1] - t * dy);
    })));
}

function connectedJunctions(layout: UrbanLayout, priority: number): Set<string> {
  const key = (point: Coordinate) => point.join(',');
  const adjacent = new Map<string, Set<string>>();
  for (const road of layout.roads.filter((road) => road.priority <= priority)) {
    for (let index = 1; index < road.points.length; index++) {
      const a = key(road.points[index - 1]); const b = key(road.points[index]);
      if (!adjacent.has(a)) adjacent.set(a, new Set());
      if (!adjacent.has(b)) adjacent.set(b, new Set());
      adjacent.get(a)!.add(b); adjacent.get(b)!.add(a);
    }
  }
  const reached = new Set(['0,0']); const pending = ['0,0'];
  while (pending.length) for (const next of adjacent.get(pending.shift()!) ?? []) {
    if (!reached.has(next)) { reached.add(next); pending.push(next); }
  }
  return reached;
}

describe('deterministic illustrative urban layout', () => {
  it('reproduces the same city independently of generation order without mutating its source', () => {
    const input = structuredClone(cases[4]);
    const source = structuredClone(input);
    const first = buildUrbanLayout(input);
    cases.toReversed().forEach(buildUrbanLayout);
    expect(buildUrbanLayout(input)).toEqual(first);
    expect(input).toEqual(source);
    first.origin[0] = 0;
    expect(input.point).toEqual(source.point);
    const anotherSeed = buildUrbanLayout({ ...input, id: 'a-different-identity' });
    expect(anotherSeed.buildings).not.toEqual(first.buildings);
    expect(anotherSeed.roads).not.toEqual(first.roads);
    // Moving the real source point translates only the renderer origin.
    const translated = buildUrbanLayout({ ...input, point: [45, 12] });
    expect(translated.buildings).toEqual(first.buildings);
    expect(translated.roads).toEqual(first.roads);
    expect(translated.origin).toEqual([45, 12]);
  });

  it('uses relative map degrees, finite geometry and bounded object counts for every profile', () => {
    const limits = { metropolis: 600, capital: 280, regional: 100, small: 30 };
    for (const input of cases) {
      const city = buildUrbanLayout(input);
      expect(city.units).toBe('map-degrees');
      expect(city.artistic).toBe(true);
      expect(city.origin).toEqual(input.point);
      expect(city.buildings.length).toBeGreaterThan(0);
      expect(city.buildings.length).toBeLessThanOrEqual(limits[city.kind]);
      expect(city.radius).toBeGreaterThan(0);
      expect(city.radius).toBeLessThan(1);
      for (const building of city.buildings) {
        expect([building.x, building.y, building.width].every(Number.isFinite)).toBe(true);
        expect(building.width).toBeGreaterThan(.008);
        expect(building.width).toBeLessThan(.03);
        expect(Math.hypot(building.x, building.y) + building.width).toBeLessThanOrEqual(city.radius);
        expect([0, 1, 2, 3]).toContain(building.priority);
      }
      for (const road of city.roads) {
        expect(road.points.length).toBeGreaterThanOrEqual(2);
        expect(road.width).toBeGreaterThan(0);
        expect([0, 1, 2, 3]).toContain(road.priority);
        for (const [x, y] of road.points) {
          expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
          expect(Math.hypot(x, y) + road.width).toBeLessThanOrEqual(city.radius);
        }
        for (let part = 1; part < road.points.length; part++) {
          expect(Math.hypot(road.points[part][0] - road.points[part - 1][0],
            road.points[part][1] - road.points[part - 1][1])).toBeGreaterThan(0);
        }
      }
      expect(city.buildings.map((building) => building.priority)).toEqual(city.buildings.map((building) => building.priority).toSorted());
      expect('population' in city).toBe(false);
    }
  });

  it('gives São Paulo a larger polycentric footprint and Brasília a planned capital network', () => {
    const [small, regional, capital, metropolis, saoPaulo, brasilia] = cases.map(buildUrbanLayout);
    expect(small.kind).toBe('small');
    expect(regional.kind).toBe('regional');
    expect(capital.kind).toBe('capital');
    expect(metropolis.kind).toBe('metropolis');
    expect(small.buildings.length).toBeLessThan(regional.buildings.length);
    expect(regional.buildings.length).toBeLessThan(capital.buildings.length);
    expect(capital.buildings.length).toBeLessThan(metropolis.buildings.length);
    expect(saoPaulo.archetype).toBe('polycentric');
    expect(saoPaulo.radius).toBeGreaterThan(metropolis.radius);
    expect(saoPaulo.buildings.length).toBeGreaterThan(metropolis.buildings.length);
    expect(saoPaulo.buildings.some((building) => building.kind === 'towers' && Math.hypot(building.x, building.y) < .07)).toBe(true);
    expect(saoPaulo.districts.filter((district) => district.role === 'neighborhood').length)
      .toBeGreaterThan(metropolis.districts.filter((district) => district.role === 'neighborhood').length);
    expect(brasilia.archetype).toBe('planned-capital');
    expect(brasilia.kind).toBe('capital');
    const plannedRoads = brasilia.roads.filter((road) => road.priority === 0);
    expect(plannedRoads.some((road) => road.points.every((point) => point[0] === 0)
      && road.points.at(-1)![1] - road.points[0][1] > .3)).toBe(true);
    expect(plannedRoads.some((road) => road.points.every((point) => point[1] === 0)
      && road.points.at(-1)![0] - road.points[0][0] > .3)).toBe(true);
    expect(buildUrbanLayout({ ...base, id: 'name-only-brasilia', name: 'Brasilia' }).archetype).toBe('planned-capital');
    expect(buildUrbanLayout({ ...base, id: 'different-place', name: 'São Paulo', code: 'USA' }).kind).toBe('small');
  });

  it('keeps industry in a peripheral patch, parks reserved and trees among neighborhoods', () => {
    for (const input of cases) {
      const city = buildUrbanLayout(input);
      const housing = residential(city);
      if (city.kind !== 'small') expect(housing.some((building) => building.kind === 'towers')).toBe(true);
      const industrialDistrict = city.districts.find((district) => district.role === 'industrial')!;
      const industries = city.buildings.filter((building) => building.kind === 'industry');
      expect(industries.length).toBeGreaterThan(0);
      for (const industry of industries) {
        expect(Math.hypot(industry.x, industry.y)).toBeGreaterThan(city.kind === 'small' ? .06 : .1);
        expect(Math.hypot(industry.x - industrialDistrict.x, industry.y - industrialDistrict.y) + industry.width / 2)
          .toBeLessThan(industrialDistrict.radius);
        if (industries.length > 1) expect(industries.some((other) => other !== industry
          && Math.hypot(other.x - industry.x, other.y - industry.y) < .065)).toBe(true);
      }
      for (const park of city.districts.filter((district) => district.role === 'park')) {
        expect(city.buildings.some((building) => building.kind === 'tree'
          && Math.hypot(building.x - park.x, building.y - park.y) < park.radius)).toBe(true);
        expect(housing.some((building) => Math.hypot(building.x - park.x, building.y - park.y) < park.radius - .004)).toBe(false);
      }
      if (city.kind !== 'small') expect(city.buildings.some((building) => building.kind === 'tree'
        && city.districts.filter((district) => district.role === 'park')
          .every((park) => Math.hypot(building.x - park.x, building.y - park.y) > park.radius))).toBe(true);
    }
  });

  it('connects every street and district through junctions at each revealed level', () => {
    for (const input of cases) {
      const city = buildUrbanLayout(input);
      for (const priority of [0, 1, 2, 3]) {
        const reached = connectedJunctions(city, priority);
        for (const road of city.roads.filter((road) => road.priority <= priority)) {
          expect(road.points.every((point) => reached.has(point.join(',')))).toBe(true);
        }
        for (const district of city.districts.filter((district) => district.role !== 'park'
          && (priority >= 1 || district.role !== 'industrial'))) {
          expect(reached.has([district.x, district.y].join(','))).toBe(true);
        }
        for (const building of city.buildings.filter((building) => building.priority <= priority && building.kind !== 'tree')) {
          expect(distanceToStreets([building.x, building.y], city, priority)).toBeLessThan(.035);
        }
      }
    }
  });

  it('varies frontages, street directions, setbacks and widths without repeated rectangular lots', () => {
    for (const input of cases.slice(1)) {
      const city = buildUrbanLayout(input); const housing = residential(city);
      const headings = city.roads.flatMap((road) => road.points.slice(1).map((b, index) => {
        const a = road.points[index];
        return Math.round(Math.atan2(b[1] - a[1], b[0] - a[0]) / .2);
      }));
      expect(new Set(headings).size).toBeGreaterThan(8);
      // The Santos reference has short internal streets, rather than outlines
      // around each neighborhood or ornamental multi-point subdivision webs.
      expect(city.roads.every((road) => road.points.length <= 7 && road.points[0].join(',') !== road.points.at(-1)!.join(','))).toBe(true);
      const nearestHomes = housing.map((building) => Math.min(...housing.filter((other) => other !== building)
        .map((other) => Math.hypot(other.x - building.x, other.y - building.y)))).toSorted((a, b) => a - b);
      expect(nearestHomes[Math.floor(nearestHomes.length / 2)]).toBeLessThan(.022);
      expect(new Set(housing.map((building) => Math.round(building.width * 10000))).size).toBeGreaterThan(8);
      expect(new Set(housing.map((building) => Math.round(distanceToStreets([building.x, building.y], city) * 10000))).size)
        .toBeGreaterThan(8);
      expect(new Set(housing.map((building) => building.x)).size / housing.length).toBeGreaterThan(.9);
      expect(new Set(housing.map((building) => building.y)).size / housing.length).toBeGreaterThan(.9);
      for (const building of city.buildings.filter((building) => building.kind !== 'tree')) {
        expect(distanceToStreets([building.x, building.y], city)).toBeGreaterThan(building.width * .41);
      }
      for (const district of city.districts.filter((district) => district.role === 'center' || district.role === 'neighborhood')) {
        expect(housing.some((building) => Math.hypot(building.x - district.x, building.y - district.y) < district.radius)).toBe(true);
      }
      const denseCenters = housing.filter((building) => city.districts
        .filter((district) => district.role === 'center' || district.role === 'neighborhood')
        .some((district) => Math.hypot(building.x - district.x, building.y - district.y) < district.radius * .45));
      expect(denseCenters.length / housing.length).toBeGreaterThan(.35);
      if (city.archetype === 'polycentric') expect(denseCenters.length / housing.length).toBeGreaterThan(.55);
    }
  });

  it('preserves finite connected bounded compositions across identity seeds and profiles', () => {
    for (const reference of cases) for (let seed = 0; seed < 12; seed++) {
      const city = buildUrbanLayout({ ...reference, id: `seed-${seed}`, name: reference.name });
      const reached = connectedJunctions(city, 3);
      expect(city.buildings.length).toBeLessThanOrEqual({ metropolis: 600, capital: 280, regional: 100, small: 30 }[city.kind]);
      expect(city.buildings.every((building) => [building.x, building.y, building.width].every(Number.isFinite))).toBe(true);
      expect(city.roads.every((road) => road.points.every((point) => reached.has(point.join(','))))).toBe(true);
      for (const park of city.districts.filter((district) => district.role === 'park')) {
        expect(city.buildings.some((building) => building.kind === 'tree'
          && Math.hypot(building.x - park.x, building.y - park.y) < park.radius)).toBe(true);
      }
    }
  });

  it('rejects invalid source coordinates and importance instead of emitting unbounded geometry', () => {
    expect(() => buildUrbanLayout({ ...base, point: [NaN, 0] })).toThrow(/inválida/);
    expect(() => buildUrbanLayout({ ...base, point: [0, Infinity] })).toThrow(/inválida/);
    expect(() => buildUrbanLayout({ ...base, rank: -1 })).toThrow(/inválida/);
    expect(() => buildUrbanLayout({ ...base, rank: Infinity })).toThrow(/inválida/);
    expect(() => buildUrbanLayout({ ...base, id: '' })).toThrow(/inválida/);
  });
});
