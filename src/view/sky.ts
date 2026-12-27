import * as THREE from 'three';
import { island } from '../cruise/island';
import { NOISE_GLSL, paint } from './glsl';

/** Late afternoon: the sun stands low in the south-west. */
const SUN_DIRECTION = new THREE.Vector3(-0.72, 0.42, 0.5).normalize();

/** What distant land fades into. */
export const HAZE = 0xd9e3e4;

/** GLSL giving the clear sky's colour in a direction. The sea reflects the same sky. */
export const SKY_GLSL = /* glsl */ `
  const vec3 SUN = vec3(${SUN_DIRECTION.toArray().map((n) => n.toFixed(5)).join(', ')});
  vec3 skyColour(vec3 direction) {
    float height = max(direction.y, 0.0);
    float towardsSun = max(dot(direction, SUN), 0.0);
    float sunSide = 0.5 + 0.5 * dot(normalize(direction.xz + 1e-5), normalize(SUN.xz));
    vec3 horizon = mix(${paint(0xd3e4ea)}, ${paint(0xffe3b8)}, sunSide * sunSide);
    vec3 colour = mix(horizon, ${paint(0x8fc4e2)}, smoothstep(0.0, 0.22, height));
    colour = mix(colour, ${paint(0x2f7cc0)}, smoothstep(0.12, 0.85, height));
    return colour + ${paint(0xffc27a)} * (0.35 * pow(towardsSun, 10.0));
  }
`;

const CLOUDS_GLSL = /* glsl */ `
  ${NOISE_GLSL}
  float cloudCover(vec2 p) {
    float shape = 0.55 * noise(p) + 0.28 * noise(p * 2.1 + 7.0) + 0.17 * noise(p * 4.7 + 3.0);
    return smoothstep(0.54, 0.74, shape);
  }
  vec3 withClouds(vec3 sky, vec3 direction) {
    if (direction.y < 0.015) return sky;
    vec2 p = direction.xz / (direction.y + 0.12) * vec2(0.9, 1.5) + 4.0;
    float cover = cloudCover(p);
    // Lit on the side that faces the sun.
    float lit = clamp(0.65 + 1.6 * (cover - cloudCover(p + normalize(SUN.xz) * 0.22)), 0.0, 1.0);
    vec3 cloud = mix(${paint(0xb9c3d4)}, ${paint(0xfff1da)}, lit);
    return mix(sky, cloud, cover * 0.85 * smoothstep(0.015, 0.14, direction.y));
  }
`;

/** Adds the sky and the light it casts. */
export function createSky(scene: THREE.Scene) {
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(4000, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec3 vDirection;
        void main() {
          vDirection = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vDirection;
        ${SKY_GLSL}
        ${CLOUDS_GLSL}
        void main() {
          vec3 direction = normalize(vDirection);
          vec3 colour = withClouds(skyColour(direction), direction);
          float disc = smoothstep(0.9990, 0.9995, dot(direction, SUN));
          gl_FragColor = vec4(mix(colour, vec3(1.0, 0.97, 0.86), disc), 1.0);
          #include <colorspace_fragment>
        }
      `,
    }),
  );
  dome.renderOrder = 1;

  const sun = new THREE.DirectionalLight(0xffdcab, 3.4);
  const { west, east, north, south } = island.bounds;
  const middle = new THREE.Vector3((west + east) / 2, 0, (north + south) / 2);
  sun.target.position.copy(middle);
  sun.position.copy(middle).addScaledVector(SUN_DIRECTION, 1500);
  // The land and the sun stand still, so its shadows are drawn once and then reused.
  sun.castShadow = true;
  const reach = { left: -1050, right: 1050, top: 480, bottom: -480, near: 200, far: 2800 };
  Object.assign(sun.shadow.camera, reach);
  sun.shadow.mapSize.set(4096, 2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 1.2;
  sun.shadow.autoUpdate = false;
  sun.shadow.needsUpdate = true;
  scene.add(dome, sun, sun.target, new THREE.HemisphereLight(0xbcd9f2, 0x9a8f6a, 1.35));

  return {
    update(camera: THREE.Vector3) {
      dome.position.copy(camera);
    },
  };
}
