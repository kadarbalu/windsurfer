import * as THREE from 'three';
import { clamp } from '../angles';
import { island } from '../cruise/island';

const MARGIN = 320;
const COLUMNS = 512;
const ROWS = 256;

/** The island definition's water depths as a texture, for shaders. Outside it the water is deep. */
export function createDepthChart() {
  const west = island.bounds.west - MARGIN;
  const north = island.bounds.north - MARGIN;
  const width = island.bounds.east + MARGIN - west;
  const length = island.bounds.south + MARGIN - north;
  const depths = new Float32Array(COLUMNS * ROWS);
  for (let row = 0; row < ROWS; row++) {
    for (let column = 0; column < COLUMNS; column++) {
      const x = west + ((column + 0.5) / COLUMNS) * width;
      const z = north + ((row + 0.5) / ROWS) * length;
      depths[row * COLUMNS + column] = clamp(-island.elevationAt(x, z), -0.6, 40);
    }
  }
  const halves = Uint16Array.from(depths, THREE.DataUtils.toHalfFloat);
  const texture = new THREE.DataTexture(halves, COLUMNS, ROWS, THREE.RedFormat, THREE.HalfFloatType);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return { texture, area: new THREE.Vector4(west, north, width, length) };
}
