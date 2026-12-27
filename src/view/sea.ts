import * as THREE from 'three';
import type { CruiseState } from '../cruise/cruise';
import { PREVAILING_WIND } from '../cruise/wind';
import type { Daylight } from './daylight';
import { SWELL_GLSL, type DrawnSwell } from './drawnSwell';
import { NOISE_GLSL, paint } from './glsl';
import { SKY_GLSL } from './sky';

const RADIUS = 3500;
const RINGS = 110;
const SPOKES = 128;
/** Rings lie closest together within about this many metres of the middle. */
const FINE_REACH = 3;

/**
 * A disc of water whose rings are fine near the centre and coarse far away.
 * One huge flat sheet loses depth precision up close, and the water then covers the board.
 */
function createSurface() {
  const surface = new THREE.RingGeometry(0, 1, SPOKES, RINGS).rotateX(-Math.PI / 2);
  const points = surface.getAttribute('position');
  for (let i = 0; i < points.count; i++) {
    const reach = Math.hypot(points.getX(i), points.getZ(i));
    // The gap between rings grows evenly with distance, so near the rig the swell is drawn exactly.
    const radius = FINE_REACH * ((RADIUS / FINE_REACH + 1) ** reach - 1);
    const stretch = reach > 0 ? radius / reach : 0;
    points.setX(i, points.getX(i) * stretch);
    points.setZ(i, points.getZ(i) * stretch);
  }
  return surface;
}

/** Water coloured by its depth, with swell and ripples that travel with the wind and foam where it meets land. */
export function createSea(scene: THREE.Scene, swell: DrawnSwell, daylight: Daylight) {
  const uniforms = {
    ...swell.uniforms,
    ...daylight.uniforms,
    uMiddle: { value: new THREE.Vector2() },
    uTime: { value: 0 },
    // The ripples keep to the prevailing wind. Turning them with each shift would drag the whole pattern sideways.
    uDownwind: {
      value: new THREE.Vector2(-Math.sin(PREVAILING_WIND.from), Math.cos(PREVAILING_WIND.from)),
    },
    uRoughness: { value: 1 },
  };
  const sea = new THREE.Mesh(
    createSurface(),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `
        uniform vec2 uMiddle;
        varying vec3 vWorld;
        ${SWELL_GLSL}
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          // Far out the rings are too wide apart for the shorter waves.
          world.y += swellAt(world.xz, 0.12 * length(world.xz - uMiddle)).x;
          vWorld = world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec2 uDownwind;
        uniform float uRoughness;
        uniform vec3 uGlint;
        uniform vec3 uOnWater;
        uniform vec3 uOnWhite;
        varying vec3 vWorld;
        ${SKY_GLSL}

        ${NOISE_GLSL}
        ${SWELL_GLSL}

        float depthAt(vec2 p) {
          vec2 onChart = (p - uChartArea.xy) / uChartArea.zw;
          float outside = max(max(-onChart.x, onChart.x - 1.0), max(-onChart.y, onChart.y - 1.0));
          return mix(waterAt(p).x, 40.0, smoothstep(0.0, 0.03, outside));
        }
        vec3 waterColour(float depth) {
          vec3 colour = mix(${paint(0xe4d6a8)}, ${paint(0x9fe3d2)}, smoothstep(0.0, 0.9, depth));
          colour = mix(colour, ${paint(0x35c2c0)}, smoothstep(0.5, 3.2, depth));
          colour = mix(colour, ${paint(0x118fae)}, smoothstep(2.6, 9.0, depth));
          return mix(colour, ${paint(0x0a4f86)}, smoothstep(7.0, 32.0, depth));
        }
        // Bright lines of sunlight dancing on a shallow bed.
        float sunLines(vec2 p) {
          p += 0.8 * vec2(noise(p * 0.7 + uTime * 0.25), noise(p * 0.7 + 9.0 - uTime * 0.22));
          float a = abs(noise(p * 0.9 + uTime * 0.12) - 0.5);
          float b = abs(noise(p * 1.3 - uTime * 0.15 + 5.0) - 0.5);
          return (1.0 - smoothstep(0.0, 0.09, a)) * 0.6 + (1.0 - smoothstep(0.0, 0.08, b)) * 0.4;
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
          float detail = uRoughness / (1.0 + distance * 0.012);
          float e = 0.12 + distance * 0.004;
          float h = ripples(vWorld.xz);
          vec2 slope = vec2(ripples(vWorld.xz + vec2(e, 0.0)) - h, ripples(vWorld.xz + vec2(0.0, e)) - h) / e;
          vec3 swell = swellAt(vWorld.xz, distance * 0.02);
          slope = slope * detail + swell.yz;
          vec3 normal = normalize(vec3(-slope.x, 1.0, -slope.y));

          float facing = max(dot(normal, view), 0.0);
          float fresnel = 0.03 + 0.80 * pow(1.0 - facing, 5.0);
          vec3 reflected = reflect(-view, normal);
          reflected.y = abs(reflected.y);

          float depth = max(depthAt(vWorld.xz), 0.0);
          vec3 water = waterColour(depth + (h - 0.45) * min(depth, 6.0) * 0.5);
          water *= 0.86 + 0.28 * h;
          // Light shines through the crests, and the troughs are darker.
          water = mix(water, ${paint(0x2f9fb8)}, 0.55 * smoothstep(0.1, 0.8, swell.x));
          water *= 1.0 + 0.35 * min(swell.x, 0.0);
          float shallow = (1.0 - smoothstep(0.4, 5.0, depth)) * (1.0 - smoothstep(20.0, 90.0, distance));
          if (shallow > 0.0) water += ${paint(0xfff0c0)} * (0.22 * shallow * uLampShine * sunLines(vWorld.xz * 1.5));
          water *= uOnWater;

          // Still, clear shallows mirror less sky than open water.
          vec3 colour = mix(water, skyColour(reflected), fresnel * mix(0.55, 1.0, smoothstep(0.0, 4.0, depth)));
          float glint = pow(max(dot(reflected, uLamp), 0.0), 160.0);
          colour += uGlint * (uLampShine * glint * 1.5 * mix(detail, 1.0, 0.25));

          // Waves wash up the shore: a line at the edge and one rolling in behind it.
          float ragged = noise(vWorld.xz * 0.55) * 0.6 + noise(vWorld.xz * 2.3 + uTime * 0.2) * 0.4;
          float wash = 0.16 + 0.10 * sin(uTime * 0.7 + noise(vWorld.xz * 0.03) * 12.0);
          float roll = fract(depth * 1.1 + uTime * 0.09 + noise(vWorld.xz * 0.04) * 1.5);
          float foam = (1.0 - smoothstep(wash * 0.4, wash, depth + (ragged - 0.5) * 0.2));
          foam += 0.55 * smoothstep(0.86, 0.97, roll + (ragged - 0.5) * 0.25) * (1.0 - smoothstep(0.3, 1.3, depth));
          colour = mix(colour, ${paint(0xfffaf0)} * uOnWhite, clamp(foam, 0.0, 1.0) * 0.9);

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
      // Gusts roughen the water.
      uniforms.uRoughness.value = (state.wind.speed / PREVAILING_WIND.speed) ** 2;
      sea.position.set(state.position.x, 0, state.position.z);
      uniforms.uMiddle.value.set(state.position.x, state.position.z);
    },
  };
}
