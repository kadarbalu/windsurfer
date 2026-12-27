import * as THREE from 'three';
import type { Daylight } from './daylight';

const GRAVITY = 6;

export const between = (low: number, high: number) => low + Math.random() * (high - low);

/** One drop as it leaves the water. */
export interface Drop {
  readonly position: THREE.Vector3Like;
  /** Metres per second. */
  readonly velocity: THREE.Vector3Like;
  /** The height of the water it leaves, where it ends. */
  readonly water: number;
}

/**
 * Water in the air, `count` drops at most: a new drop takes the place of the oldest.
 * One in `mistEvery` is a wide, faint puff of mist and not a drop.
 */
export function createDrops(scene: THREE.Scene, daylight: Daylight, count: number, mistEvery: number) {
  const positions = new Float32Array(count * 3).fill(-1);
  /** The height of the water each drop left, where it ends. */
  const waters = new Float32Array(count);
  const velocities = new Float32Array(count * 3);
  const sizes = new Float32Array(count).map((_, i) => (i % mistEvery ? between(0.02, 0.06) : between(0.25, 0.5)));
  const geometry = new THREE.BufferGeometry();
  const placed = new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', placed);
  const watersPlaced = new THREE.BufferAttribute(waters, 1).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('water', watersPlaced);
  geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
  const uniforms = { ...daylight.uniforms, uPixelsPerMetre: { value: 1 } };
  const drawnDrops = new THREE.Points(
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
  drawnDrops.onBeforeRender = (renderer, _scene, camera) => {
    uniforms.uPixelsPerMetre.value = (renderer.getDrawingBufferSize(drawn).y / 2) * camera.projectionMatrix.elements[5]!;
  };
  drawnDrops.frustumCulled = false;
  scene.add(drawnDrops);

  let next = 0;

  /** Moves a drop along its arc, until it falls into the water. */
  function fly(drop: number, seconds: number) {
    const i = drop * 3;
    if (positions[i + 1]! < waters[drop]!) return;
    velocities[i + 1]! -= GRAVITY * seconds;
    for (let axis = 0; axis < 3; axis++) positions[i + axis]! += velocities[i + axis]! * seconds;
  }

  return {
    /** Throws one drop, as if it had left `ago` seconds ago. */
    throwDrop({ position, velocity, water }: Drop, ago = 0) {
      waters[next] = water;
      positions.set([position.x, position.y, position.z], next * 3);
      velocities.set([velocity.x, velocity.y, velocity.z], next * 3);
      fly(next, ago);
      next = (next + 1) % count;
    },
    update(seconds: number) {
      for (let drop = 0; drop < count; drop++) fly(drop, seconds);
      placed.needsUpdate = watersPlaced.needsUpdate = true;
    },
  };
}
