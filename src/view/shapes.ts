import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Random numbers from 0 to 1 that come out the same on every visit. */
export function createRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** A lump with an uneven surface, for foliage and rocks. It is centred on the origin, about 1 across each way. */
export function createLump(random: () => number, unevenness: number, detail = 1) {
  const lump = new THREE.IcosahedronGeometry(1, detail);
  const points = lump.getAttribute('position');
  // Corners shared by several faces have to move together.
  const moved = new Map<string, number>();
  for (let i = 0; i < points.count; i++) {
    const key = [points.getX(i), points.getY(i), points.getZ(i)].map((n) => n.toFixed(3)).join();
    const scale = moved.get(key) ?? 1 + (random() - 0.5) * 2 * unevenness;
    moved.set(key, scale);
    points.setXYZ(i, points.getX(i) * scale, points.getY(i) * scale, points.getZ(i) * scale);
  }
  return lump;
}

/** Colours a shape from bottom to top. */
export function shade(shape: THREE.BufferGeometry, bottom: number, top: number) {
  shape.computeBoundingBox();
  const { min, max } = shape.boundingBox!;
  const points = shape.getAttribute('position');
  const low = new THREE.Color(bottom);
  const high = new THREE.Color(top);
  const colour = new THREE.Color();
  const colours = new Float32Array(points.count * 3);
  for (let i = 0; i < points.count; i++) {
    colour.lerpColors(low, high, (points.getY(i) - min.y) / (max.y - min.y || 1)).toArray(colours, i * 3);
  }
  shape.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return shape;
}

/** Joins coloured shapes into one with flat faces. */
export function join(...shapes: THREE.BufferGeometry[]) {
  const plain = shapes.map((shape) => {
    const loose = shape.index ? shape.toNonIndexed() : shape;
    loose.deleteAttribute('uv');
    return loose;
  });
  const joined = mergeGeometries(plain);
  joined.computeVertexNormals();
  return joined;
}
