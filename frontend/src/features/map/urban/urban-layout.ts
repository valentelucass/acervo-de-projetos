import type { Coordinate } from '../geography/map-geometry';

export type UrbanKind = 'metropolis' | 'capital' | 'regional' | 'small';
export type UrbanArchetype = 'polycentric' | 'planned-capital' | 'radial-grid';
export type UrbanPriority = 0 | 1 | 2 | 3;
export interface UrbanLayoutInput {
  id: string;
  name: string;
  /** Country code, compatible with CityPlacement.code. */
  code?: string;
  point: Coordinate;
  capital: boolean;
  /** Source cartographic importance: lower values have greater visual weight. */
  rank: number;
}
export interface UrbanBuilding {
  kind: 'houses' | 'towers' | 'industry' | 'tree';
  x: number;
  y: number;
  width: number;
  /** Lower values survive earlier LODs. This is artistic importance. */
  priority: UrbanPriority;
  rotation?: number;
  tint?: number;
}
export interface UrbanRoad { points: Coordinate[]; width: number; priority: UrbanPriority }
export interface UrbanDistrict {
  id: string;
  x: number;
  y: number;
  radius: number;
  role: 'center' | 'neighborhood' | 'park' | 'industrial';
}
export interface UrbanLayout {
  id: string;
  /** Renderer places a container here; all other positions are local offsets. */
  origin: Coordinate;
  units: 'map-degrees';
  kind: UrbanKind;
  archetype: UrbanArchetype;
  buildings: UrbanBuilding[];
  roads: UrbanRoad[];
  districts: UrbanDistrict[];
  /** Conservative circular bound including roads and sprite widths. */
  radius: number;
  artistic: true;
}

interface PlanDistrict { x: number; y: number; rx: number; ry: number; angle: number; parent: number }
const limits: Record<UrbanKind, number> = { metropolis: 600, capital: 280, regional: 100, small: 30 };
const round = (value: number) => Math.round(value * 1_000_000) / 1_000_000;
const point = (x: number, y: number): Coordinate => [round(x), round(y)];
const normalized = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

function random(id: string, key: string): number {
  let value = 2166136261;
  for (const character of `${id}:${key}`) value = Math.imul(value ^ character.charCodeAt(0), 16777619);
  value ^= value >>> 16;
  value = Math.imul(value, 0x7feb352d);
  value ^= value >>> 15;
  return (value >>> 0) / 4294967296;
}

function classify(input: UrbanLayoutInput): { kind: UrbanKind; archetype: UrbanArchetype; saoPaulo: boolean } {
  const name = normalized(input.name);
  const saoPaulo = input.id === 'NE-1159151621' || (input.code === 'BRA' && name === 'sao paulo');
  const brasilia = input.id === 'NE-1159151443' || (input.code === 'BRA' && name === 'brasilia');
  if (saoPaulo) return { kind: 'metropolis', archetype: 'polycentric', saoPaulo: true };
  if (brasilia) return { kind: 'capital', archetype: 'planned-capital', saoPaulo: false };
  if (input.capital) return { kind: 'capital', archetype: 'radial-grid', saoPaulo: false };
  if (input.rank <= 1.4) return { kind: 'metropolis', archetype: 'polycentric', saoPaulo: false };
  return { kind: input.rank <= 3 ? 'regional' : 'small', archetype: 'radial-grid', saoPaulo: false };
}

function plan(kind: UrbanKind, archetype: UrbanArchetype, saoPaulo: boolean): PlanDistrict[] {
  const district = (x: number, y: number, rx: number, ry: number, angle: number, parent = 0) => ({ x, y, rx, ry, angle, parent });
  if (kind === 'small') return [district(0, 0, .033, .025, -.07)];
  if (kind === 'regional') return [district(0, 0, .046, .033, .06),
    district(-.052, .023, .031, .025, -.12), district(.05, -.021, .033, .026, .1)];
  if (archetype === 'planned-capital') return [district(0, 0, .049, .036, 0),
    district(-.083, -.056, .047, .032, -.30), district(.084, -.056, .047, .032, .30),
    district(-.086, .054, .048, .033, .22, 1), district(.087, .056, .048, .033, -.22, 2)];
  if (kind === 'capital') return [district(0, 0, .052, .038, .02),
    district(-.068, -.016, .041, .031, -.10), district(.066, -.025, .044, .032, .09),
    district(-.038, .047, .038, .029, .12, 1), district(.039, .045, .040, .030, -.10, 2)];
  const districts = [district(0, 0, .073, .051, .02), district(-.087, -.027, .060, .044, .08),
    district(.089, -.031, .063, .046, -.07), district(-.047, .061, .059, .042, -.08),
    district(.076, .060, .060, .044, .10, 2)];
  if (saoPaulo) districts.push(district(-.174, .023, .061, .044, -.12, 1), district(.176, .014, .061, .044, .12, 2));
  return districts;
}

function roadDistance(x: number, y: number, road: UrbanRoad): number {
  let closest = Infinity;
  for (let index = 1; index < road.points.length; index++) {
    const a = road.points[index - 1]; const b = road.points[index];
    const dx = b[0] - a[0]; const dy = b[1] - a[1]; const squared = dx * dx + dy * dy;
    if (!squared) continue;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / squared));
    closest = Math.min(closest, Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy));
  }
  return closest;
}

/**
 * Illustrative composition in equirectangular map-degree OFFSETS from origin:
 * x grows east and y south. No real streets, parcels, population or economy.
 * Like the approved Santos sample: compact rotated patches, jittered pieces,
 * sparse short streets and clipped edges, rather than radial subdivision webs.
 */
export function buildUrbanLayout(input: UrbanLayoutInput): UrbanLayout {
  if (!input || typeof input.id !== 'string' || !input.id.trim() || typeof input.name !== 'string'
    || !input.name.trim() || typeof input.capital !== 'boolean' || !Number.isFinite(input.rank)
    || input.rank < 0 || !Array.isArray(input.point) || input.point.length !== 2
    || !input.point.every(Number.isFinite)) throw new Error('A referência visual da cidade está inválida.');
  const { kind, archetype, saoPaulo } = classify(input);
  const neighborhoods = plan(kind, archetype, saoPaulo).map((district, index) => ({ ...district,
    x: index ? round(district.x + (random(input.id, `center-x:${index}`) - .5) * .004) : 0,
    y: index ? round(district.y + (random(input.id, `center-y:${index}`) - .5) * .004) : 0,
    angle: district.angle + (random(input.id, `angle:${index}`) - .5) * .08,
  }));
  const buildings: UrbanBuilding[] = []; const roads: UrbanRoad[] = [];
  const districts: UrbanDistrict[] = neighborhoods.map((district, index) => ({ id: `district-${index}`,
    x: district.x, y: district.y, radius: round(Math.hypot(district.rx, district.ry) + .008),
    role: index ? 'neighborhood' : 'center' }));
  const local = (district: PlanDistrict, x: number, y: number): Coordinate => {
    // Shared intersection deformation keeps streets connected with small bends.
    const px = x + Math.sin(y / district.ry * Math.PI) * .0011;
    const py = y + Math.sin(x / district.rx * Math.PI) * .0013;
    return point(district.x + px * Math.cos(district.angle) - py * Math.sin(district.angle),
      district.y + px * Math.sin(district.angle) + py * Math.cos(district.angle));
  };
  const road = (points: Coordinate[], width: number, priority: UrbanPriority) => {
    roads.push({ points: points.map(([x, y]) => point(x, y)), width, priority });
  };
  const connectors = (a: Coordinate, b: Coordinate, width = .0011, priority: UrbanPriority = 0) => {
    road([a, point((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + .0012), b], width, priority);
  };
  if (archetype === 'planned-capital') {
    road([[-.17, 0], [0, 0], [.17, 0]], .0020, 0);
    road([[0, -.17], [0, 0], [0, .17]], .0018, 0);
  }
  const streetPitch = .0474;
  for (const [index, district] of neighborhoods.entries()) {
    if (index) {
      const parent = neighborhoods[district.parent];
      connectors([parent.x, parent.y], [district.x, district.y]);
    }
    // Only a few internal streets, clipped to each patch; no outline, lobes,
    // long branching fingers, or complete rectangular parcel lattice.
    const xs = [-streetPitch, 0, streetPitch].filter((x) => Math.abs(x) < district.rx * .86);
    const ys = [-streetPitch, 0, streetPitch].filter((y) => Math.abs(y) < district.ry * .86);
    for (const y of ys) {
      const span = district.rx * Math.sqrt(1 - (y / district.ry) ** 2) * .91;
      road([-span, ...xs.filter((x) => Math.abs(x) < span), span].map((x) => local(district, x, y)),
        .00085, y === 0 ? 0 : 2);
    }
    for (const x of xs) {
      const span = district.ry * Math.sqrt(1 - (x / district.rx) ** 2) * .92;
      road([-span, ...ys.filter((y) => Math.abs(y) < span), span].map((y) => local(district, x, y)),
        .0008, x === 0 ? 1 : 2);
    }
  }
  const parkCount = kind === 'metropolis' ? 4 : kind === 'capital' ? 3 : kind === 'regional' ? 2 : 1;
  for (let index = 0; index < parkCount; index++) {
    const district = neighborhoods[(index + 1) % neighborhoods.length];
    const [x, y] = local(district, district.rx * .32, district.ry * (index % 2 ? -.82 : .82));
    districts.push({ id: `park-${index}`, x, y, radius: kind === 'small' ? .010 : .013, role: 'park' });
  }
  const parks = districts.filter((district) => district.role === 'park');
  const extentX = Math.max(...neighborhoods.map((district) => district.x + district.rx));
  const industrial = point(extentX + .04, kind === 'small' ? .026 : .045);
  const industryBudget = kind === 'metropolis' ? 7 : kind === 'capital' ? 4 : kind === 'regional' ? 2 : 1;
  const industrySpan = industryBudget > 3 ? .051 : .023;
  districts.push({ id: 'industrial-edge', x: industrial[0], y: industrial[1], radius: industrySpan + .034, role: 'industrial' });
  const nearest = neighborhoods.toSorted((a, b) => Math.hypot(a.x - industrial[0], a.y - industrial[1])
    - Math.hypot(b.x - industrial[0], b.y - industrial[1]))[0];
  connectors([nearest.x, nearest.y], industrial, .0011, 1);
  road([point(industrial[0] - industrySpan, industrial[1]), industrial,
    point(industrial[0] + industrySpan, industrial[1] + .006)], .0010, 1);

  const artBudget = saoPaulo ? 210 : { metropolis: 160, capital: 100, regional: 42, small: 18 }[kind];
  const treeBudget = kind === 'metropolis' ? 26 : kind === 'capital' ? 15 : kind === 'regional' ? 7 : 3;
  const occupied = new Map<string, UrbanBuilding[]>();
  function add(building: UrbanBuilding, overlap = false): boolean {
    if (buildings.length >= Math.min(limits[kind], artBudget)) return false;
    const cx = Math.floor(building.x / .03); const cy = Math.floor(building.y / .03);
    if (!overlap) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (occupied.get(`${cx + dx}:${cy + dy}`)?.some((other) => Math.hypot(other.x - building.x, other.y - building.y)
        < (other.width + building.width) * .50)) return false;
    }
    buildings.push(building);
    if (building.kind !== 'tree') {
      const key = `${cx}:${cy}`; const cell = occupied.get(key) ?? []; cell.push(building); occupied.set(key, cell);
    }
    return true;
  }
  const candidates: (UrbanBuilding & { coverage: number; score: number })[] = [];
  const planted: Coordinate[] = [];
  const spacing = .0158;
  for (const [index, district] of neighborhoods.entries()) {
    const columns = Math.ceil(district.rx / spacing); const rows = Math.ceil(district.ry / spacing);
    for (let row = -rows; row < rows; row++) for (let column = -columns; column < columns; column++) {
      const key = `${index}:${row}:${column}`;
      const x = (column + .5) * spacing + (random(input.id, `jitter-x:${key}`) - .5) * .003;
      const y = (row + .5) * spacing + (random(input.id, `jitter-y:${key}`) - .5) * .003;
      const ellipse = (x / district.rx) ** 2 + (y / district.ry) ** 2;
      if (ellipse > .83 + random(input.id, `edge:${key}`) * .22) continue;
      const [px, py] = local(district, x, y);
      const access = roads.map((line) => ({ line, distance: roadDistance(px, py, line) }))
        .sort((a, b) => a.distance - b.distance)[0];
      if (access.distance > .032) continue;
      const dense = ellipse < .55;
      let tower = kind !== 'small' && ellipse < .88 && random(input.id, `tower:${key}`) < (index ? .22 : .42);
      let width = (tower ? .0155 : .0115) + random(input.id, `width:${key}`) * (tower ? .0025 : .003);
      // The ground contact occupies less than the full transparent sprite frame.
      // Keep the streets clear without forcing every tower away from its block.
      if (tower && access.distance < width * .43 + access.line.width / 2) {
        tower = false; width = .0115 + random(input.id, `house-width:${key}`) * .003;
      }
      if (access.distance < width * .43 + access.line.width / 2
        || parks.some((park) => Math.hypot(px - park.x, py - park.y) < park.radius + width * .53)) continue;
      if (random(input.id, `vacancy:${key}`) < (dense ? .08 : .22)) { planted.push([px, py]); continue; }
      const priority = Math.max(access.line.priority, tower ? (index ? 1 : 0) : dense ? 1 : 2) as UrbanPriority;
      candidates.push({ kind: tower ? 'towers' : 'houses', x: px, y: py, width: round(width), priority,
        rotation: round(district.angle * .35), coverage: index,
        score: ellipse + random(input.id, `selection:${key}`) * .24 });
    }
  }
  // Select compact centers before their loose edges. Central patches receive
  // two turns per round; secondary centers remain inhabited under every cap.
  const queues = neighborhoods.map((_, index) => candidates.filter((candidate) => candidate.coverage === index)
    .sort((a, b) => a.priority - b.priority || a.score - b.score));
  const residentialBudget = artBudget - treeBudget - industryBudget;
  while (buildings.length < residentialBudget && queues.some((queue) => queue.length)) {
    for (const [index, queue] of queues.entries()) for (let slot = 0; slot < (index ? 1 : 2); slot++) {
      if (buildings.length >= residentialBudget) break;
      const candidate = queue.shift();
      if (candidate) {
        const { kind: buildingKind, x, y, width, priority, rotation } = candidate;
        add({ kind: buildingKind, x, y, width, priority, rotation });
      }
    }
  }
  for (let index = 0; index < industryBudget; index++) {
    const t = industryBudget === 1 ? .5 : index / (industryBudget - 1);
    const x = industrial[0] + (t - .5) * industrySpan * 1.7;
    const y = industrial[1] + (index % 2 ? -1 : 1) * (.019 + random(input.id, `industry:${index}`) * .004) + t * .003;
    const width = round(.021 + random(input.id, `industry-width:${index}`) * .003);
    if (roads.some((line) => roadDistance(x, y, line) < width * .51 + line.width / 2)) continue;
    add({ kind: 'industry', x: round(x), y: round(y), width, priority: 2 });
  }
  let trees = 0;
  const parkTrees = Math.ceil(treeBudget * .6);
  for (let index = 0; index < parkTrees; index++) {
    const park = parks[index % parks.length]; const phase = Math.floor(index / parks.length);
    const distance = Math.sqrt((phase + .5) / Math.ceil(parkTrees / parks.length)) * park.radius * .78;
    for (let attempt = 0; attempt < 16; attempt++) {
      const angle = phase * 2.399963229728653 + random(input.id, `tree-angle:${index}`) + attempt * .43;
      const [x, y] = point(park.x + Math.cos(angle) * distance, park.y + Math.sin(angle) * distance);
      if (roads.some((line) => roadDistance(x, y, line) < .005 + line.width / 2)) continue;
      if (add({ kind: 'tree', x, y, width: .0105, priority: 3, tint: index % 2 ? 0xa8d88b : 0xb8e098 }, true)) trees++;
      break;
    }
  }
  for (const [index, [x, y]] of planted.entries()) {
    if (trees >= treeBudget) break;
    if (add({ kind: 'tree', x, y, width: round(.010 + random(input.id, `street-tree:${index}`) * .002),
      priority: 3, tint: 0xb8e098 })) trees++;
  }
  buildings.sort((a, b) => a.priority - b.priority || a.y - b.y || a.x - b.x);
  roads.sort((a, b) => a.priority - b.priority);
  const radius = Math.max(...buildings.map((building) => Math.hypot(building.x, building.y) + building.width),
    ...roads.flatMap((line) => line.points.map(([x, y]) => Math.hypot(x, y) + line.width)));
  return { id: input.id, origin: [...input.point], units: 'map-degrees', kind, archetype, buildings, roads, districts,
    radius: Math.ceil(radius * 1_000_000) / 1_000_000, artistic: true };
}
