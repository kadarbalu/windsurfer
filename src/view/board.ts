import * as THREE from 'three';
import type { Daylight } from './daylight';
import { NOISE_GLSL, NOISE_SLOPE_GLSL } from './glsl';
import { finish } from './gloss';

/** Paints each corner of a shape by where it is. */
function paintBy(shape: THREE.BufferGeometry, colourAt: (x: number, y: number, z: number) => THREE.Color) {
  const points = shape.getAttribute('position');
  const colours = new Float32Array(points.count * 3);
  for (let i = 0; i < points.count; i++) {
    colourAt(points.getX(i), points.getY(i), points.getZ(i)).toArray(colours, i * 3);
  }
  shape.setAttribute('color', new THREE.BufferAttribute(colours, 3));
}

const BOARD_LENGTH = 2.55;
const NOSE = -1.35;

/** Half the board's width at a distance from the nose, where 0 is the nose and 1 the tail. */
const halfWidth = (t: number) => 0.35 * Math.min(1, (t / 0.42) ** 0.55) * (1 - 0.42 * Math.max(0, (t - 0.5) / 0.5) ** 2);

/** Grit, which fades where it is finer than a pixel. `at` is in metres, and `pixel` is how many of them a pixel covers. */
const GRIT_GLSL = /* glsl */ `
  ${NOISE_GLSL}
  ${NOISE_SLOPE_GLSL}
  float pixelOnBoard() {
    return max(length(dFdx(vOnBoard.xz)), length(dFdy(vOnBoard.xz)));
  }
  // How much light the grit takes away, then how steeply it rises to the right and the back.
  vec3 grit(vec2 at, float pixel) {
    vec3 coarse = noiseAndSlope(at * 130.0) * (1.0 - smoothstep(0.3, 1.0, pixel * 130.0));
    vec3 fine = noiseAndSlope(at * 310.0) * (1.0 - smoothstep(0.3, 1.0, pixel * 310.0));
    return vec3(0.16 * coarse.x + 0.12 * fine.x, 0.12 * coarse.yz + 0.16 * fine.yz);
  }
`;
const GRIT_VARYINGS = /* glsl */ `
  varying vec3 vOnBoard;
  varying vec3 vRight;
  varying vec3 vBackwards;
`;
const GRIT_VERTEX = /* glsl */ `
  vOnBoard = position;
  vRight = (modelViewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz;
  vBackwards = (modelViewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz;
`;

/** The board, glossy except where one stands. */
export function createBoard(daylight: Daylight) {
  const lengthwise = 48;
  const around = 24;
  const positions: number[] = [];
  /** How far in from the rail each corner of the deck is, in metres. Below the rail it is negative. */
  const insides: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= lengthwise; i++) {
    const t = i / lengthwise;
    const width = Math.max(halfWidth(t), 0.002);
    const thickness = 0.055 * Math.min(1, (t / 0.2) ** 0.5) * (i === lengthwise ? 0.75 : 1) + 0.002;
    const lift = 0.2 * Math.max(0, 1 - t / 0.45) ** 2;
    for (let j = 0; j <= around; j++) {
      const angle = (j / around) * Math.PI * 2;
      // A soft-edged rectangle: flat deck and bottom, rounded rails.
      const square = (n: number) => Math.sign(n) * Math.abs(n) ** 0.45;
      positions.push(square(Math.cos(angle)) * width, square(Math.sin(angle)) * thickness + 0.045 + lift, NOSE + t * BOARD_LENGTH);
      insides.push(Math.sign(Math.sin(angle)) * (1 - Math.abs(square(Math.cos(angle)))) * width);
      if (i < lengthwise && j < around) {
        const at = i * (around + 1) + j;
        indices.push(at, at + 1, at + around + 1, at + 1, at + around + 2, at + around + 1);
      }
    }
  }
  // Close the tail, with corners of its own so that its edge stays sharp.
  const tail = (lengthwise + 1) * (around + 1);
  positions.push(...positions.slice(-3 * (around + 1)));
  // It is glossy all over.
  insides.push(...Array<number>(around + 1).fill(0));
  for (let j = 1; j < around - 1; j++) indices.push(tail, tail + j, tail + j + 1);
  const hull = new THREE.BufferGeometry();
  hull.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  hull.setIndex(indices);
  hull.setAttribute('aInside', new THREE.Float32BufferAttribute(insides, 1));
  hull.computeVertexNormals();
  // The skin closes along the right rail, where a gloss would show a crease.
  const normals = hull.getAttribute('normal');
  const [first, last] = [new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i <= lengthwise; i++) {
    const at = i * (around + 1);
    first.fromBufferAttribute(normals, at).add(last.fromBufferAttribute(normals, at + around)).normalize();
    for (const corner of [at, at + around]) normals.setXYZ(corner, first.x, first.y, first.z);
  }
  const cream = new THREE.Color(0xfff4de);
  const coral = new THREE.Color(0xf2583e);
  const teal = new THREE.Color(0x14708a);
  paintBy(hull, (_x, _y, z) => {
    const t = (z - NOSE) / BOARD_LENGTH;
    return t < 0.2 ? coral : t > 0.24 && t < 0.28 ? teal : cream;
  });
  const board = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.14, side: THREE.DoubleSide });
  finish(skin, daylight, {
    varyings: `varying float vInside;\n${GRIT_VARYINGS}`,
    functions: GRIT_GLSL,
    attributes: 'attribute float aInside;',
    vertex: `vInside = aInside;\n${GRIT_VERTEX}`,
    surface: /* glsl */ `
      // Rough from in front of the mast to the tail, up to 5 centimetres from the rail.
      float rough = smoothstep(0.05, 0.056, vInside) * smoothstep(-0.62, -0.61, vOnBoard.z) * (1.0 - smoothstep(1.1, 1.11, vOnBoard.z));
      float pixel = pixelOnBoard();
      if (rough > 0.0) {
        vec3 grains = rough * grit(vOnBoard.xz, pixel);
        diffuseColor.rgb *= 1.0 - 0.06 * rough - grains.x;
        normal = normalize(normal - grains.y * vRight - grains.z * vBackwards);
        roughnessFactor = mix(roughnessFactor, 0.95, rough);
        gloss *= 1.0 - rough;
      }`,
    gloss: 2.4,
  });
  board.add(new THREE.Mesh(hull, skin));

  const foam = new THREE.MeshStandardMaterial({ color: 0xcfe0dc, roughness: 1 });
  finish(foam, daylight, {
    varyings: GRIT_VARYINGS,
    functions: GRIT_GLSL,
    vertex: GRIT_VERTEX,
    surface: /* glsl */ `
      vec3 grains = grit(vOnBoard.xz, pixelOnBoard());
      // Grooves that cross in diamonds, one every 4 centimetres across the board.
      vec2 across = vec2(vOnBoard.x + 0.6 * vOnBoard.z, vOnBoard.x - 0.6 * vOnBoard.z) / 0.04;
      vec2 fromGroove = abs(fract(across) - 0.5);
      vec2 soft = fwidth(across);
      vec2 groove = (1.0 - smoothstep(vec2(0.07), 0.11 + soft, fromGroove)) * min(vec2(1.0), 0.18 / soft);
      diffuseColor.rgb *= 1.0 - grains.x - 0.3 * max(groove.x, groove.y);
      normal = normalize(normal - grains.y * vRight - grains.z * vBackwards);`,
    gloss: 0,
  });
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.012, 1.05), foam);
  grip.position.set(0, 0.103, 0.42);
  board.add(grip);
  const strap = new THREE.TorusGeometry(0.085, 0.017, 8, 14, Math.PI);
  const strapMaterial = new THREE.MeshStandardMaterial({ color: 0x1d3550, roughness: 0.9 });
  for (const [x, z] of [[-0.17, 0.3], [0.17, 0.3], [-0.14, 0.8], [0.14, 0.8]] as const) {
    const footStrap = new THREE.Mesh(strap, strapMaterial);
    footStrap.position.set(x, 0.1, z);
    footStrap.rotation.y = Math.PI / 2;
    board.add(footStrap);
  }
  const fin = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.35, 4), strapMaterial);
  fin.scale.x = 0.15;
  fin.position.set(0, -0.15, 1.02);
  fin.rotation.x = Math.PI;
  board.add(fin);
  return { board, fin };
}

