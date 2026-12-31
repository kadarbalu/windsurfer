import * as THREE from 'three';
import { clamp, degrees, easing, smooth, wrapAngle } from '../angles';
import type { Stance } from '../cruise/changingSides';
import { TURN_RATE, type CruiseState } from '../cruise/cruise';
import type { Daylight } from './daylight';
import { Limb } from './limb';
import { createModels } from './prototypeModels';
import { PANELS, SAILS, type SailColours } from './sails';
import { createWindsurfer } from './windsurfer';

const DECK_HEIGHT = 0.12;
const FLOAT_HEIGHT = 0.05;
const MAST_FOOT = new THREE.Vector3(0, DECK_HEIGHT, -0.15);
const MAST_HEIGHT = 4.5;
const BOOM_HEIGHT = 1.35;
const BOOM_LENGTH = 2.2;
/** Where a hand takes hold of the mast in a tack or gybe, below the boom and measured from the mast's foot. */
const MAST_HOLD_HEIGHT = 1.2;
const FULL_LEAN = degrees(11);
/** How much further the sail leans while planing. */
const PLANING_LEAN = degrees(5);
/** While planing the board rides this much higher, nose up. */
const PLANING_HEIGHT = 0.17;
const PLANING_PITCH = degrees(7);
const LIFT_SECONDS = 0.45;
/** Within about this angle of the board's middle the sail is passing from one side to the other. */
const SAIL_AMIDSHIPS = 0.2;
/** How far the rig banks into the tightest turn. */
const FULL_BANK = degrees(9);
const BANK_SECONDS = 0.3;

/** Paints each corner of a shape by where it is. */
function paintBy(shape: THREE.BufferGeometry, colourAt: (x: number, y: number, z: number) => THREE.Color) {
  const points = shape.getAttribute('position');
  const colours = new Float32Array(points.count * 3);
  for (let i = 0; i < points.count; i++) {
    colourAt(points.getX(i), points.getY(i), points.getZ(i)).toArray(colours, i * 3);
  }
  shape.setAttribute('color', new THREE.BufferAttribute(colours, 3));
}

const BOARD_LENGTH = 2.55;
const NOSE = -1.35;

/** Half the board's width at a distance from the nose, where 0 is the nose and 1 the tail. */
const halfWidth = (t: number) => 0.35 * Math.min(1, (t / 0.42) ** 0.55) * (1 - 0.42 * Math.max(0, (t - 0.5) / 0.5) ** 2);

function createBoard() {
  const lengthwise = 48;
  const around = 24;
  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= lengthwise; i++) {
    const t = i / lengthwise;
    const width = Math.max(halfWidth(t), 0.002);
    const thickness = 0.055 * Math.min(1, (t / 0.2) ** 0.5) * (i === lengthwise ? 0.75 : 1) + 0.002;
    const lift = 0.2 * Math.max(0, 1 - t / 0.45) ** 2;
    for (let j = 0; j <= around; j++) {
      const angle = (j / around) * Math.PI * 2;
      // A soft-edged rectangle: flat deck and bottom, rounded rails.
      const square = (n: number) => Math.sign(n) * Math.abs(n) ** 0.45;
      positions.push(square(Math.cos(angle)) * width, square(Math.sin(angle)) * thickness + 0.045 + lift, NOSE + t * BOARD_LENGTH);
      if (i < lengthwise && j < around) {
        const at = i * (around + 1) + j;
        indices.push(at, at + 1, at + around + 1, at + 1, at + around + 2, at + around + 1);
      }
    }
  }
  // Close the tail.
  const tail = lengthwise * (around + 1);
  for (let j = 1; j < around - 1; j++) indices.push(tail, tail + j, tail + j + 1);
  const hull = new THREE.BufferGeometry();
  hull.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  hull.setIndex(indices);
  hull.computeVertexNormals();
  const cream = new THREE.Color(0xfff4de);
  const coral = new THREE.Color(0xf2583e);
  const teal = new THREE.Color(0x14708a);
  paintBy(hull, (_x, _y, z) => {
    const t = (z - NOSE) / BOARD_LENGTH;
    return t < 0.2 ? coral : t > 0.24 && t < 0.28 ? teal : cream;
  });
  const board = new THREE.Group();
  board.add(new THREE.Mesh(hull, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, side: THREE.DoubleSide })));

  const grip = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.012, 1.05),
    new THREE.MeshStandardMaterial({ color: 0xcfe0dc, roughness: 1 }),
  );
  grip.position.set(0, 0.103, 0.42);
  board.add(grip);
  const strap = new THREE.TorusGeometry(0.085, 0.017, 8, 14, Math.PI);
  const strapMaterial = new THREE.MeshStandardMaterial({ color: 0x1d3550, roughness: 0.9 });
  for (const [x, z] of [[-0.17, 0.3], [0.17, 0.3], [-0.14, 0.8], [0.14, 0.8]] as const) {
    const footStrap = new THREE.Mesh(strap, strapMaterial);
    footStrap.position.set(x, 0.1, z);
    footStrap.rotation.y = Math.PI / 2;
    board.add(footStrap);
  }
  const fin = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.35, 4), strapMaterial);
  fin.scale.x = 0.15;
  fin.position.set(0, -0.15, 1.02);
  fin.rotation.x = Math.PI;
  board.add(fin);
  return board;
}

const SAIL_FOOT = 0.42;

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
    SAIL_FOOT + up * (MAST_HEIGHT - SAIL_FOOT) - 0.16 * back * (1 - up),
    back * sailWidth(up),
  );
};

/** The sail in its own frame: the mast stands at z = 0 and the boom runs along +z. */
function createSail(daylight: Daylight) {
  const rows = 40;
  const columns = 20;
  const positions: number[] = [];
  const indices: number[] = [];
  /** How many corners each panel has, from the foot up. */
  const corners: number[] = [];
  let bottom = 0;
  // The panels' levels fall on rows, so seams are clean.
  for (const { top } of PANELS) {
    // Panels don't share corners, so their colours meet in a clean seam.
    const first = positions.length / 3;
    const firstRow = Math.round(bottom * rows);
    const panelRows = Math.round(top * rows) - firstRow;
    for (let row = 0; row <= panelRows; row++) {
      for (let column = 0; column <= columns; column++) {
        positions.push(...sailPoint((firstRow + row) / rows, column / columns).toArray());
        if (row < panelRows && column < columns) {
          const at = first + row * (columns + 1) + column;
          indices.push(at, at + 1, at + columns + 1, at + 1, at + columns + 2, at + columns + 1);
        }
      }
    }
    corners.push(positions.length / 3 - first);
    bottom = top;
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const colours = new THREE.Float32BufferAttribute(new Float32Array(positions.length), 3);
  shape.setAttribute('color', colours);
  shape.setIndex(indices);
  shape.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.55 });
  // Thin cloth glows with the light that comes through it.
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uOnWhite = daylight.uniforms.uOnWhite;
    shader.fragmentShader = `uniform vec3 uOnWhite;\n${shader.fragmentShader}`.replace(
      '#include <emissivemap_fragment>',
      'totalEmissiveRadiance += diffuseColor.rgb * uOnWhite * 0.34;',
    );
  };
  const sail = new THREE.Group();
  sail.add(new THREE.Mesh(shape, material));

  const batten = new THREE.MeshStandardMaterial({ color: 0x24384a, roughness: 0.6 });
  for (const level of [0.175, 0.4, 0.5, 0.65, 0.78, 0.9]) {
    const curve = new THREE.CatmullRomCurve3(
      Array.from({ length: 9 }, (_, i) => sailPoint(level, i / 8)),
    );
    sail.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.011, 5), batten));
  }

  const paint = (chosen: SailColours) => {
    let at = 0;
    PANELS.forEach(({ colourOn }, i) => {
      const { r, g, b } = new THREE.Color(colourOn(chosen));
      for (const end = at + corners[i]!; at < end; at++) colours.setXYZ(at, r, g, b);
    });
    colours.needsUpdate = true;
  };
  return { sail, paint };
}

/** Two curved arms around the sail, joined at the mast and at the back. */
function createBoom(material: THREE.Material) {
  const boom = new THREE.Group();
  for (const side of [-1, 1]) {
    const arm = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.03, BOOM_HEIGHT, -0.04),
      new THREE.Vector3(side * 0.2, BOOM_HEIGHT, 0.4),
      new THREE.Vector3(side * 0.25, BOOM_HEIGHT, 1),
      new THREE.Vector3(side * 0.03, BOOM_HEIGHT, BOOM_LENGTH),
    ]);
    boom.add(new THREE.Mesh(new THREE.TubeGeometry(arm, 24, 0.018, 8), material));
  }
  return boom;
}

/** The rig with the windsurfer riding it, placed from the state of the cruise. */
export function createRig(scene: THREE.Scene, daylight: Daylight) {
  const rig = new THREE.Group();
  const swingingSail = new THREE.Group();
  swingingSail.position.copy(MAST_FOOT);
  const { sail: cloth, paint } = createSail(daylight);
  const carbon = new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.5 });
  const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const mast = new Limb(0.035, 0.018, carbon).stretch(at(0, 0, 0), at(0, MAST_HEIGHT + 0.04, 0));
  swingingSail.add(cloth, mast, createBoom(carbon));
  const windsurfer = createWindsurfer();
  rig.add(createBoard(), swingingSail, windsurfer.figure);
  scene.add(rig);
  const models = createModels(windsurfer.figure, rig);

  const chooseSail = (sail: SailColours) => {
    paint(sail);
    windsurfer.dress(sail);
    models.dress(sail);
  };
  chooseSail(SAILS[0]!);

  const hands = [new THREE.Vector3(), new THREE.Vector3()] as const;
  const mastHolds = [new THREE.Vector3(), new THREE.Vector3()] as const;
  const windward = new THREE.Vector3();
  let time = 0;
  /** 0 with the board in the water, 1 with it planing. */
  let lift = 0;
  /** How hard the rig is turning: -1 left, 1 right. */
  let turn = 0;
  let lastHeading: number | undefined;

  return {
    /** Gives the sail other colours, and the windsurfer clothes to match. */
    chooseSail,
    models,
    group: rig,
    update(state: CruiseState, stance: Stance, seconds: number) {
      time += seconds;
      lift += (Number(state.planing) - lift) * easing(seconds, LIFT_SECONDS);
      const turned = wrapAngle(state.heading - (lastHeading ?? state.heading));
      lastHeading = state.heading;
      const turning = seconds > 0 ? clamp(turned / seconds / TURN_RATE, -1, 1) : 0;
      turn += (turning - turn) * easing(seconds, BANK_SECONDS);

      // Planing, the board skips over the small waves instead of rocking with them.
      const skipping = lift * (0.6 * Math.sin(time * 11) + 0.4 * Math.sin(time * 17.3));
      rig.position.set(
        state.position.x,
        state.height + FLOAT_HEIGHT + 0.03 * Math.sin(time * 1.7) + PLANING_HEIGHT * lift + 0.012 * skipping,
        state.position.z,
      );
      rig.rotation.set(
        state.pitch + 0.015 * Math.sin(time * 1.3) + PLANING_PITCH * lift + 0.006 * skipping,
        -state.heading,
        -state.roll + 0.02 * Math.sin(time * 1.1) - FULL_BANK * turn,
        'YXZ',
      );

      const { sailAngle } = stance;
      // -1 to 1: which side the sail is on, passing smoothly through the middle, over the tail or the nose.
      const sailSide = clamp(Math.sin(sailAngle) / SAIL_AMIDSHIPS, -1, 1);
      // The side away from the windsurfer.
      const side = stance.across > 0 ? -1 : 1;
      // Nobody can hang on a sail that is in the middle or blown over to them, nor on their way around the mast.
      const hanging = clamp(sailSide * side, 0, 1) * Math.abs(stance.across);
      const drive = clamp(state.speed / state.wind.speed, 0, 1);
      const pull = drive * hanging;
      // Lean the sail and windsurfer against the wind.
      const lean = side * (pull * FULL_LEAN + hanging * lift * PLANING_LEAN);
      swingingSail.rotation.set(0, sailAngle, lean, 'ZYX');
      cloth.scale.x = sailSide * (0.35 + 0.65 * drive);
      swingingSail.updateMatrix();

      const gybing = stance.move === 'gybe';
      // With the sail let out or square across the board, the hands hold the boom closer to the mast.
      const square = Math.max(0, Math.sin(sailAngle) * side) ** 4;
      const leaving = gybing ? smooth(4 * (1 - Math.abs(stance.across))) : 0;
      const inwards = Math.max(1 - state.sailIn, square + (1 - square) * leaving);
      hands.forEach((hand, i) => {
        const alongBoom = 0.5 - 0.2 * inwards + i * (0.42 - 0.12 * inwards);
        hand.set(-side * 0.22, BOOM_HEIGHT, alongBoom).applyMatrix4(swingingSail.matrix);
      });
      mastHolds.forEach((hold, i) => hold.set(0, MAST_HOLD_HEIGHT - i * 0.12, 0).applyMatrix4(swingingSail.matrix));
      windward.set(-Math.cos(sailAngle) * side, 0, Math.sin(sailAngle) * side);
      if (gybing) {
        // The sail swings away over the nose, and they stay behind the mast with the wind at their back.
        windward.x = -Math.max(0, Math.cos(sailAngle)) * side;
        windward.z = Math.sqrt(1 - windward.x ** 2);
      }
      // How far the boom reaches over to the windsurfer.
      const crowding = Math.max(0, -Math.sin(sailAngle) * side);
      windsurfer.pose(hands, windward, { pull, lift, turn, time, crowding, mastHolds, stance });
      models.pose(windsurfer.joints);
    },
  };
}
