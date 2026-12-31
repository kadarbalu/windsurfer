import type { CruiseState } from '../cruise/cruise';
import { swellWaves } from '../cruise/swell';
import type { WaterChart } from './waterChart';

const number = (n: number) => n.toFixed(6);

/**
 * The simulation's swell for shaders, written out from the same waves.
 * `swellAt(point, detail)` gives the height, then how steeply it rises to the east and the south.
 * `detail` is how long a wave, in metres, has to be to show there: shorter ones fade out.
 */
export const SWELL_GLSL = /* glsl */ `
  uniform sampler2D uWaterChart;
  uniform vec4 uChartArea;
  uniform float uSwellTurns[${swellWaves.length}];

  // Depth in metres, the size of the swell from 0 to 1, metres to the nearest land, and the size of the swell that
  // breaks against a shore here.
  vec4 waterAt(vec2 p) {
    return texture2D(uWaterChart, clamp((p - uChartArea.xy) / uChartArea.zw, 0.0, 1.0));
  }
  vec3 swellAt(vec2 p, float detail) {
    vec3 swell = vec3(0.0);
    vec2 along;
    float phase;
    float height;
    ${swellWaves
      .map(
        ({ alongX, alongZ, height, length }, i) => `
    along = vec2(${number(alongX)}, ${number(alongZ)});
    phase = dot(along, p) - uSwellTurns[${i}];
    height = ${number(height)} * (1.0 - smoothstep(${number(length * 0.5)}, ${number(length)}, detail));
    swell += height * vec3(sin(phase), cos(phase) * along);`,
      )
      .join('')}
    return swell * waterAt(p).y;
  }
`;

/** Keeps the shaders that use `SWELL_GLSL` in time with the cruise. All of them share its `uniforms`. */
export function createDrawnSwell(chart: WaterChart) {
  const turns = swellWaves.map(() => 0);
  return {
    uniforms: {
      uWaterChart: { value: chart.texture },
      uChartArea: { value: chart.area },
      uSwellTurns: { value: turns },
    },
    update({ time }: CruiseState) {
      // Whole turns are left out, because large numbers lose precision on graphics cards.
      swellWaves.forEach(({ turning }, i) => (turns[i] = (turning * time) % (Math.PI * 2)));
    },
  };
}

export type DrawnSwell = ReturnType<typeof createDrawnSwell>;
