import * as THREE from 'three';
import type { CruiseState } from '../cruise/cruise';
import type { Daylight } from './daylight';
import { SWELL_GLSL, type DrawnSwell } from './drawnSwell';
import { RIG_SHADE_GLSL, SHADED_FOAM, type RigShadow } from './rigShadow';

const POINTS = 70;
const SPACING = 0.6;
const STERN = 1;
const FOAM_SECONDS = 9;
/** The rig can't sail this far in a frame, so it must have been put somewhere else. */
const JUMP = 5;

/** The foam trail the board leaves behind. */
export function createWake(scene: THREE.Scene, swell: DrawnSwell, daylight: Daylight, rigShadow: RigShadow) {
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
      uniforms: { ...swell.uniforms, ...daylight.uniforms, ...rigShadow.uniforms },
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
          vWorld = position + vec3(0.0, swellAt(position.xz, 0.0).x, 0.0);
          gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uOnWhite;
        uniform float uLampShine;
        varying float vStrength;
        varying float vAcross;
        varying vec3 vWorld;
        ${RIG_SHADE_GLSL}
        void main() {
          float edge = (1.0 - smoothstep(0.7, 1.0, abs(vAcross)));
          float rails = 0.35 + 0.65 * smoothstep(0.2, 0.75, abs(vAcross));
          float bubbles = 0.75 + 0.25 * sin(vWorld.x * 9.0 + sin(vWorld.z * 7.0) * 2.0);
          float lit = 1.0 - ${SHADED_FOAM.toFixed(4)} * uLampShine * rigShade(vWorld);
          gl_FragColor = vec4(vec3(0.93, 0.98, 1.0) * uOnWhite * lit, edge * rails * bubbles * vStrength);
          #include <colorspace_fragment>
        }
      `,
    }),
  );
  mesh.frustumCulled = false;
  scene.add(mesh);

  return {
    update(state: CruiseState, seconds: number) {
      for (const point of trail) point.age += seconds;
      const forwardX = Math.sin(state.heading);
      const forwardZ = -Math.cos(state.heading);
      const head = {
        x: state.position.x - forwardX * STERN,
        z: state.position.z - forwardZ * STERN,
        sideX: -forwardZ,
        sideZ: forwardX,
        strength: Math.min(1, state.speed / 7) * 0.7,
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
      for (let i = 0; i < POINTS; i++) {
        const point = trail[Math.min(i, trail.length - 1)]!;
        // Foam fades with time, and in any case before the trail's end.
        const age = Math.min(1, Math.max(point.age / FOAM_SECONDS, i / (POINTS - 1)));
        const width = 0.14 + age * 0.95;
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
