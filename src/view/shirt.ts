import * as THREE from 'three';
import { NOISE_GLSL, NOISE_SLOPE_GLSL } from './glsl';

/** Where the shirt is creased, on the body at rest. */
interface Fit {
  /** The height that the cloth bunches up above. */
  readonly harnessTop: number;
  /** Below the left shoulder joint, where the sleeve pulls on the cloth. The right one mirrors it. */
  readonly armpit: THREE.Vector3;
}

const float = (n: number) => n.toFixed(4);

/** All places are in metres on the body at rest, so the creases stay where they are in the cloth. */
const creasesGlsl = ({ harnessTop, armpit }: Fit) => /* glsl */ `
  ${NOISE_GLSL}
  ${NOISE_SLOPE_GLSL}
  // A narrow valley 1 deep wherever the noise is near one value, which makes a few long lines. Gives how steeply it rises.
  vec2 valley(vec2 at) {
    vec3 n = noiseAndSlope(at);
    float off = n.x - 0.5;
    return 80.0 * off * exp(-40.0 * off * off) * n.yz;
  }
  // How steeply the creases rise towards the left, the top and the front.
  vec3 creases(vec3 at) {
    // Slanting creases around the waist. The front and back differ, as 'at.z' counts too.
    vec2 fold = valley(vec2(at.x * 5.0 + at.z * 4.0 + 20.0, at.y * 22.0 + at.x * 9.0 - at.z * 7.0));
    float bunched = 1.0 - smoothstep(0.05, 0.2, at.y - ${float(harnessTop)});
    vec3 slope = 0.0055 * bunched * (fold.x * vec3(5.0, 0.0, 4.0) + fold.y * vec3(9.0, 22.0, -7.0));
    // Creases fan out from under each arm, and run out over the chest, back and sleeve.
    float side = at.x < 0.0 ? -1.0 : 1.0;
    vec2 pulled = vec2(${float(armpit.x)} - at.x * side, at.y - ${float(armpit.y)});
    float away = max(length(pulled), 0.03);
    float pull = smoothstep(0.03, 0.07, away) * (1.0 - smoothstep(0.07, 0.16, away));
    // The front and back have creases of their own, which end where the two meet.
    pull *= smoothstep(0.0, 0.03, abs(at.z - ${float(armpit.z)}));
    // Straight out along the sleeve the angle jumps from one end of its range to the other.
    pull *= smoothstep(-1.0, -0.8, pulled.x / away);
    if (pull > 0.0) {
      float ownPart = at.z < ${float(armpit.z)} ? 0.0 : 30.0;
      float fan = valley(vec2(atan(pulled.y, pulled.x) * 3.2 + 40.0 + side * 11.0 + ownPart, away * 5.0)).x;
      slope.xy += 0.0035 * pull * fan * 3.2 / (away * away) * vec2(pulled.y * side, pulled.x);
    }
    return slope;
  }
`;

/** Gives the shirt a few creases, which bend with the body and never move by themselves. */
export function creaseShirt(shirt: readonly THREE.SkinnedMesh[], fit: Fit) {
  const varyings = /* glsl */ `
    varying vec3 vAtRest;
    varying mat3 vFromRest;
  `;
  const glsl = creasesGlsl(fit);
  const at = new THREE.Vector3();
  for (const cloth of shirt) {
    const { count } = cloth.geometry.getAttribute('position');
    const points = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      cloth.getVertexPosition(i, at).applyMatrix4(cloth.matrixWorld).toArray(points, i * 3);
    }
    cloth.geometry.setAttribute('aAtRest', new THREE.BufferAttribute(points, 3));
    const material = cloth.material as THREE.Material;
    // Creases in other places must not share one shader.
    material.customProgramCacheKey = () => glsl;
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nattribute vec3 aAtRest;\n${varyings}`)
        .replace(
          '#include <skinnormal_vertex>',
          /* glsl */ `#include <skinnormal_vertex>
          vAtRest = aAtRest;
          vFromRest = normalMatrix * mat3(skinMatrix);`,
        );
      // The creases are finer than the body's triangles, so each pixel is lit by its own place in them.
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${varyings}\n${glsl}`)
        .replace(
          '#include <normal_fragment_begin>',
          /* glsl */ `#include <normal_fragment_begin>
          vec3 rise = mat3(normalize(vFromRest[0]), normalize(vFromRest[1]), normalize(vFromRest[2])) * creases(vAtRest);
          normal = normalize(normal - rise + dot(rise, normal) * normal);`,
        );
    };
  }
}
