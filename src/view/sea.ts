import * as THREE from 'three';
import { clamp } from '../angles';
import type { CruiseState } from '../cruise/cruise';
import { PREVAILING_WIND, STRONGEST_GUST } from '../cruise/wind';
import type { Daylight } from './daylight';
import { SWELL_GLSL, type DrawnSwell } from './drawnSwell';
import { FOAM_GLSL, type FoamUniforms } from './foam';
import { NOISE_GLSL, NOISE_SLOPE_GLSL, paint } from './glsl';
import { RIG_SHADE_GLSL, type RigShadow } from './rigShadow';
import { SKY_GLSL } from './sky';
import { SHORE_FOAM_REACH } from './waterChart';

const RADIUS = 3500;
const RINGS = 110;
const SPOKES = 128;
/** Rings lie closest together within about this many metres of the middle. */
const FINE_REACH = 3;
/**
 * How unevenly the water's facets tilt even where every ripple is drawn: the variance of their slope in each direction.
 * It keeps the sparkle from shrinking to points.
 */
const LEAST_SPREAD = 0.0025;
/**
 * The same for ripples 1 high and 1 long that are too small to draw. It is what their noise comes to on average over
 * both directions, for rows about twice as wide as they are long.
 */
const SPREAD_OF_RIPPLES = 0.1;
/** How strongly the water sparkles, and the brightest it gets, as a share of the sun's or moon's own glint. */
const SPARKLE = 1.6;
const BRIGHTEST_SPARKLE = 1.4;
/**
 * The finest ripples break up the sparkle at least this strongly, where 1 is their strength on the open side in the
 * prevailing wind. Where the water is calm they are too faint for that, and the sun or moon would show as one flat white patch.
 */
const LEAST_FINE_IN_SPARKLE = 0.9;
/** How much of the water's own colour the rig's shadow takes away. Light also comes in from the sky and from the side. */
const SHADED = 0.5;
/** How far the ripples bend the shadow's edge: metres aside on a slope of 1. */
const BENDS_SHADOW = 0.5;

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

/**
 * Water coloured by its depth, with swell and ripples that travel with the wind. It has whitecaps where the wind
 * is strong and the swell large, and foam where it meets land.
 */
export function createSea(
  scene: THREE.Scene,
  swell: DrawnSwell,
  daylight: Daylight,
  rigShadow: RigShadow,
  foam: FoamUniforms,
) {
  const uniforms = {
    ...swell.uniforms,
    ...daylight.uniforms,
    ...rigShadow.uniforms,
    ...foam,
    uMiddle: { value: new THREE.Vector2() },
    uTime: { value: 0 },
    // The ripples keep to the prevailing wind. Turning them with each shift would drag the whole pattern sideways.
    uDownwind: {
      value: new THREE.Vector2(-Math.sin(PREVAILING_WIND.from), Math.cos(PREVAILING_WIND.from)),
    },
    uRoughness: { value: 1 },
    /** 0 in the prevailing wind, 1 in the strongest gust. */
    uGust: { value: 0 },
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
        uniform float uGust;
        uniform vec3 uGlint;
        uniform vec3 uOnWater;
        varying vec3 vWorld;
        ${SKY_GLSL}

        ${NOISE_GLSL}
        ${NOISE_SLOPE_GLSL}
        ${SWELL_GLSL}
        ${RIG_SHADE_GLSL}
        ${FOAM_GLSL}

        float depthAt(vec2 p, float chartedDepth) {
          vec2 onChart = (p - uChartArea.xy) / uChartArea.zw;
          float outside = max(max(-onChart.x, onChart.x - 1.0), max(-onChart.y, onChart.y - 1.0));
          return mix(chartedDepth, 40.0, smoothstep(0.0, 0.03, outside));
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

        // The three larger sizes of ripples, as 'perMetre' and 'drift' below. Whitecaps ride on them too.
        const vec2 LARGE = vec2(0.22, 0.09);
        const vec2 MIDDLE = vec2(0.62, 0.30);
        const vec2 SMALL = vec2(1.70, 0.90);
        vec2 largeDrift() { return vec2(uTime * 0.45, 0.0); }
        vec2 middleDrift() { return vec2(uTime * 0.90, 4.0); }
        vec2 smallDrift() { return vec2(uTime * 1.70, 9.0); }

        // Gives the height of the ripples of one size, whose rows run across 'along'. Adds how steeply they rise to the
        // east and the south, and how far they spread the sparkle where they are too small to draw. 'perMetre' is how
        // many there are in a metre along and across, and 'pixel' how many metres of water a pixel covers. 'strength'
        // makes them steeper but leaves the height given back alone, because that only colours the water.
        float addRipples(inout vec2 slope, inout float spread, vec2 along,
            vec2 perMetre, vec2 drift, float height, float strength, float pixel) {
          vec2 across = vec2(-along.y, along.x);
          // Ripples smaller than a pixel would shimmer.
          float shown = 1.0 - smoothstep(0.25, 1.0, pixel * perMetre.x);
          float steepness = height * strength * perMetre.x;
          spread += ${SPREAD_OF_RIPPLES.toFixed(4)} * steepness * steepness * (1.0 - shown * shown);
          // On average the noise is a half. Most of the sea is far off, so leaving it out there saves a lot.
          if (shown == 0.0) return height * 0.5;
          vec3 ripple = noiseAndSlope(vec2(dot(vWorld.xz, along), dot(vWorld.xz, across)) * perMetre - drift);
          vec2 rise = height * strength * shown * ripple.yz * perMetre;
          slope += rise.x * along + rise.y * across;
          return height * mix(0.5, ripple.x, shown);
        }
        vec2 turned(vec2 direction, float angle) {
          return cos(angle) * direction + sin(angle) * vec2(-direction.y, direction.x);
        }

        // How much of the sun or moon the water mirrors: the share of its facets, tilted at random around the slope,
        // that lie just right. Rough water spreads the light into a long path, and a low sun stretches it.
        float sparkle(vec2 slope, vec3 view, float spread) {
          vec3 between = normalize(view + uLamp);
          float up = max(between.y, 0.05);
          vec2 miss = slope + between.xz / up;
          float facets = exp(-dot(miss, miss) / (2.0 * spread)) / (6.2832 * spread);
          float mirrored = 0.02 + 0.98 * pow(1.0 - clamp(dot(between, view), 0.0, 1.0), 5.0);
          float light = facets * mirrored / (4.0 * pow(up, 4.0) * max(view.y, 0.35));
          return ${BRIGHTEST_SPARKLE.toFixed(4)} * (1.0 - exp(-light * ${SPARKLE.toFixed(4)}));
        }

        // How much of the water whitecaps cover at a point. They break on the tops of the larger ripples and move with them.
        // Most break where a crest of the swell lifts them, so they come and go as it passes.
        float whitecaps(vec2 p, float size, float crest, float pixel) {
          // Far off a pixel holds more water than a whitecap, and they would shimmer.
          float shown = 1.0 - smoothstep(1.5, 6.0, pixel);
          float readiness = size * (0.62 + 0.38 * uGust) + 0.45 * uGust * smoothstep(0.02, 0.08, size) * (1.0 - size);
          float needed = mix(0.94, 0.77, readiness) - 0.30 * crest;
          // The noise below hardly ever adds up to this much. Leaving it out saves time on calm water and far off.
          if (needed >= 0.88 || shown == 0.0) return 0.0;
          vec2 at = vec2(dot(p, uDownwind), dot(p, vec2(-uDownwind.y, uDownwind.x)));
          float top = 0.28 * noise(at * LARGE - largeDrift())
            + 0.44 * noise(at * MIDDLE - middleDrift())
            + 0.28 * noise(at * SMALL - smallDrift());
          return 0.8 * shown * smoothstep(0.0, 0.25, top - needed);
        }

        // How much of the water foam covers near land, 'off' metres from it. 'breaking' is the size of the swell that
        // arrives there.
        float shoreFoam(vec2 p, float off, float slope, float breaking, float pixel) {
          float bulge = noise(p * 0.21);
          float ragged = off + 2.6 * (0.5 - bulge) + 1.3 * (noise(p * 0.83 + 3.0) - 0.5);
          float surge = 0.5 + 0.5 * sin(uTime * 0.7 + noise(p * 0.03) * 12.0);
          // The edge of the water washes up and runs back.
          float cover = 1.0 - smoothstep(0.0, 1.0 + 1.3 * surge + 1.2 * breaking, ragged);
          // Small waves roll in where the bed is flat. Each has a sharp front, leaves its foam behind, and breaks only here
          // and there.
          float rolling = ragged / 6.0 + uTime * 0.11;
          float behind = fract(rolling);
          float broken = smoothstep(0.30, 0.60, noise(p * 0.07 + floor(rolling) * 7.3));
          float flatBed = 1.0 - smoothstep(0.08, 0.25, slope);
          cover += 0.95 * mix(0.35, 1.0, flatBed) * broken * smoothstep(0.0, 0.05 + min(pixel / 6.0, 0.5), behind) * pow(1.0 - behind, 3.0)
            * (1.0 - smoothstep(0.15, 0.9, off / ${SHORE_FOAM_REACH.toFixed(1)}));
          // Swell that hits rock churns the water white further out.
          float churned = (0.35 + 0.45 * surge) * (0.4 + 1.1 * bulge);
          cover += breaking * churned * exp(-max(ragged, 0.0) / 4.0);
          return min(cover, 1.0) * (1.0 - smoothstep(0.7, 1.0, off / ${SHORE_FOAM_REACH.toFixed(1)}));
        }

        void main() {
          vec3 toCamera = cameraPosition - vWorld;
          float distance = length(toCamera);
          vec3 view = toCamera / distance;

          vec2 across = dFdx(vWorld.xz);
          vec2 down = dFdy(vWorld.xz);
          float pixel = max(length(across), length(down));
          vec4 charted = waterAt(vWorld.xz);
          // The larger ripples also grow flatter with distance, so the sea far away looks calm.
          float detail = uRoughness / (1.0 + distance * 0.012);
          vec2 slope = vec2(0.0);
          float spread = ${LEAST_SPREAD.toFixed(4)};
          float h = addRipples(slope, spread, uDownwind, LARGE, largeDrift(), 0.50, detail, pixel);
          h += addRipples(slope, spread, uDownwind, MIDDLE, middleDrift(), 0.26, detail, pixel);
          h += addRipples(slope, spread, uDownwind, SMALL, smallDrift(), 0.11, detail, pixel);
          // The finest ones only tilt the surface, so the water keeps its colours. They answer most to gusts, but hardly
          // show where the swell is small, so the sheltered side stays calm. Each size runs a little aside, or their
          // rows would line up. Only the sparkle gets them at nearly full strength everywhere.
          float fine = mix(0.3, uRoughness * uRoughness, charted.y);
          float fineInSparkle = max(fine, ${LEAST_FINE_IN_SPARKLE.toFixed(4)});
          vec2 fineSlope = vec2(0.0);
          addRipples(fineSlope, spread, turned(uDownwind, -0.34), vec2(4.5, 2.4), vec2(uTime * 3.1, 2.0), 0.034, fineInSparkle, pixel);
          addRipples(fineSlope, spread, turned(uDownwind, 0.42), vec2(11.5, 6.7), vec2(uTime * 5.2, 7.0), 0.011, fineInSparkle, pixel);
          vec2 sparkleSlope = slope + fineSlope;
          slope += fineSlope * (fine / fineInSparkle);
          float shade = uLampShine * rigShade(vWorld + ${BENDS_SHADOW.toFixed(4)} * vec3(slope.x, 0.0, slope.y));
          vec3 swell = swellAt(vWorld.xz, distance * 0.02);
          slope += swell.yz;
          sparkleSlope += swell.yz;
          vec3 normal = normalize(vec3(-slope.x, 1.0, -slope.y));

          float facing = clamp(dot(normal, view), 0.0, 1.0);
          float fresnel = 0.03 + 0.80 * pow(1.0 - facing, 5.0);
          vec3 reflected = reflect(-view, normal);
          reflected.y = abs(reflected.y);

          float depth = max(depthAt(vWorld.xz, charted.x), 0.0);
          vec3 water = waterColour(depth + (h - 0.45) * min(depth, 6.0) * 0.5);
          water *= 0.86 + 0.28 * h;
          // Light shines through the crests, and the troughs are darker.
          water = mix(water, ${paint(0x2f9fb8)}, 0.55 * smoothstep(0.1, 0.8, swell.x));
          water *= 1.0 + 0.35 * min(swell.x, 0.0);
          float shallow = (1.0 - smoothstep(0.4, 5.0, depth)) * (1.0 - smoothstep(20.0, 90.0, distance));
          if (shallow > 0.0) water += ${paint(0xfff0c0)} * (0.22 * shallow * uLampShine * (1.0 - shade) * sunLines(vWorld.xz * 1.5));
          water *= 1.0 - ${SHADED.toFixed(4)} * shade;
          water *= uOnWater;

          // Still, clear shallows mirror less sky than open water.
          vec3 colour = mix(water, skyColour(reflected), fresnel * mix(0.55, 1.0, smoothstep(0.0, 4.0, depth)));
          // The brighter the water already is, the less this adds, or an orange sunset would turn yellow.
          colour += uGlint * (1.0 - min(colour, 1.0)) * (uLampShine * (1.0 - shade) * sparkle(sparkleSlope, view, spread));

          float cover = whitecaps(vWorld.xz, charted.y, swell.x, pixel);
          if (charted.z < ${SHORE_FOAM_REACH.toFixed(1)}) {
            float slope = depth / max(charted.z, 0.5);
            cover = max(cover, shoreFoam(vWorld.xz, charted.z, slope, charted.w, pixel));
          }
          colour = mix(colour, foamColour(shade), foamAt(vWorld.xz, across, down, cover));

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
      const strength = state.wind.speed / PREVAILING_WIND.speed;
      uniforms.uRoughness.value = strength ** 2;
      uniforms.uGust.value = clamp((strength - 1) / STRONGEST_GUST, 0, 1);
      sea.position.set(state.position.x, 0, state.position.z);
      uniforms.uMiddle.value.set(state.position.x, state.position.z);
    },
  };
}
