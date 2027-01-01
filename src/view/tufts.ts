import * as THREE from 'three';
import type { Random } from '../random';
import { NOISE_GLSL, paint } from './glsl';
import { PLANTS_GLSL } from './ground';

const BLADES = 11;

/** A tuft of grass about half a metre tall: blades that lean out from its middle, each bent over once. */
export function createTuft(random: Random) {
  const points: number[] = [];
  const normals: number[] = [];
  const faces: number[] = [];
  for (let i = 0; i < BLADES; i++) {
    const turn = ((i + random()) / BLADES) * Math.PI * 2;
    const [outX, outZ] = [Math.sin(turn), Math.cos(turn)];
    const tall = 0.26 + random() * 0.26;
    const lean = tall * (0.25 + random() * 0.6);
    const foot = random() * 0.07;
    const half = 0.014 + random() * 0.010;
    // Some blades turn their edge to the middle and some their face, or the tuft would vanish from some sides.
    const twist = turn + random() * Math.PI;
    const [sideX, sideZ] = [Math.cos(twist) * half, -Math.sin(twist) * half];
    const at = (out: number, y: number, side: number) => [
      outX * (foot + out) + sideX * side, y, outZ * (foot + out) + sideZ * side,
    ];
    const first = i * 5;
    points.push(
      ...at(0, -0.05, -1), ...at(0, -0.05, 1),
      ...at(lean * 0.35, tall * 0.62, -0.8), ...at(lean * 0.35, tall * 0.62, 0.8),
      ...at(lean, tall, 0),
    );
    faces.push(...[0, 1, 3, 0, 3, 2, 2, 3, 4].map((corner) => first + corner));
    // Lit almost like the ground it grows from, and a little rounder.
    for (let corner = 0; corner < 5; corner++) normals.push(outX * 0.35, 0.94, outZ * 0.35);
  }
  const tuft = new THREE.BufferGeometry();
  tuft.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  tuft.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  tuft.setIndex(faces);
  return tuft;
}

/** Grass in the colour of the ground it grows on, paler towards its tips. On sand it is a dull straw. */
export function createTuftMaterial() {
  const material = new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vBlade;\n${NOISE_GLSL}\n${PLANTS_GLSL}`)
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        vec3 root = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float own = fract(root.x * 3.7 + root.z * 5.3);
        vBlade = plantColour(root, broadPatches(root), smallerPatches(root), own);
        vBlade = mix(${paint(0xb9ab6c)}, vBlade, smoothstep(1.0, 1.8, root.y));
        vec3 tip = mix(vBlade * 1.15, ${paint(0xdccb86)}, 0.1 + 0.4 * own * own);
        vBlade = mix(vBlade * 0.62, tip, smoothstep(0.0, 0.42, position.y));`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBlade;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb = vBlade;\n#include <color_fragment>')
      // Both sides of a blade catch the same light.
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
  };
  material.customProgramCacheKey = () => 'tuft';
  return material;
}
