import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { degrees } from '../angles';
import type { Daylight } from './daylight';
import { NOISE_GLSL, NOISE_SLOPE_GLSL } from './glsl';
import { finish } from './gloss';
import { FILM, PANELS, type SailColours } from './sails';
import { createSheet, steps } from './sheet';
import { BOOM_HEIGHT, MAST_HEIGHT } from './spars';

const SAIL_FOOT = 0.42;
/** How much lower the foot is at the back than at the mast. */
const FOOT_DROP = 0.16;
const ROWS = 40;
const COLUMNS = 20;

/** How far back the sail reaches at a height, where 0 is its foot and 1 its head. */
const sailWidth = (up: number) => 0.34 + 1.62 * Math.sin(Math.PI * (0.27 + up * 0.7)) ** 0.8 * (1 - up * 0.34);
/** How far the cloth curves away from the wind. */
const sailBelly = (up: number, back: number) =>
  0.26 * Math.sin(Math.PI * back ** 0.7) * Math.sin(Math.PI * (0.14 + up * 0.8));
/** A point on the cloth. Lines of equal `level` are the seams, which sweep up towards the back edge. */
const sailPoint = (level: number, back: number) => {
  const up = level + 0.09 * back * Math.sin(Math.PI * level);
  return new THREE.Vector3(
    sailBelly(up, back),
    SAIL_FOOT + up * (MAST_HEIGHT - SAIL_FOOT) - FOOT_DROP * back * (1 - up),
    back * sailWidth(up),
  );
};
/** Which way the cloth faces at a point. Worked out from the curve itself, so the sheen runs on across the seams. */
const sailNormal = (level: number, back: number) => {
  const near = 0.001;
  const [low, high] = [Math.max(level - near, 0), Math.min(level + near, 1)];
  const [front, rear] = [Math.max(back - near, 0), Math.min(back + near, 1)];
  const backwards = sailPoint(level, rear).sub(sailPoint(level, front));
  const upwards = sailPoint(high, back).sub(sailPoint(low, back));
  return backwards.cross(upwards).normalize();
};

/** The part of the sail between two levels. */
function createPanel(bottom: number, top: number) {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  // The panels' levels fall on rows, so seams are clean.
  const firstRow = Math.round(bottom * ROWS);
  const rows = Math.round(top * ROWS) - firstRow;
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= COLUMNS; column++) {
      const at = [(firstRow + row) / ROWS, column / COLUMNS] as const;
      positions.push(...sailPoint(...at).toArray());
      normals.push(...sailNormal(...at).toArray());
      if (row < rows && column < COLUMNS) {
        const corner = row * (COLUMNS + 1) + column;
        indices.push(corner, corner + 1, corner + COLUMNS + 1, corner + 1, corner + COLUMNS + 2, corner + COLUMNS + 1);
      }
    }
  }
  const panel = new THREE.BufferGeometry();
  panel.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  panel.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  panel.setIndex(indices);
  return panel;
}

/**
 * The tip of the sail's back corner, which the boom's end pulls on. It is just behind the back edge, and the cloth
 * never curves to either side there, so it stays in place however the sail fills.
 */
export const CORNER = new THREE.Vector3(0, BOOM_HEIGHT, 1.86);
/** The patch that strengthens the corner: how far it reaches over the cloth, in metres, and how wide it opens on either side. */
const PATCH = { reach: 0.25, opens: degrees(62), thickness: 0.004 } as const;

/** How far the cloth is to the side at a height above the mast's foot, `behind` metres behind the mast. */
function clothAside(height: number, behind: number) {
  let [up, back] = [0, 1];
  for (let i = 0; i < 8; i++) {
    up = (height - SAIL_FOOT + FOOT_DROP * back) / (MAST_HEIGHT - SAIL_FOOT + FOOT_DROP * back);
    back = Math.min(1, behind / sailWidth(up));
  }
  return sailBelly(up, back);
}

/** The corner's patch, on both sides of the cloth. Its `uv` are metres from the tip and along the arc there. */
function createPatch() {
  const places = steps(0.008, PATCH.reach, 14).map((reach) => steps(-PATCH.opens, PATCH.opens, 16).map((angle) => [reach, angle] as const));
  const uv = places.map((row) => row.map(([reach, angle]) => [reach, reach * angle]));
  const sides = [-1, 1].map((side) => {
    const rows = places.map((row) =>
      row.map(([reach, angle]) => {
        const height = CORNER.y + reach * Math.sin(angle);
        const behind = CORNER.z - reach * Math.cos(angle);
        return new THREE.Vector3(clothAside(height, behind) + side * PATCH.thickness, height, behind);
      }),
    );
    return createSheet(rows, { extra: { uv } });
  });
  return mergeGeometries(sides);
}

/** What creases the cloth. Its places are in metres behind the mast and above its foot. */
const CREASES_VARYINGS = /* glsl */ `
  varying vec2 vOnSail;
  varying vec3 vBackwards;
  varying vec3 vUpwards;
`;
const CREASES_VERTEX = /* glsl */ `
  vOnSail = position.zy;
  vBackwards = (modelViewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz;
  vUpwards = (modelViewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
`;
const CREASES_GLSL = /* glsl */ `
  ${NOISE_GLSL}
  ${NOISE_SLOPE_GLSL}
  // How steeply the creases rise towards the back and the top.
  vec2 creases(vec2 at) {
    // Soft folds from the mast to the back edge.
    vec3 fold = noiseAndSlope(vec2(at.x * 1.3, at.y * 6.5 - at.x * 1.6));
    vec2 slope = 0.03 * vec2(fold.y * 1.3 - fold.z * 1.6, fold.z * 6.5);
    // Small crinkles every which way.
    vec3 crinkle = noiseAndSlope(vec2(at.x * 9.0 + at.y * 5.0, at.y * 11.0 - at.x * 6.0));
    slope += 0.005 * vec2(crinkle.y * 9.0 - crinkle.z * 6.0, crinkle.y * 5.0 + crinkle.z * 11.0);
    // Where the boom's end pulls on the cloth, creases fan out from it.
    vec2 pulled = at - vec2(${CORNER.z.toFixed(4)}, ${CORNER.y.toFixed(4)});
    float away = max(length(pulled), 0.1);
    float pull = smoothstep(0.1, 0.35, away) * (1.0 - smoothstep(0.4, 1.3, away));
    if (pull > 0.0) {
      vec3 fan = noiseAndSlope(vec2(atan(pulled.y, -pulled.x) * 9.0 + 40.0, away * 0.8));
      slope += 0.022 * pull * fan.y * 9.0 / (away * away) * vec2(pulled.y, -pulled.x);
    }
    return slope;
  }
`;
const creased = (howMuch: number) => /* glsl */ `
  vec2 crease = ${howMuch.toFixed(4)} * creases(vOnSail);
  normal = normalize(normal - faceDirection * (crease.x * vBackwards + crease.y * vUpwards));
`;

/** The sail in its own frame: the mast stands at z = 0 and the boom runs along +z. */
export function createSail(daylight: Daylight) {
  const panels = PANELS.map((panel, i) => {
    const bottom = PANELS[i - 1]?.top ?? 0;
    return { ...panel, bottom, shape: createPanel(bottom, panel.top) };
  });
  const cloths = panels.filter(({ clear }) => !clear);
  const pane = panels.find(({ clear }) => clear)!;
  const shape = mergeGeometries(cloths.map((panel) => panel.shape));
  const colours = new THREE.Float32BufferAttribute(new Float32Array(shape.getAttribute('position').count * 3), 3);
  shape.setAttribute('color', colours);

  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.38 });
  finish(material, daylight, {
    varyings: CREASES_VARYINGS,
    functions: CREASES_GLSL,
    vertex: CREASES_VERTEX,
    surface: creased(1),
    // Thin cloth glows with the light that comes through it.
    glow: /* glsl */ `
      totalEmissiveRadiance += diffuseColor.rgb * uOnWhite * 0.34;
      // With the sun or moon behind it, the creases show in what shines through.
      vec3 lampwards = (viewMatrix * vec4(uLamp, 0.0)).xyz;
      totalEmissiveRadiance *= 1.0 + 1.6 * uLampShine * (max(-dot(normal, lampwards), 0.0) - max(-dot(nonPerturbedNormal, lampwards), 0.0));`,
    gloss: 0.9,
  });
  const film = new THREE.MeshStandardMaterial({
    color: FILM, side: THREE.DoubleSide, roughness: 0.16, transparent: true, opacity: 0.2, depthWrite: false, forceSinglePass: true,
  });
  finish(film, daylight, { varyings: CREASES_VARYINGS, functions: CREASES_GLSL, vertex: CREASES_VERTEX, surface: creased(0.6), gloss: 0.9, clear: true });
  const window = new THREE.Mesh(pane.shape, film);
  // The wake and spray are see-through too, and have to be there first to be seen through it.
  window.renderOrder = 2;

  const sail = new THREE.Group();
  sail.add(new THREE.Mesh(shape, material), window);

  const batten = new THREE.MeshStandardMaterial({ color: 0x24384a, roughness: 0.6 });
  for (const level of [0.175, 0.4, 0.5, 0.65, 0.78, 0.9]) {
    const curve = new THREE.CatmullRomCurve3(
      Array.from({ length: 9 }, (_, i) => sailPoint(level, i / 8)),
    );
    sail.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.011, 5), batten));
  }

  // Tape along the back edge of the window, where the film would end unseen.
  const edge = new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => sailPoint(THREE.MathUtils.lerp(pane.bottom, pane.top, i / 8), 1)));
  sail.add(new THREE.Mesh(new THREE.TubeGeometry(edge, 16, 0.009, 5), batten));

  // Three layers of heavy cloth, each smaller than the one below it and sewn down along its edge.
  const patch = new THREE.MeshStandardMaterial({ color: 0x2c4256, side: THREE.DoubleSide, roughness: 0.7 });
  finish(patch, daylight, {
    varyings: 'varying vec2 vFromTip;',
    vertex: 'vFromTip = uv;',
    surface: /* glsl */ `
      float pixel = max(fwidth(vFromTip.x), 0.00001);
      float layers = vFromTip.x / ${(PATCH.reach / 3).toFixed(4)};
      diffuseColor.rgb *= 1.1 - 0.08 * floor(layers);
      float row = abs(fract(layers) - 0.88) * ${(PATCH.reach / 3).toFixed(4)};
      float dash = mix(smoothstep(0.1, 0.25, abs(fract(vFromTip.y / 0.009) - 0.5)), 0.7, smoothstep(0.0015, 0.004, pixel));
      float thread = (1.0 - smoothstep(0.0008, 0.0008 + pixel, row)) * min(1.0, 0.002 / pixel) * dash;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.66, 0.66), 0.8 * thread);`,
    gloss: 0.3,
  });
  sail.add(new THREE.Mesh(createPatch(), patch));

  const paint = (chosen: SailColours) => {
    let at = 0;
    for (const { colourOn, shape: { attributes } } of cloths) {
      const { r, g, b } = new THREE.Color(colourOn(chosen));
      for (const end = at + attributes.position!.count; at < end; at++) colours.setXYZ(at, r, g, b);
    }
    colours.needsUpdate = true;
  };
  return { sail, window, paint };
}
