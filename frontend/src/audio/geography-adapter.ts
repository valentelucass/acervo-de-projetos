import { pickCountry } from '../features/map/geography/map-geometry';
import { isWaterPrepared } from '../features/map/geography/physical-geography';
import type { PreparedPhysicalGeography } from '../features/map/geography/physical-geography';
import { createAmbientSampler } from './environment';
import type { AmbientPoint } from './environment';

export interface PreparedAmbientSamplerOptions {
  getPhysical: () => PreparedPhysicalGeography | undefined;
  /** Read the host's existing vegetation classification, only on confirmed land. */
  isVegetated?: (point: readonly [number, number]) => boolean | undefined;
}

/** Borrows prepared geographic providers; never loads or prepares their sources. */
export function createPreparedAmbientSampler({ getPhysical, isVegetated }: PreparedAmbientSamplerOptions) {
  return createAmbientSampler({
    sample: (point): AmbientPoint => {
      const physical = getPhysical();
      if (!physical) return { surface: 'unknown' };
      const coordinate: [number, number] = [point[0], point[1]];
      if (!isWaterPrepared(physical, coordinate)) {
        return { surface: 'land', vegetated: isVegetated?.(point) === true };
      }
      const water = pickCountry(physical.lakes, coordinate, 0);
      const properties = water?.feature.properties;
      // Regional supplements also cut maritime bays out of coarse ADM0 land.
      // Unclassified lake-source polygons retain their continental-water meaning.
      const marineBay = properties && 'featureClass' in properties && properties.featureClass === 'Bay';
      return { surface: water && !marineBay ? 'inland-water' : 'ocean' };
    },
  });
}
