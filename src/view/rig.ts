import * as THREE from 'three';
import { clamp, degrees, easing, smooth, wrapAngle } from '../angles';
import type { Stance } from '../cruise/changingSides';
import { TURN_RATE, type CruiseState } from '../cruise/cruise';
import { createBoard } from './board';
import { BOARDS, type BoardDesign } from './boards';
import { createBody, type BodyModel } from './body';
import { createBoom } from './boom';
import type { Daylight } from './daylight';
import { MAST_FOOT } from './mastFoot';
import type { RigShadow } from './rigShadow';
import { createSail } from './sailcloth';
import { SAILS, type SailColours } from './sails';
import { boomAt, createMast, mastAt } from './spars';
import { createWindsurfer } from './windsurfer';

const FLOAT_HEIGHT = 0.05;
const FULL_LEAN = degrees(11);
/** How much further the sail leans while planing. */
const PLANING_LEAN = degrees(5);
/** While planing the board rides this much higher, nose up. */
const PLANING_HEIGHT = 0.17;
const PLANING_PITCH = degrees(7);
const LIFT_SECONDS = 0.45;
/** Within about this angle of the board's middle the sail is passing from one side to the other. */
const SAIL_AMIDSHIPS = 0.2;
/** The sail never hangs quite flat, because a shape without any thickness can't be lit. */
const LEAST_BELLY = 0.001;
/** How far the rig banks into the tightest turn. */
const FULL_BANK = degrees(9);
const BANK_SECONDS = 0.3;

/** The rig with the windsurfer riding it, placed from the state of the cruise. */
export function createRig(scene: THREE.Scene, daylight: Daylight, bodyModel: BodyModel, rigShadow: RigShadow) {
  // A scene within the scene, so that its shadow can be drawn without going through the whole island.
  const rig = new THREE.Scene();
  const swingingSail = new THREE.Group();
  swingingSail.position.copy(MAST_FOOT);
  const { sail: cloth, window: film, paint } = createSail(daylight);
  const { boom, hangLines } = createBoom(daylight);
  swingingSail.add(cloth, createMast(), boom);
  const windsurfer = createWindsurfer(createBody(bodyModel, daylight));
  // All of them from the start, so that another one shows at once.
  const boards = BOARDS.map((design) => ({ design, ...createBoard(daylight, design) }));
  rig.add(...boards.map(({ board }) => board), swingingSail, windsurfer.figure);
  rigShadow.castBy(rig, { underwater: boards.map(({ fin }) => fin), clear: film });
  scene.add(rig);

  const chooseSail = (sail: SailColours) => {
    paint(sail);
    windsurfer.dress(sail);
  };
  chooseSail(SAILS[0]!);
  const chooseBoard = (chosen: BoardDesign) => {
    for (const { design, board } of boards) board.visible = design === chosen;
  };
  chooseBoard(BOARDS[0]!);

  const hands = [new THREE.Vector3(), new THREE.Vector3()] as const;
  const mastHolds = [new THREE.Vector3(), new THREE.Vector3()] as const;
  const windward = new THREE.Vector3();
  const down = new THREE.Vector3();
  const sailTurn = new THREE.Quaternion();
  let time = 0;
  /** 0 with the board in the water, 1 with it planing. */
  let lift = 0;
  /** How hard the rig is turning: -1 left, 1 right. */
  let turn = 0;
  let lastHeading: number | undefined;

  return {
    /** Gives the sail other colours, and the windsurfer clothes to match. */
    chooseSail,
    /** Puts another board under the windsurfer's feet. */
    chooseBoard,
    /** What the rig's shadow is drawn from. */
    figure: rig,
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
      const belly = sailSide * (0.35 + 0.65 * drive);
      cloth.scale.x = Math.abs(belly) < LEAST_BELLY ? LEAST_BELLY : belly;
      swingingSail.updateMatrix();

      const gybing = stance.move === 'gybe';
      // With the sail let out or square across the board, the hands hold the boom closer to the mast.
      const square = Math.max(0, Math.sin(sailAngle) * side) ** 4;
      const leaving = gybing ? smooth(4 * (1 - Math.abs(stance.across))) : 0;
      const inwards = Math.max(1 - state.sailIn, square + (1 - square) * leaving);
      const alongBoom = (hand: number) => 0.5 - 0.2 * inwards + hand * (0.42 - 0.12 * inwards);
      hands.forEach((hand, i) => boomAt(hand, -side, alongBoom(i)).applyMatrix4(swingingSail.matrix));
      sailTurn.copy(rig.quaternion).multiply(swingingSail.quaternion).invert();
      hangLines(down.set(0, -1, 0).applyQuaternion(sailTurn), alongBoom(1), stance.across);
      mastHolds.forEach((hold, i) => mastAt(hold, i).applyMatrix4(swingingSail.matrix));
      windward.set(-Math.cos(sailAngle) * side, 0, Math.sin(sailAngle) * side);
      if (gybing) {
        // The sail swings away over the nose, and they stay behind the mast with the wind at their back.
        windward.x = -Math.max(0, Math.cos(sailAngle)) * side;
        windward.z = Math.sqrt(1 - windward.x ** 2);
      }
      // How far the boom reaches over to the windsurfer.
      const crowding = Math.max(0, -Math.sin(sailAngle) * side);
      windsurfer.pose(hands, windward, { pull, lift, turn, crowding, mastHolds, stance });
    },
  };
}
