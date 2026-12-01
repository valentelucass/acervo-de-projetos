import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const snapshotDate = '2026-10-21';
const definitions = [
  { id: 124288, version: 55, name: 'Represa Billings', natural: 'water', bytes: 2791429,
    sha256: '45dabd1744158908c319d3740d88c4a548f287c9308f8e7360fe72cba4a6287c' },
  { id: 2888948, version: 21, name: 'Represa de Guarapiranga', natural: 'water', bytes: 461190,
    sha256: '8de9ba623c9ba935f42b30077b46f8b827d9d1c8e2bee5db0f6158eeca737973' },
  { id: 1398223, version: 16, name: 'Represa de Paraibuna', natural: 'water', bytes: 6972342,
    sha256: '14e3540d5dd302a209e87f5de19505d54de1bebeb837335ec40fd3944a8164dc' },
  { id: 2565378, version: 19, name: 'Bahía de La Habana', natural: 'bay', bytes: 140800,
    sha256: 'cecf9f6f434a71f2dbb168012daa6c4d2ee119e5926e54efe6cb017570358e9d' },
];
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const licenseUrl = 'https://opendatacommons.org/licenses/odbl/1-0/';
const attribution = '© OpenStreetMap contributors';
const common = { license: 'ODbL-1.0', licenseUrl, credit: attribution,
  transform: 'node tools/prepare-physical-geography-regional.mjs', limitations: [
    'OpenStreetMap contributor geometry, fixed snapshot; not a cadastral or current water-level survey',
    'Only four explicitly selected real water relations; regional coverage is incomplete',
    'Source node coordinates and outer/inner topology retained; no raster-derived area or river buffer',
  ] };

function ringsFor(members, ways, nodes) {
  const pending = new Map(members.map(({ ref }) => {
    const way = ways.get(ref);
    assert.ok(way && way.nodes.length >= 2, `Missing or empty source way ${ref}`);
    return [ref, way.nodes];
  }));
  const rings = [];
  while (pending.size) {
    const [firstId, firstNodes] = pending.entries().next().value;
    pending.delete(firstId);
    const sequence = [...firstNodes];
    while (sequence[0] !== sequence.at(-1)) {
      const end = sequence.at(-1);
      const matches = [...pending.entries()].filter(([, ids]) => ids[0] === end || ids.at(-1) === end);
      assert.equal(matches.length, 1, `Open or ambiguous ring at node ${end}; refusing invented join`);
      const [id, ids] = matches[0];
      const connected = ids[0] === end ? ids : [...ids].reverse();
      sequence.push(...connected.slice(1));
      pending.delete(id);
    }
    assert.ok(sequence.length >= 4, 'Degenerate source ring');
    rings.push(sequence.map((id) => {
      const node = nodes.get(id);
      assert.ok(node && Number.isFinite(node.lon) && Number.isFinite(node.lat)
        && Math.abs(node.lon) <= 180 && Math.abs(node.lat) <= 90, `Invalid source node ${id}`);
      return [node.lon, node.lat];
    }));
  }
  return rings;
}
function area(ring) {
  let sum = 0;
  for (let index = 1; index < ring.length; index++) {
    sum += ring[index - 1][0] * ring[index][1] - ring[index][0] * ring[index - 1][1];
  }
  return Math.abs(sum / 2);
}
function contains(ring, [x, y]) {
  let inside = false;
  for (let index = 1; index < ring.length; index++) {
    const [ax, ay] = ring[index - 1], [bx, by] = ring[index];
    const cross = (x - ax) * (by - ay) - (y - ay) * (bx - ax);
    if (Math.abs(cross) < 1e-12 && x >= Math.min(ax, bx) && x <= Math.max(ax, bx)
      && y >= Math.min(ay, by) && y <= Math.max(ay, by)) return true;
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

const features = [], entries = [], sources = [], reports = [];
for (const definition of definitions) {
  const path = `maps/source/physical/osm/relation-${definition.id}-snapshot-${snapshotDate}.json`;
  const input = await readFile(resolve(root, 'assets', path));
  assert.equal(input.length, definition.bytes);
  assert.equal(sha256(input), definition.sha256, `OSM relation ${definition.id} snapshot hash differs`);
  const data = JSON.parse(input.toString('utf8'));
  const relation = data.elements.find((element) => element.type === 'relation' && element.id === definition.id);
  assert.ok(relation);
  assert.equal(relation.version, definition.version);
  assert.equal(relation.tags.name, definition.name);
  assert.equal(relation.tags.type, 'multipolygon');
  assert.equal(relation.tags.natural, definition.natural);
  assert.ok(relation.members.every((member) => member.type === 'way' && ['outer', 'inner'].includes(member.role)));
  const nodes = new Map(data.elements.filter((element) => element.type === 'node').map((node) => [node.id, node]));
  const ways = new Map(data.elements.filter((element) => element.type === 'way').map((way) => [way.id, way]));
  const outers = ringsFor(relation.members.filter((member) => member.role === 'outer'), ways, nodes);
  const inners = ringsFor(relation.members.filter((member) => member.role === 'inner'), ways, nodes);
  assert.ok(outers.length > 0);
  const polygons = outers.map((ring) => [ring]);
  for (const inner of inners) {
    const matches = outers.map((ring, index) => ({ ring, index })).filter(({ ring }) => contains(ring, inner[0]))
      .sort((a, b) => area(a.ring) - area(b.ring));
    assert.ok(matches.length > 0, 'An island hole has no containing water polygon');
    polygons[matches[0].index].push(inner);
  }
  const geometry = polygons.length === 1 ? { type: 'Polygon', coordinates: polygons[0] }
    : { type: 'MultiPolygon', coordinates: polygons };
  const id = `OSM-RELATION-${definition.id}`;
  const source = `https://api.openstreetmap.org/api/0.6/relation/${definition.id}/full.json`;
  features.push({ type: 'Feature', properties: { id, code: id, name: definition.name,
    featureClass: definition.natural === 'bay' ? 'Bay' : 'Reservoir', sourceRelation: definition.id,
    sourceVersion: definition.version, license: 'ODbL-1.0', attribution }, geometry });
  entries.push({ id: `openstreetmap-water-relation-${definition.id}`, path, source,
    version: `OpenStreetMap relation ${definition.id} v${definition.version}; full snapshot ${snapshotDate}`,
    bytes: input.length, sha256: definition.sha256, status: 'incorporated-through-regional-physical-pipeline', ...common });
  sources.push({ relationId: definition.id, relationVersion: definition.version,
    relationTimestamp: relation.timestamp, snapshotDate, source, sha256: definition.sha256 });
  reports.push({ name: definition.name, relationId: definition.id, outers: outers.length, holes: inners.length,
    vertices: polygons.flat().reduce((sum, ring) => sum + ring.length, 0) });
}
const output = Buffer.from(`${JSON.stringify({ type: 'FeatureCollection', attribution,
  attributionUrl: 'https://www.openstreetmap.org/copyright', license: 'ODbL-1.0', licenseUrl, sources, features })}\n`);
const filename = 'physical-water-regional.json';
await mkdir(resolve(root, 'assets/maps/generated'), { recursive: true });
await mkdir(resolve(root, 'frontend/public/maps'), { recursive: true });
await writeFile(resolve(root, 'assets/maps/generated', filename), output);
await writeFile(resolve(root, 'frontend/public/maps', filename), output);
entries.push({ id: 'atlas-physical-water-regional', path: `maps/generated/${filename}`,
  source: 'https://www.openstreetmap.org/', version: `OpenStreetMap regional snapshots ${snapshotDate}`,
  bytes: output.length, sha256: sha256(output), status: 'prepared-local-asset',
  deployedPath: `frontend/public/maps/${filename}`, ...common });
await writeFile(resolve(root, 'assets/maps/generated/physical-regional-manifest-entries.json'),
  `${JSON.stringify({ schemaVersion: 1, replacesIds: entries.map((entry) => entry.id), assets: entries }, null, 2)}\n`);
console.log(JSON.stringify({ file: filename, bytes: output.length, sha256: sha256(output), features: reports }, null, 2));
