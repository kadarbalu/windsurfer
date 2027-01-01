import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, degrees, smooth } from '../angles';
import type { Daylight } from './daylight';
import { BUMP_GLSL } from './glsl';
import { finish } from './gloss';
import { CORNER } from './sailcloth';
import { BOOM_HEIGHT, BOOM_RADIUS, GRIP_RADIUS, boomAt, createArm, createCarbon, mastRadius } from './spars';
import { steps } from './sheet';
import { createTube } from './tube';

// Everything here is in the sail's own frame, like the spars: the mast stands at z = 0 and the boom runs along +z.

/** How far behind the mast the grip begins and ends, wherever the hands take hold. */
const GRIP = { from: 0.17, to: 1.14 } as const;
/** The plastic over the arms' ends is this much thicker than they are. */
const SLEEVE = 0.007;
/** How far behind the mast the clamp's sleeves end, and the tail piece's begin. */
const CLAMP_UNTIL = 0.11;
const TAIL_FROM = 2.07;
const CLAMP_HEIGHT = 0.1;
/** How widely the plastic bends from one arm to the other. It is more than the plastic's own radius, or its inside would fold. */
const BEND = 0.034;

/** The harness lines: how far behind the mast each end is tied, and how deep it hangs. No hand reaches the back end. */
const LINE = { from: 0.59, to: 1, sag: 0.2, radius: 0.0045, tube: 0.007 } as const;
/** From strap to strap. */
const LINE_LENGTH = LINE.to - LINE.from;
/** With the sail let out the back hand moves forward, and pushes the front strap along this far in front of it. */
const PUSHED_AHEAD = 0.11;
/** The straps that tie them. */
const STRAP = { radius: GRIP_RADIUS + 0.002, width: 0.016 } as const;
/** They swing out no further than this, and not inwards, where the sail is. */
const WIDEST_SWING = degrees(40);
/** An arm on its way to or from the mast brushes the line on its side this far inwards. */
const BRUSHED_ASIDE = degrees(20);

const ROPE_RADIUS = 0.0035;

const at = (x: number, z: number, above = 0) => new THREE.Vector3(x, BOOM_HEIGHT + above, z);
const onArm = (side: number, along: number) => boomAt(new THREE.Vector3(), side, along);
const curveThrough = (...points: THREE.Vector3[]) => new THREE.CatmullRomCurve3(points, false, 'centripetal');

/** The part of an arm between two distances behind the mast, for a tube around it. */
const alongArm = (side: number, from: number, to: number, count = 8) => curveThrough(...steps(from, to, count).map((along) => onArm(side, along)));

/** Plastic over the ends of both arms. It covers them at `alongs` and joins them in a half circle that begins `from` metres behind the mast. */
function createBow(alongs: readonly number[], from: number, way: 1 | -1) {
  const bend = steps(-Math.PI / 2, Math.PI / 2, 4).map((turn) => at(BEND * Math.sin(turn), from + way * BEND * Math.cos(turn)));
  const bow = curveThrough(
    ...alongs.map((along) => onArm(-1, along)),
    ...bend,
    ...[...alongs].reverse().map((along) => onArm(1, along)),
  );
  return createTube(bow, { radius: BOOM_RADIUS + SLEEVE, rounding: 0.02, lengthwise: 48, around: 14 });
}

/** What grips the mast and joins both arms in front of it. */
function createClamp() {
  const mast = mastRadius(BOOM_HEIGHT);
  const half = CLAMP_HEIGHT / 2;
  const collar = new THREE.LatheGeometry(
    [
      [mast - 0.002, -half], [mast + 0.011, -half], [mast + 0.015, 0.005 - half], [mast + 0.015, half - 0.005], [mast + 0.011, half], [mast - 0.002, half],
    ].map(([radius, above]) => new THREE.Vector2(radius, BOOM_HEIGHT + above!)),
    28,
  );
  return [createBow([CLAMP_UNTIL, 0.06, 0.01], -0.032, -1), collar];
}

/** The lever that closes the clamp, folded back along its left side. */
function createLever() {
  const lever = curveThrough(at(0.006, -0.096), at(-0.032, -0.088), at(-0.064, -0.058), at(-0.083, -0.01), at(-0.098, 0.05));
  const pin = new THREE.CylinderGeometry(0.007, 0.007, 0.03, 12).translate(0.002, BOOM_HEIGHT, -0.093);
  return [createTube(lever, { radius: 0.005, rounding: 0.09, tall: 2.4, lengthwise: 40 }), pin];
}

/** What joins the arms behind the sail. */
const createTail = () => createBow([TAIL_FROM, 2.12, 2.16], 2.195, 1);

/** The eyelet in the sail's corner, in front of its tip. */
const EYELET = CORNER.z - 0.026;

/** The rope from the tail piece, through the eyelet in the sail's corner and back. */
function createRope() {
  const rope = curveThrough(
    at(-0.014, 2.21, 0.006), at(-0.012, 2.05, 0.005), at(-0.01, EYELET + 0.04, 0.002), at(-0.008, EYELET + 0.006),
    at(0, EYELET - 0.003),
    at(0.008, EYELET + 0.006), at(0.01, EYELET + 0.04, -0.002), at(0.012, 2.05, -0.005), at(0.014, 2.21, -0.006),
  );
  return createTube(rope, { radius: ROPE_RADIUS, lengthwise: 56, around: 6 });
}

/** A strap around an arm, `along` metres behind the mast, with its middle at the origin. */
function createStrap(side: number, along: number) {
  const around = alongArm(side, along - STRAP.width / 2, along + STRAP.width / 2, 2);
  const { x, y, z } = onArm(side, along);
  return createTube(around, { radius: STRAP.radius, rounding: 0.12, lengthwise: 8, around: 14 }).translate(-x, -y, -z);
}

/** A harness line, hanging from a level line along z. It is stretched a little when the front strap is pushed forward. */
function createLine() {
  const hanging = curveThrough(
    ...steps(-1, 1, 16).map((share) => {
      // Flatter at the bottom and steeper at the ends than a circle, because of the stiff tube around its middle.
      const depth = 1 - Math.abs(share) ** 2.6;
      return new THREE.Vector3(0, -STRAP.radius - LINE.sag * depth, (share * LINE_LENGTH) / 2);
    }),
  );
  // The tube keeps the hook from wearing the line out.
  const radius = (share: number) => THREE.MathUtils.lerp(LINE.tube, LINE.radius, THREE.MathUtils.smoothstep(Math.abs(share - 0.5), 0.3, 0.31));
  return createTube(hanging, { radius, lengthwise: 40, around: 8 });
}

/** The textured grip. */
function createRubber(daylight: Daylight) {
  const rubber = new THREE.MeshStandardMaterial({ color: 0x4a5058, roughness: 0.95 });
  finish(rubber, daylight, {
    varyings: 'varying vec2 vOnGrip;',
    vertex: 'vOnGrip = uv;',
    functions: BUMP_GLSL,
    surface: /* glsl */ `
      // Small diamonds, 14 around the boom, that fade where they are finer than a pixel.
      vec2 across = vec2(vOnGrip.y * 14.0 + vOnGrip.x / 0.011, vOnGrip.y * 14.0 - vOnGrip.x / 0.011);
      float fine = fwidth(vOnGrip.x / 0.011);
      float shown = 1.0 - smoothstep(0.25, 0.7, fine);
      vec2 fromGroove = abs(fract(across) - 0.5) * 2.0;
      float groove = smoothstep(0.62, 0.92, max(fromGroove.x, fromGroove.y));
      diffuseColor.rgb *= 1.0 - mix(0.18, 0.5 * groove, shown);
      normal = bumped(normal, -0.0006 * groove * shown);`,
    gloss: 0,
  });
  return rubber;
}

/** What the rope is made of. */
function createTwine(daylight: Daylight) {
  const twine = new THREE.MeshStandardMaterial({ color: 0xf1ead8, roughness: 0.85 });
  finish(twine, daylight, {
    varyings: 'varying vec2 vOnRope;',
    vertex: 'vOnRope = uv;',
    surface: /* glsl */ `
      // Twisted strands.
      float strand = abs(fract(vOnRope.x / 0.012 + vOnRope.y * 2.0) - 0.5) * 2.0;
      float shown = 1.0 - smoothstep(0.3, 0.8, fwidth(vOnRope.x / 0.012));
      diffuseColor.rgb *= 1.0 - mix(0.12, 0.4 * smoothstep(0.55, 1.0, strand), shown);`,
    gloss: 0,
  });
  return twine;
}

/** The boom: two arms around the sail, held by the mast in front and the sail's corner at the back. */
export function createBoom(daylight: Daylight) {
  const sides = [-1, 1] as const;
  const arms = sides.map((side) => new THREE.TubeGeometry(createArm(side), 40, BOOM_RADIUS, 12));
  const grips = sides.map((side) =>
    createTube(alongArm(side, GRIP.from, GRIP.to, 20), { radius: GRIP_RADIUS, rounding: 0.004, lengthwise: 32, around: 14 }),
  );

  const rubber = createRubber(daylight);
  const plastic = new THREE.MeshStandardMaterial({ color: 0x343a42, roughness: 0.42 });
  finish(plastic, daylight, { gloss: 0.8 });
  const metal = new THREE.MeshStandardMaterial({ color: 0xc3c9cd, roughness: 0.3 });
  finish(metal, daylight, { gloss: 2.4 });
  const twine = createTwine(daylight);
  const webbing = new THREE.MeshStandardMaterial({ color: 0xe2573c, roughness: 0.75 });

  const eyelet = new THREE.TorusGeometry(0.0125, 0.0045, 10, 24).rotateY(Math.PI / 2).translate(0, BOOM_HEIGHT, EYELET);

  const boom = new THREE.Group();
  boom.add(
    new THREE.Mesh(mergeGeometries(arms), createCarbon()),
    new THREE.Mesh(mergeGeometries(grips), rubber),
    new THREE.Mesh(mergeGeometries([...createClamp(), createTail()]), plastic),
    new THREE.Mesh(mergeGeometries([...createLever(), eyelet]), metal),
    new THREE.Mesh(createRope(), twine),
  );

  const lines = sides.map((side) => {
    const front = new THREE.Mesh(createStrap(side, LINE.from), webbing);
    const back = new THREE.Mesh(createStrap(side, LINE.to), webbing);
    back.position.copy(onArm(side, LINE.to));
    const hinge = new THREE.Group();
    const line = new THREE.Mesh(createLine(), webbing);
    hinge.add(line);
    boom.add(front, back, hinge);
    return { side, front, back, hinge, line };
  });
  const along = new THREE.Vector3();
  const pulled = new THREE.Vector3();
  const turned = new THREE.Quaternion();

  return {
    boom,
    /**
     * Lets the harness lines hang. `down` points straight down in the sail's frame, the back hand is `backHand` metres
     * behind the mast, and `across` is where the windsurfer is, from -1 on the left to 1 on the right.
     */
    hangLines(down: THREE.Vector3, backHand: number, across: number) {
      const passing = smooth(8 * (1 - Math.abs(across)));
      for (const { side, front, back, hinge, line } of lines) {
        boomAt(front.position, side, Math.min(LINE.from, backHand - PUSHED_AHEAD));
        along.subVectors(back.position, front.position);
        hinge.position.copy(front.position).lerp(back.position, 0.5);
        hinge.rotation.y = Math.atan2(along.x, along.z);
        line.scale.z = along.length() / LINE_LENGTH;
        pulled.copy(down).applyQuaternion(turned.copy(hinge.quaternion).invert());
        const hanging = clamp(side * Math.atan2(pulled.x, -pulled.y), 0, WIDEST_SWING);
        const brushed = passing * smooth(0.5 + 2 * side * across);
        line.rotation.z = side * THREE.MathUtils.lerp(hanging, -BRUSHED_ASIDE, brushed);
      }
    },
  };
}
