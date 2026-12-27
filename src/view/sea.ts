import * as THREE from 'three';
import type { CruiseState } from '../cruise/cruise';
import { SKY_GLSL } from './sky';

const RADIUS = 3500;

/**
 * A disc of water whose rings are fine near the centre and coarse far away.
 * One huge flat sheet loses depth precision up close, and the water then covers the board.
 */
function createSurface() {
  const surface = new THREE.RingGeometry(0, 1, 96, 40).rotateX(-Math.PI / 2);
  const points = surface.getAttribute('position');
  for (let i = 0; i < points.count; i++) {
    const reach = Math.hypot(points.getX(i), points.getZ(i));
    const stretch = RADIUS * reach ** 3;
    points.setX(i, points.getX(i) * stretch);
    points.setZ(i, points.getZ(i) * stretch);
  }
  return surface;
}

/** Open water with ripples that travel with the wind. */
export function createSea(scene: THREE.Scene) {
  const uniforms = {
    uTime: { value: 0 },
    uDownwind: { value: new THREE.Vector2() },
  };
  const sea = new THREE.Mesh(
    createSurface(),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `
        varying vec3 vWorld;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          vWorld = world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec2 uDownwind;
        varying vec3 vWorld;
        ${SKY_GLSL}

        float hash(vec2 p) {
          p = fract(p * vec2(0.1031, 0.1030));
          p += dot(p, p.yx + 33.33);
          return fract((p.x + p.y) * p.x);
        }
        float noise(vec2 p) {
          vec2 cell = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(cell), hash(cell + vec2(1.0, 0.0)), f.x),
            mix(hash(cell + vec2(0.0, 1.0)), hash(cell + vec2(1.0, 1.0)), f.x),
            f.y);
        }
        // Coordinates along and across the wind: ripples are long across it.
        float ripples(vec2 p) {
          vec2 wind = vec2(dot(p, uDownwind), dot(p, vec2(-uDownwind.y, uDownwind.x)));
          float height = 0.50 * noise(wind * vec2(0.22, 0.09) - vec2(uTime * 0.45, 0.0));
          height += 0.26 * noise(wind * vec2(0.62, 0.30) - vec2(uTime * 0.90, 4.0));
          height += 0.11 * noise(wind * vec2(1.70, 0.90) - vec2(uTime * 1.70, 9.0));
          return height;
        }

        void main() {
          vec3 toCamera = cameraPosition - vWorld;
          float distance = length(toCamera);
          vec3 view = toCamera / distance;

          // Ripples smaller than a pixel would shimmer, so they fade with distance.
          float detail = 1.0 / (1.0 + distance * 0.012);
          float e = 0.12 + distance * 0.004;
          float h = ripples(vWorld.xz);
          vec2 slope = vec2(ripples(vWorld.xz + vec2(e, 0.0)) - h, ripples(vWorld.xz + vec2(0.0, e)) - h) / e;
          vec3 normal = normalize(vec3(-slope.x * detail, 1.0, -slope.y * detail));

          float facing = max(dot(normal, view), 0.0);
          float fresnel = 0.03 + 0.80 * pow(1.0 - facing, 5.0);
          vec3 reflected = reflect(-view, normal);
          reflected.y = abs(reflected.y);

          vec3 water = mix(vec3(0.005, 0.13, 0.25), vec3(0.02, 0.36, 0.43), smoothstep(0.25, 0.75, h));
          vec3 colour = mix(water, skyColour(reflected), fresnel);
          colour += vec3(1.0, 0.90, 0.70) * pow(max(dot(reflected, SUN), 0.0), 220.0) * 1.6 * detail;

          float haze = 1.0 - exp(-pow(distance / 1700.0, 1.6));
          colour = mix(colour, skyColour(vec3(-view.x, 0.0, -view.z)), haze);
          gl_FragColor = vec4(colour, 1.0);
          #include <colorspace_fragment>
        }
      `,
    }),
  );
  sea.frustumCulled = false;
  scene.add(sea);

  return {
    update(state: CruiseState, seconds: number) {
      uniforms.uTime.value += seconds;
      uniforms.uDownwind.value.set(-Math.sin(state.wind.from), Math.cos(state.wind.from));
      sea.position.set(state.position.x, 0, state.position.z);
    },
  };
}
