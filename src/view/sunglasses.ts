import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Daylight } from './daylight';
import { finish } from './gloss';
import { createSheet, steps } from './sheet';

/* Everything here is in the resting model's own metres, in which the model looks along +z. */

/** The model's eyes. Its head has only sockets. Behind the lenses they are in the dark. */
const EYES = { aside: 0.03, y: 1.688, z: 0.133, size: 0.012 } as const;

/** The curve that the lenses follow around the face, seen from above. */
const CURVE = { middleZ: 0.072, aside: 0.0775, ahead: 0.101, squareness: 2.4 } as const;
/** How far the lenses bulge between their upper and lower edge. */
const BULGE = 0.0035;
/** How much closer to the face the lenses are at the bottom, for each metre down. */
const TILT = 0.16;
const BROW_Y = 1.706;
/** From the nose to the hinge, as shares of a quarter turn along the curve. */
const LENS = { from: 0.085, to: 0.8 } as const;

/** A point on the curve, from 0 ahead of the nose to 1 beside the head, and `outwards` from it in metres. */
function onCurve(share: number, y: number, outwards = 0) {
  const { middleZ, aside, ahead, squareness } = CURVE;
  const turn = (share * Math.PI) / 2;
  return new THREE.Vector3(
    aside * Math.sin(turn) ** (2 / squareness) + outwards * Math.sin(turn),
    y,
    middleZ + ahead * Math.cos(turn) ** (2 / squareness) - TILT * (BROW_Y - y) + outwards * Math.cos(turn),
  );
}

/** The lens on the model's left, from one end to the other: where it is along the curve, and its upper and lower edge. */
function lensAt(along: number) {
  // Rounded at both ends, and much deeper near the nose than at the hinge.
  const rounded = (1 - Math.abs(2 * along - 1) ** 3.2) ** 0.5;
  const middle = BROW_Y - 0.014 + 0.007 * along;
  const half = 0.0035 + 0.0165 * (1 - 0.55 * along ** 1.6);
  return {
    share: LENS.from + (LENS.to - LENS.from) * along,
    top: middle + (half * 0.72) * rounded,
    bottom: middle - half * 1.15 * rounded,
  };
}

/** A rod along `path` with an oval section, half as wide and high as `size` gives for each share of the way. */
function createRod(path: THREE.Curve<THREE.Vector3>, size: (share: number) => readonly [wide: number, high: number], pieces: number) {
  const up = new THREE.Vector3(0, 1, 0);
  const around = 10;
  const rows = steps(0, 1, pieces).map((share) => {
    const middle = path.getPointAt(share);
    const ahead = path.getTangentAt(share);
    const aside = new THREE.Vector3().crossVectors(up, ahead).normalize();
    const over = new THREE.Vector3().crossVectors(ahead, aside);
    const end = share === 0 || share === 1 ? 0.4 : 1;
    const [wide, high] = size(share);
    return steps(0, 2 * Math.PI, around).slice(0, -1).map((turn) =>
      middle.clone().addScaledVector(aside, end * wide * Math.cos(turn)).addScaledVector(over, end * high * Math.sin(turn)),
    );
  });
  return createSheet(rows, { ring: true });
}

/** The same on the model's other side. */
function mirrored(shape: THREE.BufferGeometry) {
  const other = shape.clone().scale(-1, 1, 1);
  const index = other.getIndex()!;
  // Otherwise it would be inside out.
  for (let i = 0; i < index.count; i += 3) {
    const first = index.getX(i);
    index.setX(i, index.getX(i + 1));
    index.setX(i + 1, first);
  }
  other.computeVertexNormals();
  return other;
}

const both = (shape: THREE.BufferGeometry) => [shape, mirrored(shape)];

/** Sporty sunglasses that wrap around the face and rest on the ears, to be carried by the head of the resting model. */
export function createSunglasses(daylight: Daylight) {
  const columns = steps(0, 1, 28).map((t) => lensAt((1 - Math.cos(t * Math.PI)) / 2));
  const lens = createSheet(
    steps(0, 1, 8).map((high) => columns.map(({ share, top, bottom }) => onCurve(share, bottom + (top - bottom) * high, BULGE * (1 - (2 * high - 1) ** 2)))),
  );
  const rim = new THREE.CatmullRomCurve3(
    [
      ...columns.map(({ share, top }) => onCurve(share, top)),
      ...columns.slice(1, -1).reverse().map(({ share, bottom }) => onCurve(share, bottom)),
    ],
    true,
  );
  const frame = new THREE.TubeGeometry(rim, 90, 0.0019, 8, true);
  frame.deleteAttribute('uv');
  const bridgeY = BROW_Y - 0.0085;
  const bridge = createRod(
    new THREE.CatmullRomCurve3([
      onCurve(LENS.from + 0.02, bridgeY).multiply(new THREE.Vector3(-1, 1, 1)),
      onCurve(0, bridgeY + 0.002),
      onCurve(LENS.from + 0.02, bridgeY),
    ]),
    () => [0.0022, 0.0034],
    8,
  );
  const hinge = lensAt(1);
  // Back beside the temple, over the ear and down behind it.
  const arm = createRod(
    new THREE.CatmullRomCurve3([
      onCurve(hinge.share - 0.04, hinge.top),
      onCurve(hinge.share + 0.07, hinge.top + 0.001),
      new THREE.Vector3(0.0762, 1.7025, 0.085),
      new THREE.Vector3(0.0782, 1.7055, 0.06),
      new THREE.Vector3(0.0795, 1.7045, 0.043),
      new THREE.Vector3(0.0802, 1.6965, 0.029),
      new THREE.Vector3(0.0795, 1.684, 0.021),
    ]),
    (share) => [0.0017, 0.0048 - 0.0027 * Math.min(1, share * 1.5)],
    36,
  );
  const plastic = new THREE.MeshStandardMaterial({ color: 0x101317, roughness: 0.4 });
  finish(plastic, daylight, { gloss: 0.5 });

  const glass = new THREE.MeshStandardMaterial({ color: 0x14202c, roughness: 0.08, side: THREE.DoubleSide });
  finish(glass, daylight, {
    varyings: 'varying float vHeight;',
    vertex: 'vHeight = position.y;',
    // The tint is darker at the top.
    surface: `diffuseColor.rgb *= mix(3.0, 0.5, smoothstep(${(BROW_Y - 0.035).toFixed(4)}, ${BROW_Y.toFixed(4)}, vHeight));`,
    gloss: 4.5,
  });

  const eyes = [-1, 1].map((side) => new THREE.SphereGeometry(EYES.size, 12, 8).translate(side * EYES.aside, EYES.y, EYES.z));
  const sunglasses = new THREE.Group();
  sunglasses.add(
    new THREE.Mesh(mergeGeometries([...both(frame), bridge, ...both(arm)]), plastic),
    new THREE.Mesh(mergeGeometries(both(lens)), glass),
    new THREE.Mesh(mergeGeometries(eyes), new THREE.MeshStandardMaterial({ color: 0x2b1d17, roughness: 0.75 })),
  );
  return sunglasses;
}
