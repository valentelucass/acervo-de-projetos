import { describe, expect, it } from 'vitest';
import { constrainedWorldPosition, worldCoverScale, worldExtent } from './map-camera';

describe('world camera coverage', () => {
  it.each([[1920, 1008], [1280, 720], [2560, 1080], [720, 1280], [1, 1]])(
    'fills a %i by %i viewport at minimum zoom and after extreme pans', (width, height) => {
      for (const zoom of [1, 2, 192, 256]) {
        const scale = worldCoverScale(width, height) * zoom;
        for (const [x, y] of [[-1e9, -1e9], [1e9, 1e9], [0, 0], [-123, 57]]) {
          const camera = constrainedWorldPosition(width, height, scale, x, y);
          expect(camera.x + worldExtent.minX * scale).toBeLessThanOrEqual(1e-8);
          expect(camera.y + worldExtent.minY * scale).toBeLessThanOrEqual(1e-8);
          expect(camera.x + worldExtent.maxX * scale).toBeGreaterThanOrEqual(width - 1e-8);
          expect(camera.y + worldExtent.maxY * scale).toBeGreaterThanOrEqual(height - 1e-8);
        }
      }
    });

  it('keeps the world center centered when resetting either window orientation', () => {
    for (const [width, height] of [[1920, 1008], [720, 1280]]) {
      const scale = worldCoverScale(width, height);
      const centerX = (worldExtent.minX + worldExtent.maxX) / 2;
      const centerY = (worldExtent.minY + worldExtent.maxY) / 2;
      const desiredX = width / 2 - centerX * scale;
      const desiredY = height / 2 - centerY * scale;
      const camera = constrainedWorldPosition(width, height, scale, desiredX, desiredY);
      expect(camera.x + centerX * scale).toBeCloseTo(width / 2);
      expect(camera.y + centerY * scale).toBeCloseTo(height / 2);
    }
  });

  it('preserves a valid local focus and only moves it when it reaches the world edge', () => {
    const width = 1280; const height = 720; const scale = worldCoverScale(width, height) * 192;
    const focus = { x: width / 2 - 132 * scale, y: height / 2 - 101 * scale };
    expect(constrainedWorldPosition(width, height, scale, focus.x, focus.y)).toEqual(focus);
    const edge = constrainedWorldPosition(width, height, scale, 1e9, 1e9);
    expect(edge.x).toBeCloseTo(0);
    expect(edge.y).toBe(-worldExtent.minY * scale);
  });
});
