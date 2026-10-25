import { describe, expect, it } from 'vitest';
import { activeWorldCloudStyles, cloudWorldBounds, maximumVisibleWorldCloudGroups, maximumVisibleWorldClouds, visibleWorldClouds, worldCloudCandidates,
  worldCloudCandidateKey, worldCloudPosition, worldCloudSeed, worldCloudStyles, worldCloudWeight } from './world-cloud-geometry';
import type { WorldCloudAnchor } from './world-cloud-geometry';

const santos = { minX: 133, maxX: 135, minY: 108, maxY: 110 };

function group(id: string, count: number, x: number, priority = 0): WorldCloudAnchor[] {
  const source = worldCloudCandidates(santos, 192)[0];
  return Array.from({ length: count }, (_, memberIndex) => ({ ...source,
    id: id + ':' + memberIndex, groupId: id, memberCount: count, memberIndex,
    origin: [x + (memberIndex - (count - 1) / 2) * 1.24, 85] as [number, number],
    width: 1.8 + (memberIndex % 3) * .2, height: 1, opacity: .7, windSpeed: .006, priority }));
}

describe('geographically anchored decorative clouds', () => {
  it('preserves seeded identity, style and world position across pan and zoom', () => {
    const first = worldCloudCandidates(santos, 128, worldCloudSeed, 37);
    const panned = worldCloudCandidates({ ...santos, minX: 133.2, maxX: 135.2 }, 128, worldCloudSeed, 37);
    const zoomed = worldCloudCandidates(santos, 256, worldCloudSeed, 37);
    const shared = first.filter((anchor) => panned.some((other) => other.id === anchor.id));
    expect(shared.length).toBeGreaterThan(0);
    for (const anchor of shared) {
      expect(panned.find((other) => other.id === anchor.id)).toEqual(anchor);
      expect(zoomed.find((other) => other.id === anchor.id)).toEqual(anchor);
      expect(worldCloudPosition(anchor, 37)).toEqual(worldCloudPosition(
        panned.find((other) => other.id === anchor.id)!, 37));
    }
    expect(worldCloudCandidates(santos, 128, worldCloudSeed, 37)).toEqual(first);
  });

  it('always travels east at a visible constant speed without vertical drift or reversal', () => {
    for (const [zoom, minimumRelativeTravel] of [[1, .02], [16, .05], [192, .12]]) {
      const bounds = zoom === 1 ? cloudWorldBounds : { minX: 130, maxX: 140, minY: 105, maxY: 115 };
      const candidates = worldCloudCandidates(bounds, zoom);
      expect(candidates.length).toBeGreaterThan(0);
      for (const anchor of candidates) for (const start of [0, 5, 20, 600, 3600, 86400]) {
        const initial = worldCloudPosition(anchor, start);
        const next = worldCloudPosition(anchor, start + 5);
        const tick = worldCloudPosition(anchor, start + 1 / 30);
        expect(next[0]).toBeGreaterThan(initial[0]);
        expect(next[1]).toBe(initial[1]);
        expect((next[0] - initial[0]) / anchor.width).toBeGreaterThan(minimumRelativeTravel);
        expect(tick[0] - initial[0]).toBeCloseTo((next[0] - initial[0]) / 150, 10);
        expect((tick[0] - initial[0]) / anchor.width).toBeLessThan(.005);
      }
    }
    const local = worldCloudCandidates(santos, 192)[0];
    expect((worldCloudPosition(local, 5)[0] - worldCloudPosition(local, 0)[0]) * 768).toBeCloseTo(23.04);
    expect(worldCloudPosition(local, Number.NaN)).toEqual(worldCloudPosition(local, 0));
  });

  it('selects only the three retained styles reproducibly and preserves their original proportions', () => {
    const area = { minX: 130, maxX: 140, minY: 105, maxY: 115 };
    const first = worldCloudCandidates(area, 192);
    const retainedStyles = new Set(['low-banks', 'thin-sparse', 'dense-shadowed']);
    expect(new Set(activeWorldCloudStyles.map((style) => style.id))).toEqual(retainedStyles);
    expect(new Set(first.map((anchor) => anchor.style))).toEqual(retainedStyles);
    expect(worldCloudStyles.some((style) => style.id === 'compact-cumulus')).toBe(true);
    expect(worldCloudCandidates(area, 192)).toEqual(first);
    const changed = worldCloudCandidates(area, 192, worldCloudSeed + 1);
    expect(changed).not.toEqual(first);
    expect(first.some((anchor) => changed.some((other) => other.id === anchor.id && other.style !== anchor.style))).toBe(true);
    for (const anchor of first) {
      const style = worldCloudStyles.find((entry) => entry.id === anchor.style)!;
      expect(anchor.height / anchor.width).toBeCloseTo(style.height / style.width);
    }
  });

  it('doubles the retained local reference sizes while camera zoom and smooth LOD keep their identities stable', () => {
    // Dimensions recorded from the previous frozen geometry (096cc5c1...), before the requested 2x increase.
    const references = [
      { id: 'local:276:235:0', style: 'low-banks', width: .103181115230691, height: .03683634666720094 },
      { id: 'local:278:235:0', style: 'thin-sparse', width: .10447041775570559, height: .03726111566620166 },
      { id: 'local:279:235:0', style: 'dense-shadowed', width: .09455821362693968, height: .04111442832254423 },
    ];
    const local = worldCloudCandidates(santos, 192);
    for (const reference of references) {
      const anchor = local.find((candidate) => candidate.id === reference.id)!;
      expect(anchor.style).toBe(reference.style);
      expect(anchor.width).toBeCloseTo(reference.width * 2, 12);
      expect(anchor.height).toBeCloseTo(reference.height * 2, 12);
      for (const zoom of [41, 64, 89.99, 90, 128, 192, 256]) {
        expect(worldCloudCandidates(santos, zoom).find((candidate) => candidate.id === anchor.id)).toEqual(anchor);
      }
    }
    expect(worldCloudWeight('local', 40)).toBe(0);
    expect(worldCloudWeight('local', 90)).toBe(1);
    let previousWeight = 0;
    for (let zoom = 40.1; zoom < 90; zoom += .1) {
      const weight = worldCloudWeight('local', zoom);
      expect(weight).toBeGreaterThanOrEqual(previousWeight);
      expect(weight - previousWeight).toBeLessThan(.004);
      previousWeight = weight;
    }
  });

  it('queries enlarged local members that touch a narrow viewport only at their outer edge', () => {
    const source = worldCloudCandidates(santos, 192);
    for (const seed of [0, worldCloudSeed]) for (const time of [0, 600, 86400]) {
      for (const reference of source.filter((anchor) => anchor.memberIndex === anchor.memberCount - 1)) {
        const same = worldCloudCandidates(santos, 192, seed).find((anchor) => anchor.id === reference.id);
        if (!same) continue;
        const position = worldCloudPosition(same, time);
        const edge = ((position[0] + same.width / 2 - .00001) % 360 + 360) % 360;
        const bounds = { minX: edge, maxX: edge + .00001,
          minY: position[1] - .00001, maxY: position[1] + .00001 };
        const candidates = worldCloudCandidates(bounds, 192, seed, time);
        expect(candidates.find((anchor) => anchor.id === same.id)).toEqual(same);
        expect(visibleWorldClouds([same], bounds, 192, time)).toHaveLength(1);
      }
    }
  });

  it('excludes the rejected reference in every field, seed and later source query', () => {
    for (const seed of [0, worldCloudSeed, 0xffffffff]) for (const zoom of [1, 4, 16, 64, 192, 256]) {
      const bounds = zoom === 1 ? cloudWorldBounds : santos;
      for (const time of [0, 600, 86400]) {
        const candidates = worldCloudCandidates(bounds, zoom, seed, time);
        expect(candidates.length).toBeGreaterThan(0);
        expect(candidates.some((anchor) => anchor.style === 'compact-cumulus')).toBe(false);
        expect(visibleWorldClouds(candidates, bounds, zoom, time)
          .some(({ anchor }) => anchor.style === 'compact-cumulus')).toBe(false);
      }
    }
  });

  it('alternates original and mirrored members without camera or time changing their orientation or wind', () => {
    const startingOrientations = new Set<number>();
    for (const seed of [0, worldCloudSeed, 0xffffffff]) for (const zoom of [1, 16, 192]) {
      const bounds = zoom === 1 ? cloudWorldBounds : santos;
      const original = worldCloudCandidates(bounds, zoom, seed);
      const groups = new Map<string, WorldCloudAnchor[]>();
      for (const anchor of original) groups.set(anchor.groupId, [...(groups.get(anchor.groupId) ?? []), anchor]);
      for (const members of groups.values()) {
        startingOrientations.add(members[0].flipX);
        expect(new Set(members.map((anchor) => anchor.flipX))).toEqual(new Set([-1, 1]));
        for (let index = 1; index < members.length; index++) expect(members[index].flipX).toBe(-members[index - 1].flipX);
        for (const anchor of members) {
          const time = 37;
          const movedX = worldCloudPosition(anchor, time)[0];
          const follow = { minX: Math.max(0, movedX - anchor.width), maxX: Math.min(360, movedX + anchor.width),
            minY: anchor.origin[1] - anchor.height, maxY: anchor.origin[1] + anchor.height };
          // A fresh source query after camera movement and wind still recreates the same orientation.
          const regenerated = worldCloudCandidates(follow, zoom, seed, time).find((other) => other.id === anchor.id);
          if (movedX >= 0 && movedX <= 360) expect(regenerated?.flipX).toBe(anchor.flipX);
          expect(worldCloudPosition(anchor, time + 1)[0] - movedX).toBeCloseTo(anchor.windSpeed);
          expect(worldCloudPosition(anchor, time + 1)[1]).toBe(anchor.origin[1]);
        }
      }
    }
    expect(startingOrientations).toEqual(new Set([-1, 1]));
  });

  it('generates complete same-style formations with varied scale and stable relative offsets', () => {
    const candidates = worldCloudCandidates(santos, 192);
    const groups = new Map<string, WorldCloudAnchor[]>();
    for (const anchor of candidates) groups.set(anchor.groupId, [...(groups.get(anchor.groupId) ?? []), anchor]);
    expect(groups.size).toBeGreaterThan(0);
    for (const members of groups.values()) {
      expect(members.length).toBeGreaterThanOrEqual(3);
      expect(members.length).toBeLessThanOrEqual(5);
      expect(members.every((anchor) => anchor.memberCount === members.length)).toBe(true);
      expect(members.map((anchor) => anchor.memberIndex)).toEqual(Array.from({ length: members.length }, (_, i) => i));
      expect(new Set(members.map((anchor) => anchor.style)).size).toBe(1);
      expect(new Set(members.map((anchor) => anchor.windSpeed)).size).toBe(1);
      expect(new Set(members.map((anchor) => anchor.width)).size).toBeGreaterThan(1);
      for (const anchor of members) for (const time of [0, 37, 600, 86400]) {
        const position = worldCloudPosition(anchor, time);
        const first = worldCloudPosition(members[0], time);
        expect(position[0] - first[0]).toBeCloseTo(anchor.origin[0] - members[0].origin[0], 10);
        expect(position[1] - first[1]).toBeCloseTo(anchor.origin[1] - members[0].origin[1], 10);
      }
    }
  });

  it('reuses only complete unchanged source queries as wind, camera and detail level change', () => {
    const cache = new Map<string, WorldCloudAnchor[]>();
    let reused = 0;
    for (const zoom of [1, 4, 64, 192, 256]) for (const offset of [0, .001, .3]) {
      const bounds = { ...santos, minX: santos.minX + offset, maxX: santos.maxX + offset };
      for (const time of [0, 1 / 30, .1, 1, 5, 30, 90, 120, 300, 600]) {
        const key = worldCloudCandidateKey(bounds, zoom, worldCloudSeed, time);
        const fresh = worldCloudCandidates(bounds, zoom, worldCloudSeed, time);
        const previous = cache.get(key);
        if (previous) { expect(fresh).toEqual(previous); reused++; }
        else cache.set(key, fresh);
      }
    }
    expect(reused).toBeGreaterThan(0);
    expect(cache.size).toBeGreaterThan(1);
    expect(worldCloudCandidateKey(santos, 192, worldCloudSeed))
      .not.toBe(worldCloudCandidateKey(santos, 192, worldCloudSeed + 1));
  });

  it('keeps replacing departing clouds with upwind source cells instead of emptying the view', () => {
    const original = worldCloudCandidates(santos, 192);
    for (const time of [0, 60, 600, 3600, 86400]) {
      const candidates = worldCloudCandidates(santos, 192, worldCloudSeed, time);
      const visible = visibleWorldClouds(candidates, santos, 192, time);
      expect(visible.length).toBeGreaterThan(0);
      expect(visible.length).toBeLessThanOrEqual(maximumVisibleWorldClouds);
      expect(new Set(visible.map((cloud) => cloud.anchor.groupId)).size).toBeLessThanOrEqual(maximumVisibleWorldCloudGroups);
      expect(new Set(candidates.map((anchor) => anchor.id)).size).toBe(candidates.length);
      expect(new Set(visible.map((cloud) => cloud.renderId)).size).toBe(visible.length);
      for (const cloud of visible) {
        const source = original.find((anchor) => anchor.id === cloud.anchor.id);
        if (source) expect(cloud.anchor).toEqual(source);
      }
    }
    expect(worldCloudCandidates(santos, 192, worldCloudSeed, 600).map((anchor) => anchor.id))
      .not.toEqual(original.map((anchor) => anchor.id));
  });

  it('crosses the geographic seam continuously without budgeting away part of a formation', () => {
    const members = group('seam', 3, 359.9);
    const crossingTime = (360 - 359.9) / members[0].windSpeed;
    const before = visibleWorldClouds(members, cloudWorldBounds, 192, crossingTime - .1);
    const after = visibleWorldClouds(members, cloudWorldBounds, 192, crossingTime + .1);
    expect(before).toHaveLength(4);
    expect(after.map((cloud) => cloud.renderId)).toEqual(before.map((cloud) => cloud.renderId));
    for (const cloud of before) {
      const later = after.find((other) => other.renderId === cloud.renderId)!;
      expect(later.point[0] - cloud.point[0]).toBeCloseTo(cloud.anchor.windSpeed * .2, 10);
      expect(later.point[1]).toBe(cloud.point[1]);
      expect(later.anchor).toBe(cloud.anchor);
    }
    expect(visibleWorldClouds(members, cloudWorldBounds, 192, crossingTime, 3)).toEqual([]);
    expect(visibleWorldClouds(members, cloudWorldBounds, 192, crossingTime, 4)).toHaveLength(4);
  });

  it('culls empty group bounds and admits all visible members together within the single budget', () => {
    const bounds = { minX: 90, maxX: 170, minY: 80, maxY: 90 };
    const crowded = [5, 4, 5, 4, 3, 3].flatMap((count, index) => group('group:' + index, count, 100 + index * 10, index));
    const full = visibleWorldClouds(crowded, bounds, 192, 0);
    expect(full).toHaveLength(24);
    expect(new Set(full.map((cloud) => cloud.anchor.groupId)).size).toBe(6);
    const limited = visibleWorldClouds(crowded, bounds, 192, 0, 23);
    expect(limited).toHaveLength(21);
    for (const groupId of new Set(limited.map((cloud) => cloud.anchor.groupId))) {
      expect(limited.filter((cloud) => cloud.anchor.groupId === groupId).length)
        .toBe(crowded.filter((anchor) => anchor.groupId === groupId).length);
    }
    const sparse = group('sparse', 3, 100).map((anchor, index) => ({ ...anchor,
      origin: [100 + index * 10, 85] as [number, number], width: .5 }));
    expect(visibleWorldClouds(sparse, { minX: 104, maxX: 106, minY: 84, maxY: 86 }, 192, 0)).toEqual([]);
    const edge = { minX: 98.7, maxX: 98.8, minY: 84, maxY: 86 };
    expect(visibleWorldClouds(group('edge', 3, 100), edge, 192, 0).length).toBeGreaterThan(0);
  });

  it('favours a complete readable formation over brighter remnants clipped by the view edge', () => {
    const complete = group('complete', 4, 115).map((anchor) => ({ ...anchor, opacity: .55 }));
    const edge = group('edge', 5, 98).map((anchor) => ({ ...anchor, opacity: .78 }));
    const placements = visibleWorldClouds([...edge, ...complete],
      { minX: 100, maxX: 130, minY: 80, maxY: 90 }, 192, 0, 4);
    expect(placements).toHaveLength(4);
    expect(placements.every((cloud) => cloud.anchor.groupId === 'complete')).toBe(true);
  });

  it('finds the final partial source cell after it crosses to the other side of the world', () => {
    const edge = { minX: 325, maxX: 360, minY: 60, maxY: 120 };
    const anchors = worldCloudCandidates(edge, 1).filter((anchor) => anchor.groupId.startsWith('macro:5:'));
    expect(anchors.length).toBeGreaterThan(0);
    for (const anchor of anchors) {
      // Members may extend across the seam; their parent remains in the partial source cell.
      const time = (720 - anchor.origin[0] + .1) / anchor.windSpeed;
      const bounds = { minX: .099, maxX: .101, minY: anchor.origin[1] - .001, maxY: anchor.origin[1] + .001 };
      const candidates = worldCloudCandidates(bounds, 1, worldCloudSeed, time);
      expect(candidates.find((other) => other.id === anchor.id)).toEqual(anchor);
      expect(visibleWorldClouds(candidates, bounds, 1, time).some((cloud) => cloud.anchor.id === anchor.id)).toBe(true);
    }
  });

  it('keeps latitude fixed and the complete sprite inside the north and south world edges', () => {
    const corners = [
      { minX: 0, maxX: 2, minY: -5, maxY: -3 },
      { minX: 358, maxX: 360, minY: -5, maxY: -3 },
      { minX: 0, maxX: 2, minY: 173, maxY: 175 },
      { minX: 358, maxX: 360, minY: 173, maxY: 175 },
    ];
    for (const seed of [0, worldCloudSeed, 0xffffffff]) for (const zoom of [1, 16, 192]) {
      const candidates = corners.flatMap((bounds) => worldCloudCandidates(bounds, zoom, seed));
      expect(candidates.length).toBeGreaterThan(0);
      for (const anchor of candidates) for (const time of [0, 600, 86400]) {
        const [, y] = worldCloudPosition(anchor, time);
        expect(y - anchor.height / 2).toBeGreaterThanOrEqual(cloudWorldBounds.minY - 1e-10);
        expect(y + anchor.height / 2).toBeLessThanOrEqual(cloudWorldBounds.maxY + 1e-10);
      }
    }
  });

  it('deduplicates global source queries and enforces one rendering budget for all styles', () => {
    for (const time of [0, 2400, 86400]) {
      const candidates = worldCloudCandidates(cloudWorldBounds, 1, worldCloudSeed, time);
      expect(new Set(candidates.map((anchor) => anchor.id)).size).toBe(candidates.length);
      const visible = visibleWorldClouds(candidates, cloudWorldBounds, 1, time);
      expect(visible.length).toBeGreaterThan(0);
      expect(visible.length).toBeLessThanOrEqual(maximumVisibleWorldClouds);
      expect(new Set(visible.map((cloud) => cloud.renderId)).size).toBe(visible.length);
      expect(visibleWorldClouds(candidates, cloudWorldBounds, 1, time, 2).length).toBeLessThanOrEqual(2);
    }
  });

  it('preserves field crossfades and rejects unrelated or invalid views', () => {
    const candidates = worldCloudCandidates(santos, 128);
    expect(visibleWorldClouds(candidates, { minX: 10, maxX: 11, minY: 10, maxY: 11 }, 128, 0)).toEqual([]);
    expect(worldCloudCandidates({ minX: -20, maxX: -10, minY: 0, maxY: 1 }, 128)).toEqual([]);
    expect(worldCloudCandidates({ ...santos, minX: Number.NaN }, 128)).toEqual([]);
    for (const zoom of [1, 4, 8, 40, 64, 90, 256]) {
      expect(worldCloudWeight('macro', zoom) + worldCloudWeight('regional', zoom)
        + worldCloudWeight('local', zoom)).toBeCloseTo(1);
    }
  });
});
