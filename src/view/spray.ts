import * as THREE from 'three';
import type { CruiseState } from '../cruise/cruise';
import type { Daylight } from './daylight';

const DROPS = 900;
const DROPS_PER_SECOND = 900;
/** One in this many is a wide, faint puff of mist and not a drop. */
const MIST_EVERY = 5;
const GRAVITY = 6;
/** Where the water breaks away from the board: this far behind its middle, and this far to each side. */
const BREAKS_FROM = -0.1;
const BREAKS_TO = 1.1;
const RAIL = 0.3;

const between = (low: number, high: number) => low + Math.random() * (high - low);

/** The water that flies off both sides of the board while it planes. */
export function createSpray(scene: THREE.Scene, daylight: Daylight) {
  const positions = new Float32Array(DROPS * 3).fill(-1);
  /** The height of the water each drop left, where it ends. */
  const waters = new Float32Array(DROPS);
  const velocities = new Float32Array(DROPS * 3);
  const sizes = new Float32Array(DROPS).map((_, i) => (i % MIST_EVERY ? between(0.02, 0.06) : between(0.25, 0.5)));
  const geometry = new THREE.BufferGeometry();
  const placed = new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', placed);
  const watersPlaced = new THREE.BufferAttribute(waters, 1).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('water', watersPlaced);
  geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
  const uniforms = { ...daylight.uniforms, uPixelsPerMetre: { value: 1 } };
  const drops = new THREE.Points(
    geometry,
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute float size;
        attribute float water;
        uniform float uPixelsPerMetre;
        varying float vShown;
        varying float vMist;
        void main() {
          vMist = smoothstep(0.1, 0.25, size);
          vec4 seen = modelViewMatrix * vec4(position, 1.0);
          // Drops fade as they fall back into the water, and rest hidden below it.
          vShown = smoothstep(0.0, 0.12, position.y - water);
          gl_PointSize = size * uPixelsPerMetre / -seen.z;
          // Drawn a little nearer, or the water would cut wide puffs off in a straight line.
          seen.z += size;
          gl_Position = projectionMatrix * seen;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uOnWhite;
        varying float vShown;
        varying float vMist;
        void main() {
          float round = 1.0 - smoothstep(mix(0.25, 0.0, vMist), 0.5, length(gl_PointCoord - 0.5));
          gl_FragColor = vec4(vec3(0.96, 0.99, 1.0) * uOnWhite, mix(0.85, 0.22, vMist) * round * vShown);
          #include <colorspace_fragment>
        }
      `,
    }),
  );
  // The size of a drop on screen depends on the picture's height and the camera's zoom.
  const drawn = new THREE.Vector2();
  drops.onBeforeRender = (renderer, _scene, camera) => {
    uniforms.uPixelsPerMetre.value = (renderer.getDrawingBufferSize(drawn).y / 2) * camera.projectionMatrix.elements[5]!;
  };
  drops.frustumCulled = false;
  scene.add(drops);

  let next = 0;
  let due = 0;

  /** Moves a drop along its arc, until it falls into the water. */
  function fly(drop: number, seconds: number) {
    const i = drop * 3;
    if (positions[i + 1]! < waters[drop]!) return;
    velocities[i + 1]! -= GRAVITY * seconds;
    for (let axis = 0; axis < 3; axis++) positions[i + axis]! += velocities[i + axis]! * seconds;
  }

  /** Throws one drop from a rail of the board, as if it had left `ago` seconds ago. */
  function throwDrop({ position, height, heading, speed }: CruiseState, ago: number) {
    const [forwardX, forwardZ] = [Math.sin(heading), -Math.cos(heading)];
    const side = Math.random() < 0.5 ? -1 : 1;
    const back = between(BREAKS_FROM, BREAKS_TO) + speed * ago;
    const outwards = side * between(0.6, 2.4);
    // The board drags the water along a little.
    const along = speed * between(0.15, 0.45);
    waters[next] = height;
    positions.set(
      [
        position.x - forwardX * back - forwardZ * side * RAIL,
        height + 0.06,
        position.z - forwardZ * back + forwardX * side * RAIL,
      ],
      next * 3,
    );
    velocities.set(
      [forwardX * along - forwardZ * outwards, between(1, 2.9), forwardZ * along + forwardX * outwards],
      next * 3,
    );
    fly(next, ago);
    next = (next + 1) % DROPS;
  }

  return {
    update(state: CruiseState, seconds: number) {
      for (let drop = 0; drop < DROPS; drop++) fly(drop, seconds);
      due = state.planing ? due + DROPS_PER_SECOND * seconds : 0;
      for (; due >= 1; due--) throwDrop(state, Math.random() * seconds);
      placed.needsUpdate = watersPlaced.needsUpdate = true;
    },
  };
}
