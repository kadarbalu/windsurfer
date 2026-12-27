import * as THREE from 'three';
import { clamp } from '../angles';
import { island } from '../cruise/island';
import { swellSize } from '../cruise/swell';

const MARGIN = 320;
const COLUMNS = 512;
const ROWS = 256;

/**
 * The water around the island as a texture, for shaders: its depth, and the size of its swell.
 * Outside it the water is deep, and the swell is as at the chart's edge.
 */
export function createWaterChart() {
  const west = island.bounds.west - MARGIN;
  const north = island.bounds.north - MARGIN;
  const width = island.bounds.east + MARGIN - west;
  const length = island.bounds.south + MARGIN - north;
  const values = new Float32Array(COLUMNS * ROWS * 2);
  for (let row = 0; row < ROWS; row++) {
    for (let column = 0; column < COLUMNS; column++) {
      const x = west + ((column + 0.5) / COLUMNS) * width;
      const z = north + ((row + 0.5) / ROWS) * length;
      values.set([clamp(-island.elevationAt(x, z), -0.6, 40), swellSize(x, z)], (row * COLUMNS + column) * 2);
    }
  }
  const halves = Uint16Array.from(values, THREE.DataUtils.toHalfFloat);
  const texture = new THREE.DataTexture(halves, COLUMNS, ROWS, THREE.RGFormat, THREE.HalfFloatType);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return { texture, area: new THREE.Vector4(west, north, width, length) };
}

export type WaterChart = ReturnType<typeof createWaterChart>;
