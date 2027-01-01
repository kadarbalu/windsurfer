import type * as THREE from 'three';
import type { CruiseState } from '../cruise/cruise';
import { between } from '../random';
import type { BoardDesign } from './boards';
import type { Daylight } from './daylight';
import { createDrops } from './drops';

const DROPS = 900;
const DROPS_PER_SECOND = 900;
const MIST_EVERY = 5;
/** Where the water breaks away from the board: from here behind the middle of the rig to this far before the tail, and this far inside the edge. */
const BREAKS_FROM = -0.1;
const BEFORE_TAIL = 0.1;
const INSIDE_EDGE = 0.045;

/** The water that flies off both sides of the board while it planes. */
export function createSpray(scene: THREE.Scene, daylight: Daylight) {
  const drops = createDrops(scene, daylight, DROPS, MIST_EVERY);
  let due = 0;

  /** Throws one drop from a rail of the board, as if it had left `ago` seconds ago. */
  function throwFromRail({ position, height, heading, speed }: CruiseState, { outline }: BoardDesign, ago: number) {
    const [forwardX, forwardZ] = [Math.sin(heading), -Math.cos(heading)];
    const side = Math.random() < 0.5 ? -1 : 1;
    const from = between(BREAKS_FROM, outline.tail - BEFORE_TAIL);
    const rail = side * (outline.halfWidth(from) - INSIDE_EDGE);
    const back = from + speed * ago;
    const outwards = side * between(0.6, 2.4);
    // The board drags the water along a little.
    const along = speed * between(0.15, 0.45);
    drops.throwDrop(
      {
        position: {
          x: position.x - forwardX * back - forwardZ * rail,
          y: height + 0.06,
          z: position.z - forwardZ * back + forwardX * rail,
        },
        velocity: {
          x: forwardX * along - forwardZ * outwards,
          y: between(1, 2.9),
          z: forwardZ * along + forwardX * outwards,
        },
        water: height,
      },
      ago,
    );
  }

  return {
    update(state: CruiseState, board: BoardDesign, seconds: number) {
      drops.update(seconds);
      due = state.planing ? due + DROPS_PER_SECOND * seconds : 0;
      for (; due >= 1; due--) throwFromRail(state, board, Math.random() * seconds);
    },
  };
}
