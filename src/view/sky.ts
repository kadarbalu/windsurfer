import * as THREE from 'three';
import { clamp, smooth } from '../angles';
import { island } from '../cruise/island';
import type { Daylight } from './daylight';
import type { Richness } from './richness';
import { NOISE_GLSL, paint } from './glsl';

/** Shadows cost a lot to draw, so they are drawn again only after this long at most, in seconds. A slower computer waits longer. */
const LONGEST_SHADOW_PAUSE = 2;
const SHORTEST_SHADOW_PAUSE = 0.4;
/** How long the land's shadows can wait: long shadows from a low sun or moon move faster, and would jump. */
const shadowPause = (lampHeight: number) =>
  clamp(LONGEST_SHADOW_PAUSE * (lampHeight / 0.4) ** 2, SHORTEST_SHADOW_PAUSE, LONGEST_SHADOW_PAUSE);

/** GLSL giving the clear sky's colour in a direction. The sea reflects the same sky. It needs the daylight's uniforms. */
export const SKY_GLSL = /* glsl */ `
  uniform vec3 uSun;
  uniform vec3 uMoon;
  uniform vec3 uLamp;
  uniform float uLampShine;
  uniform vec3 uHorizon;
  uniform vec3 uSunnyHorizon;
  uniform vec3 uLowSky;
  uniform vec3 uHighSky;
  uniform vec3 uGlow;
  uniform float uStars;
  vec3 skyColour(vec3 direction) {
    float height = max(direction.y, 0.0);
    float towardsSun = max(dot(direction, uSun), 0.0);
    float towardsMoon = max(dot(direction, uMoon), 0.0);
    float sunSide = 0.5 + 0.5 * dot(normalize(direction.xz + 1e-5), normalize(uSun.xz));
    vec3 horizon = mix(uHorizon, uSunnyHorizon, sunSide * sunSide);
    vec3 colour = mix(horizon, uLowSky, smoothstep(0.0, 0.22, height));
    colour = mix(colour, uHighSky, smoothstep(0.12, 0.85, height));
    colour += uGlow * pow(towardsSun, 10.0);
    return colour + ${paint(0x9ab8ee)} * (uStars * (0.16 * pow(towardsMoon, 24.0) + 0.3 * pow(towardsMoon, 400.0)));
  }
`;

const CLOUDS_GLSL = /* glsl */ `
  uniform vec3 uLitCloud;
  uniform vec3 uShadedCloud;
  ${NOISE_GLSL}
  float cloudCover(vec2 p) {
    float shape = 0.55 * noise(p) + 0.28 * noise(p * 2.1 + 7.0) + 0.17 * noise(p * 4.7 + 3.0);
    return smoothstep(0.54, 0.74, shape);
  }
  vec3 withClouds(vec3 sky, vec3 direction) {
    if (direction.y < 0.015) return sky;
    vec2 p = direction.xz / (direction.y + 0.12) * vec2(0.9, 1.5) + 4.0;
    float cover = cloudCover(p);
    // Lit on the side that faces the sun or moon.
    float lit = clamp(0.65 + 1.6 * uLampShine * (cover - cloudCover(p + normalize(uLamp.xz) * 0.22)), 0.0, 1.0);
    vec3 cloud = mix(uShadedCloud, uLitCloud, lit);
    return mix(sky, cloud, cover * 0.85 * smoothstep(0.015, 0.14, direction.y));
  }
`;

const STARS_GLSL = /* glsl */ `
  vec3 scattered(vec3 cell) {
    return fract(sin(vec3(
      dot(cell, vec3(127.1, 311.7, 74.7)), dot(cell, vec3(269.5, 183.3, 246.1)), dot(cell, vec3(113.5, 271.9, 124.6))
    )) * 43758.5453);
  }
  // At most one star in each small block of space around the viewer.
  float starlight(vec3 direction) {
    vec3 p = direction * 55.0;
    vec3 random = scattered(floor(p));
    float size = 0.09 + 0.13 * random.y * random.y;
    vec3 middle = 0.3 + 0.4 * random;
    float star = 1.0 - smoothstep(size * 0.3, size, length(fract(p) - middle));
    return star * step(0.86, random.z) * smoothstep(0.02, 0.3, direction.y);
  }
  vec3 withMoon(vec3 sky, vec3 direction) {
    float away = length(direction - uMoon);
    if (away > 0.04) return sky;
    float marks = noise(direction.xy * 90.0 + direction.z * 60.0);
    vec3 face = mix(${paint(0xc3cfe2)}, ${paint(0xfdfbf0)}, smoothstep(0.25, 0.7, marks));
    // In a bright sky it is only a pale disc.
    face = mix(vec3(1.0), face, uStars);
    return mix(sky, face, (1.0 - smoothstep(0.030, 0.0325, away)) * mix(0.3, 1.0, uStars));
  }
`;

/** Adds the sky and the light it casts. */
export function createSky(scene: THREE.Scene, daylight: Daylight) {
  // Distant land fades into the horizon's haze.
  const haze = new THREE.Fog(daylight.tones.haze, 400, 5000);
  haze.color = daylight.tones.haze;
  scene.fog = haze;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(4000, 32, 16),
    new THREE.ShaderMaterial({
      uniforms: daylight.uniforms,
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
        ${STARS_GLSL}
        void main() {
          vec3 direction = normalize(vDirection);
          vec3 colour = skyColour(direction);
          if (uStars > 0.0) colour += uStars * starlight(direction);
          colour = withClouds(withMoon(colour, direction), direction);
          float disc = smoothstep(0.9990, 0.9995, dot(direction, uSun));
          // A low sun is a deeper orange.
          vec3 sun = mix(vec3(1.0, 0.72, 0.42), vec3(1.0, 0.97, 0.86), smoothstep(0.0, 0.3, uSun.y));
          gl_FragColor = vec4(mix(colour, sun, disc), 1.0);
          #include <colorspace_fragment>
        }
      `,
    }),
  );
  dome.renderOrder = 1;

  /** The sun by day and the moon by night. */
  const beam = new THREE.DirectionalLight();
  beam.color = daylight.tones.beam;
  const soft = new THREE.HemisphereLight();
  soft.color = daylight.tones.fromSky;
  soft.groundColor = daylight.tones.fromGround;
  const { west, east, north, south } = island.bounds;
  const middle = new THREE.Vector3((west + east) / 2, 0, (north + south) / 2);
  beam.target.position.copy(middle);
  beam.castShadow = true;
  const reach = { left: -1050, right: 1050, top: 480, bottom: -480, near: 200, far: 2800 };
  Object.assign(beam.shadow.camera, reach);
  beam.shadow.mapSize.set(4096, 2048);
  beam.shadow.bias = -0.0006;
  beam.shadow.normalBias = 1.2;
  beam.shadow.autoUpdate = false;
  scene.add(dome, beam, beam.target, soft);

  let shadowsAge = Infinity;
  /** How many times longer the shadows wait on a slower computer. */
  let shadowPauses = 1;

  return {
    setRichness(richness: Richness) {
      ({ shadowPauses } = richness);
    },
    update(camera: THREE.Vector3, seconds: number) {
      dome.position.copy(camera);
      beam.position.copy(middle).addScaledVector(daylight.lamp, 1500);
      beam.intensity = daylight.beamStrength;
      soft.intensity = daylight.softStrength;
      // The shadows of a low sun or moon are faint, as the sky lights them from every side.
      beam.shadow.intensity = 0.45 + 0.55 * smooth(daylight.lamp.y / 0.3);
      shadowsAge += seconds;
      if (shadowsAge > shadowPause(daylight.lamp.y) * shadowPauses) {
        beam.shadow.needsUpdate = true;
        shadowsAge = 0;
      }
    },
  };
}
