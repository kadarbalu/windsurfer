import * as THREE from 'three';
import type { Daylight } from './daylight';
import { paint } from './glsl';
import { SKY_GLSL } from './sky';

/** No finish mirrors more of its surroundings than this, however flat one looks along it, so that it keeps its own colour. */
const MOST_MIRRORED = 0.5;

interface Surface {
  /** GLSL that declares what goes from the corners to the pixels. */
  readonly varyings?: string;
  /** GLSL functions for `surface`. */
  readonly functions?: string;
  /** Sets the varyings, once `transformed` holds the place on the shape. */
  readonly vertex?: string;
  /** GLSL only the vertex shader needs, such as attributes. */
  readonly attributes?: string;
  /** May change `diffuseColor`, `roughnessFactor`, `gloss` and, in the eye's space, `normal`. */
  readonly surface?: string;
  /** May change `totalEmissiveRadiance`, the light the surface gives off by itself. A `clear` one gives off none. */
  readonly glow?: string;
  /** How much of its surroundings it mirrors: 0 for none, 1 as smooth plastic does, and more for a thick polish. */
  readonly gloss: number;
  /** Whether what lies behind shows through. It covers that by `diffuseColor.a`, and more where it mirrors or shines. */
  readonly clear?: boolean;
}

/** Finishes a material with details of its own, and lets it mirror the sky and sea, more so the flatter one looks along it. */
export function finish(
  material: THREE.MeshStandardMaterial,
  daylight: Daylight,
  { varyings = '', functions = '', attributes = '', vertex = '', surface = '', glow = '', gloss, clear = false }: Surface,
) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, daylight.uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${attributes}\n${varyings}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${vertex}`);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        uniform vec3 uOnWater;
        uniform vec3 uOnWhite;
        ${SKY_GLSL}
        ${varyings}
        ${functions}
        vec3 surroundings(vec3 direction) {
          vec3 sea = ${paint(0x2b9fb2)} * uOnWater;
          return mix(sea, skyColour(direction), smoothstep(-0.15, 0.05, direction.y));
        }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `#include <normal_fragment_maps>
        float gloss = ${gloss.toFixed(4)};
        ${surface}`,
      )
      .replace('#include <emissivemap_fragment>', glow)
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        vec3 toEye = normalize(vViewPosition);
        float mirrors = min(gloss * (0.04 + 0.96 * pow(1.0 - clamp(dot(normal, toEye), 0.0, 1.0), 5.0)), ${MOST_MIRRORED.toFixed(4)});
        vec3 mirrored = surroundings(inverseTransformDirection(reflect(-toEye, normal), viewMatrix));
        ${
          clear
            ? /* glsl */ `
              vec3 shine = totalSpecular + mirrored * mirrors;
              float covered = clamp(max(diffuseColor.a + mirrors, max(shine.r, max(shine.g, shine.b))), 0.0, 1.0);
              outgoingLight = (totalDiffuse * diffuseColor.a + shine) / covered;
              diffuseColor.a = covered;`
            : 'outgoingLight = mix(outgoingLight, mirrored, mirrors);'
        }
        #include <opaque_fragment>`,
      );
  };
  // Materials with different details must not share one shader.
  const key = [varyings, functions, attributes, vertex, surface, glow, gloss, clear].join('\n');
  material.customProgramCacheKey = () => key;
}
