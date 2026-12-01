import type { Bounds } from '../geography/map-geometry';

export const worldExtent: Bounds = { minX: 0, minY: -5, maxX: 360, maxY: 175 };

/** Uniform scale that fills the viewport without revealing anything outside the map. */
export function worldCoverScale(width: number, height: number): number {
  return Math.max(Math.max(1, width) / (worldExtent.maxX - worldExtent.minX),
    Math.max(1, height) / (worldExtent.maxY - worldExtent.minY));
}

/** Constrain pan after applying a scale at least as large as worldCoverScale. */
export function constrainedWorldPosition(width: number, height: number, scale: number,
  desiredX: number, desiredY: number): { x: number; y: number } {
  return {
    x: Math.max(width - worldExtent.maxX * scale, Math.min(-worldExtent.minX * scale, desiredX)),
    y: Math.max(height - worldExtent.maxY * scale, Math.min(-worldExtent.minY * scale, desiredY)),
  };
}
