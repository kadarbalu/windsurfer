import * as THREE from 'three';
import { clamp } from '../angles';
import { island } from '../cruise/island';
import { swellSize } from '../cruise/swell';
import { PREVAILING_WIND } from '../cruise/wind';

const MARGIN = 320;
const COLUMNS = 512;
const ROWS = 256;
/** Metres from one of its values to the next, at most. */
const CELL = 6;
/** Foam along the shore ends this many metres from land. */
export const SHORE_FOAM_REACH = 13;
/** The shore feels the swell from this many metres upwind, before the shallows calm it. */
const SWELL_COMES_FROM = 75;

/**
 * The water around the island as a texture, for shaders: its depth, the size of its swell, the metres to the nearest
 * land, and the size of the swell a little upwind, which is what breaks against a shore. The last is there only near land.
 * Outside it the water is deep, and the swell is as at the chart's edge.
 */
export function createWaterChart() {
  const west = island.bounds.west - MARGIN;
  const north = island.bounds.north - MARGIN;
  const width = island.bounds.east + MARGIN - west;
  const length = island.bounds.south + MARGIN - north;
  const values = new Float32Array(COLUMNS * ROWS * 4);
  const upwindX = Math.sin(PREVAILING_WIND.from) * SWELL_COMES_FROM;
  const upwindZ = -Math.cos(PREVAILING_WIND.from) * SWELL_COMES_FROM;
  for (let row = 0; row < ROWS; row++) {
    for (let column = 0; column < COLUMNS; column++) {
      const x = west + ((column + 0.5) / COLUMNS) * width;
      const z = north + ((row + 0.5) / ROWS) * length;
      const offshore = clamp(island.nearestLand(x, z).distance, -20, 100);
      const breaking = offshore < SHORE_FOAM_REACH + 2 * CELL ? swellSize(x + upwindX, z + upwindZ) : 0;
      values.set(
        [clamp(-island.elevationAt(x, z), -0.6, 40), swellSize(x, z), offshore, breaking],
        (row * COLUMNS + column) * 4,
      );
    }
  }
  const halves = Uint16Array.from(values, THREE.DataUtils.toHalfFloat);
  const texture = new THREE.DataTexture(halves, COLUMNS, ROWS, THREE.RGBAFormat, THREE.HalfFloatType);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return { texture, area: new THREE.Vector4(west, north, width, length) };
}

export type WaterChart = ReturnType<typeof createWaterChart>;
