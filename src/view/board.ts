import * as THREE from 'three';
import { createBoardBody, createFin, createPad } from './boardBody';
import type { BoardDesign, Grooves } from './boards';
import type { Daylight } from './daylight';
import { createFootstraps } from './footstraps';
import { NOISE_GLSL, NOISE_SLOPE_GLSL } from './glsl';
import { finish } from './gloss';
import { createMastSlot } from './mastFoot';

/** `band` is 1 where a value lies between two others, with a soft edge a pixel wide. */
const BAND_GLSL = /* glsl */ `
  float band(float value, float from, float to) {
    float soft = max(fwidth(value), 1e-5) * 0.75;
    return smoothstep(from - soft, from + soft, value) * (1.0 - smoothstep(to - soft, to + soft, value));
  }
`;

/** Grit, which fades where it is finer than a pixel. `at` is in metres, and `pixel` is how many of them a pixel covers. */
const GRIT_GLSL = /* glsl */ `
  // How much light the grit takes away, then how steeply it rises to the right and the back.
  vec3 grit(vec2 at, float pixel) {
    vec3 coarse = noiseAndSlope(at * 130.0) * (1.0 - smoothstep(0.3, 1.0, pixel * 130.0));
    vec3 fine = noiseAndSlope(at * 310.0) * (1.0 - smoothstep(0.3, 1.0, pixel * 310.0));
    return vec3(0.16 * coarse.x + 0.12 * fine.x, 0.12 * coarse.yz + 0.16 * fine.yz);
  }
`;

/** For each pattern of grooves: which groove a place lies at, counted from the middle and across it, and half their width as a share of the distance between them. */
const GROOVES: Record<Grooves, { readonly across: string; readonly width: number }> = {
  // One every 4 centimetres across the board.
  diamonds: { across: 'vec2(vOnBoard.x + 0.6 * vOnBoard.z, vOnBoard.x - 0.6 * vOnBoard.z) / 0.04', width: 0.09 },
  squares: { across: 'vOnBoard.xz / 0.03', width: 0.09 },
  planks: { across: 'vec2(vOnBoard.x / 0.045, 0.0)', width: 0.06 },
};

const padSurface = (grooves: Grooves) => {
  const { across, width } = GROOVES[grooves];
  return /* glsl */ `
    float pixel = max(length(dFdx(vOnBoard.xz)), length(dFdy(vOnBoard.xz)));
    vec3 grains = grit(vOnBoard.xz, pixel);
    vec2 across = ${across};
    vec2 fromGroove = abs(fract(across) - 0.5);
    vec2 soft = max(fwidth(across), 1e-5);
    vec2 groove = (1.0 - smoothstep(vec2(${(width * 0.75).toFixed(4)}), ${(width * 1.25).toFixed(4)} + soft, fromGroove)) * min(vec2(1.0), ${(width * 2).toFixed(4)} / soft);
    diffuseColor.rgb *= 1.0 - grains.x - 0.3 * max(groove.x, groove.y);
    normal = normalize(normal - grains.y * vRight - grains.z * vBackwards);`;
};

/** A board with its fittings, in the rig's frame. The fin is apart, because it is under water. */
export function createBoard(daylight: Daylight, design: BoardDesign) {
  const skin = new THREE.MeshStandardMaterial({ roughness: 0.14 });
  finish(skin, daylight, {
    varyings: 'varying float vInside;\nvarying vec3 vOnBoard;',
    functions: `${NOISE_GLSL}\n${BAND_GLSL}`,
    attributes: 'attribute float aInside;',
    vertex: 'vInside = aInside;\nvOnBoard = position;',
    surface: /* glsl */ `
      vec3 at = vOnBoard;
      float inside = vInside;
      vec3 colour;
      ${design.paintwork}
      diffuseColor.rgb = colour;`,
    gloss: 2.4,
  });

  const foam = new THREE.MeshStandardMaterial({ color: design.pad.colour, roughness: 1 });
  finish(foam, daylight, {
    varyings: 'varying vec3 vOnBoard;\nvarying vec3 vRight;\nvarying vec3 vBackwards;',
    functions: `${NOISE_GLSL}\n${NOISE_SLOPE_GLSL}\n${GRIT_GLSL}`,
    vertex: /* glsl */ `
      vOnBoard = position;
      vRight = (modelViewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz;
      vBackwards = (modelViewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz;`,
    surface: padSurface(design.pad.grooves),
    gloss: 0,
  });

  const cloth = new THREE.MeshStandardMaterial({ color: design.strapColour, roughness: 0.9 });
  finish(cloth, daylight, {
    varyings: 'varying float vAcross;',
    attributes: 'attribute float aAcross;',
    vertex: 'vAcross = aAcross;',
    functions: BAND_GLSL,
    // A seam along both edges of the padding.
    surface: 'diffuseColor.rgb *= 1.0 - 0.45 * band(abs(vAcross), 0.74, 0.82);',
    gloss: 0,
  });

  const metal = new THREE.MeshStandardMaterial({ color: 0xc3c9cd, roughness: 0.3 });
  finish(metal, daylight, { gloss: 2.4 });
  const plastic = new THREE.MeshStandardMaterial({ color: 0x343a42, roughness: 0.42 });
  finish(plastic, daylight, { gloss: 0.8 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x0b0e11, roughness: 1 });
  const glass = new THREE.MeshStandardMaterial({ color: design.fin.colour, roughness: 0.25 });
  finish(glass, daylight, { gloss: 1.5 });

  const { straps, fixings } = createFootstraps(design);
  const { fittings, inside } = createMastSlot(design);
  const fin = new THREE.Mesh(createFin(design), glass);
  const board = new THREE.Group();
  board.add(
    new THREE.Mesh(createBoardBody(design), skin),
    new THREE.Mesh(createPad(design), foam),
    new THREE.Mesh(straps, cloth),
    new THREE.Mesh(fixings, metal),
    new THREE.Mesh(fittings, plastic),
    new THREE.Mesh(inside, dark),
    fin,
  );
  return { board, fin };
}
