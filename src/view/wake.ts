import * as THREE from 'three';
import { smooth } from '../angles';
import type { CruiseState } from '../cruise/cruise';
import type { BoardDesign } from './boards';
import type { Daylight } from './daylight';
import { SWELL_GLSL, type DrawnSwell } from './drawnSwell';
import { FOAM_GLSL, type FoamUniforms } from './foam';
import { NOISE_GLSL } from './glsl';
import { RIG_SHADE_GLSL, type RigShadow } from './rigShadow';

const POINTS = 100;
const SPACING = 0.7;
/** The foam begins this far in front of the board's tail, hidden under it. */
const UNDER_TAIL = 0.2;
const FOAM_SECONDS = 9;
/** The rig can't sail this far in a frame, so it must have been put somewhere else. */
const JUMP = 5;

/** The foam trail the board leaves behind. The foam lies still in the water, and thins out until it is gone. */
export function createWake(
  scene: THREE.Scene,
  swell: DrawnSwell,
  daylight: Daylight,
  rigShadow: RigShadow,
  foam: FoamUniforms,
) {
  const trail: { x: number; z: number; sideX: number; sideZ: number; strength: number; age: number }[] = [];
  const positions = new Float32Array(POINTS * 6);
  const strengths = new Float32Array(POINTS * 2);
  const acrosses = new Float32Array(POINTS * 2).map((_, i) => (i % 2 ? 1 : -1));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('strength', new THREE.BufferAttribute(strengths, 1));
  geometry.setAttribute('across', new THREE.BufferAttribute(acrosses, 1));
  const indices: number[] = [];
  for (let i = 0; i < POINTS - 1; i++) {
    indices.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  geometry.setIndex(indices);
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      uniforms: { ...swell.uniforms, ...daylight.uniforms, ...rigShadow.uniforms, ...foam },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute float strength;
        attribute float across;
        varying float vStrength;
        varying float vAcross;
        varying vec3 vWorld;
        ${SWELL_GLSL}
        void main() {
          vStrength = strength;
          vAcross = across;
          // Further off the sea is drawn with wider triangles, which could cover the foam.
          float lift = 0.0015 * distance(position, cameraPosition);
          vWorld = position + vec3(0.0, swellAt(position.xz, 0.0).x + lift, 0.0);
          gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uLampShine;
        varying float vStrength;
        varying float vAcross;
        varying vec3 vWorld;
        ${RIG_SHADE_GLSL}
        ${NOISE_GLSL}
        ${FOAM_GLSL}
        void main() {
          // Patches of stronger and weaker foam, and sides that wander in and out.
          float patchy = noise(vWorld.xz * 0.9);
          float aside = abs(vAcross + 0.5 * (noise(vWorld.xz * 1.7 + 5.0) - 0.5));
          float cover = vStrength * (0.35 + 0.8 * patchy) * (1.0 - smoothstep(0.15, 0.85, aside));
          float white = foamAt(vWorld.xz, dFdx(vWorld.xz), dFdy(vWorld.xz), cover);
          gl_FragColor = vec4(foamColour(uLampShine * rigShade(vWorld)), white);
          #include <colorspace_fragment>
        }
      `,
    }),
  );
  mesh.frustumCulled = false;
  scene.add(mesh);

  return {
    update(state: CruiseState, { outline }: BoardDesign, seconds: number) {
      const stern = outline.tail - UNDER_TAIL;
      const halfStern = outline.halfWidth(stern);
      for (const point of trail) point.age += seconds;
      const forwardX = Math.sin(state.heading);
      const forwardZ = -Math.cos(state.heading);
      const head = {
        x: state.position.x - forwardX * stern,
        z: state.position.z - forwardZ * stern,
        sideX: -forwardZ,
        sideZ: forwardX,
        strength: smooth(state.speed / 9),
        age: 0,
      };
      if (trail[0] && Math.hypot(head.x - trail[0].x, head.z - trail[0].z) > JUMP) trail.length = 0;
      // trail[0] follows the board; the rest stay where they were left.
      trail[0] = head;
      const last = trail[1];
      if (!last || Math.hypot(head.x - last.x, head.z - last.z) >= SPACING) {
        trail.splice(1, 0, { ...head });
        trail.length = Math.min(trail.length, POINTS);
      }
      const sinceLast = Math.min(1, Math.hypot(head.x - trail[1]!.x, head.z - trail[1]!.z) / SPACING);
      for (let i = 0; i < POINTS; i++) {
        const point = trail[Math.min(i, trail.length - 1)]!;
        // Foam fades with time, and in any case before the trail's end.
        const age = Math.min(1, Math.max(point.age / FOAM_SECONDS, (i - 1 + sinceLast) / (POINTS - 2)));
        const width = halfStern + age * 1.3;
        positions.set(
          [
            point.x - point.sideX * width, 0.03, point.z - point.sideZ * width,
            point.x + point.sideX * width, 0.03, point.z + point.sideZ * width,
          ],
          i * 6,
        );
        strengths.fill(point.strength * (1 - age) ** 1.5, i * 2, i * 2 + 2);
      }
      for (const name of ['position', 'strength']) geometry.getAttribute(name).needsUpdate = true;
    },
  };
}
