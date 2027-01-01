import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** A lump with an uneven surface, for foliage and rocks. It is centred on the origin, about 2 across. */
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

/** Colours a shape from bottom to top, or all in one colour. */
export function shade(shape: THREE.BufferGeometry, bottom: number, top = bottom) {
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

/** A surface between two lines with equally many points. Run eastwards from an upper to a lower line, it faces south. */
export function createRibbon(upper: readonly THREE.Vector3Like[], lower: readonly THREE.Vector3Like[]) {
  const corners: THREE.Vector3Like[] = [];
  for (let i = 0; i + 1 < upper.length; i++) {
    corners.push(upper[i]!, lower[i]!, lower[i + 1]!, upper[i]!, lower[i + 1]!, upper[i + 1]!);
  }
  const ribbon = new THREE.BufferGeometry();
  const points = corners.flatMap(({ x, y, z }) => [x, y, z]);
  ribbon.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  ribbon.computeVertexNormals();
  return ribbon;
}

/** Everything painted with its own flat colours shares this, except for what is wet at the water. */
export const PAINTED = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 });

/** One mesh of many painted shapes, casting and catching shadows. */
export function createPainted(shapes: THREE.BufferGeometry[], material = PAINTED) {
  const mesh = new THREE.Mesh(join(...shapes), material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
