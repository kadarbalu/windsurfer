import * as THREE from 'three';

type Cloth = THREE.MeshStandardMaterial;

/** Half the depth and half the width at levels from the hips, at 0, to the base of the neck, at 1. */
const OUTLINE = [
  { level: -0.1, depth: 0.01, width: 0.01 },
  { level: -0.07, depth: 0.08, width: 0.11 },
  { level: 0.05, depth: 0.108, width: 0.137 },
  { level: 0.3, depth: 0.095, width: 0.124 },
  { level: 0.55, depth: 0.108, width: 0.148 },
  { level: 0.8, depth: 0.116, width: 0.176 },
  { level: 0.93, depth: 0.1, width: 0.174 },
  { level: 1.02, depth: 0.076, width: 0.13 },
  { level: 1.1, depth: 0.045, width: 0.052 },
  { level: 1.12, depth: 0.01, width: 0.01 },
] as const;

/** The harness sits between these levels. */
const WAIST = 0.08;
const RIBS = 0.3;
/** What the body wears from the hips up, each up to the level given. */
const CLOTHES = [
  { top: WAIST, wears: 'shorts' },
  { top: RIBS, wears: 'harness' },
  { top: 0.66, wears: 'shirt' },
  { top: 0.74, wears: 'stripe' },
  { top: 1.12, wears: 'shirt' },
] as const;

const BOTTOM = OUTLINE[0].level;
const ROW = 0.02;
const AROUND = 32;
const HARNESS_PADDING = 0.007;
/** How far the shirt moves in and out, in metres, in the water and more while planing. */
const RIPPLE = 0.004;
const PLANING_RIPPLE = 0.006;

function sizeAt(level: number) {
  const next = Math.max(1, OUTLINE.findIndex((ring) => ring.level >= level - 1e-6));
  const [below, above] = [OUTLINE[next - 1]!, OUTLINE[next]!];
  const t = THREE.MathUtils.smoothstep(level, below.level, above.level);
  const padding = level > WAIST + ROW / 2 && level < RIBS - ROW / 2 ? HARNESS_PADDING : 0;
  return {
    depth: THREE.MathUtils.lerp(below.depth, above.depth, t) + padding,
    width: THREE.MathUtils.lerp(below.width, above.width, t) + padding,
  };
}

/** One closed shape. Rows fall on the edges of the clothes, so the colours meet in clean lines. */
function createShape() {
  const rows = Math.round((OUTLINE.at(-1)!.level - BOTTOM) / ROW);
  const positions: number[] = [];
  const indices: number[] = [];
  const shape = new THREE.BufferGeometry();
  for (let row = 0; row <= rows; row++) {
    const level = BOTTOM + row * ROW;
    const { depth, width } = sizeAt(level);
    for (let i = 0; i < AROUND; i++) {
      const angle = (i / AROUND) * Math.PI * 2;
      // A little squarer than an ellipse.
      const square = (n: number) => Math.sign(n) * Math.abs(n) ** 0.85;
      positions.push(square(Math.cos(angle)) * depth, level, square(Math.sin(angle)) * width);
      if (row === rows) continue;
      const [at, beside] = [row * AROUND + i, row * AROUND + ((i + 1) % AROUND)];
      indices.push(at, at + AROUND, beside, beside, at + AROUND, beside + AROUND);
    }
  }
  let start = 0;
  CLOTHES.forEach(({ top }, i) => {
    const end = Math.round((top - BOTTOM) / ROW) * AROUND * 6;
    shape.addGroup(start, end - start, i);
    start = end;
  });
  shape.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  shape.setIndex(indices);
  shape.computeVertexNormals();
  return shape;
}

/** The body from the hips to the neck in one smooth shape. Its shirt and stripe are made to ripple in the wind. */
export function createTorso(cloths: Readonly<Record<'shorts' | 'harness' | 'shirt' | 'stripe', Cloth>>) {
  const folds = { uTime: { value: 0 }, uRipple: { value: RIPPLE } };
  for (const cloth of [cloths.shirt, cloths.stripe]) {
    cloth.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, folds);
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          /* glsl */ `#include <common>
          uniform float uTime;
          uniform float uRipple;`,
        )
        // Slanting folds that run up the back. They lie still at the harness and the shoulders.
        .replace(
          '#include <beginnormal_vertex>',
          /* glsl */ `#include <beginnormal_vertex>
          float loose = uRipple * smoothstep(${RIBS.toFixed(2)}, 0.42, position.y) * (1.0 - smoothstep(0.78, 0.94, position.y));
          float fold = position.y * 20.0 + 42.0 * position.z - uTime * 9.0;
          objectNormal -= loose * cos(fold) * vec3(0.0, 20.0, 42.0);`,
        )
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `#include <begin_vertex>
          transformed += normal * loose * sin(fold);`,
        );
    };
  }
  const body = new THREE.Mesh(
    createShape(),
    CLOTHES.map(({ wears }) => cloths[wears]),
  );

  const up = new THREE.Vector3();
  const across = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const turned = new THREE.Matrix4();
  return {
    body,
    /** Reaches from the hips to the base of the neck, with the shoulders in line with `shoulders`. */
    stretch(hips: THREE.Vector3, neck: THREE.Vector3, shoulders: THREE.Vector3) {
      up.subVectors(neck, hips);
      const length = up.length();
      up.divideScalar(length);
      across.copy(shoulders).addScaledVector(up, -up.dot(shoulders)).normalize();
      turned.makeBasis(forward.crossVectors(up, across), up, across);
      body.position.copy(hips);
      body.quaternion.setFromRotationMatrix(turned);
      body.scale.y = length;
    },
    /** `lift` is how far the board is up and planing, from 0 to 1. */
    ripple(time: number, lift: number) {
      folds.uTime.value = time;
      folds.uRipple.value = RIPPLE + PLANING_RIPPLE * lift;
    },
  };
}
