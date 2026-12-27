import * as THREE from 'three';
import { degrees, easing, smooth, wrapAngle } from '../angles';
import type { CruiseState } from '../cruise/cruise';

/** Where the camera stands from the rig, as a compass bearing, and how far it sways to either side of that. */
const BEARING = degrees(236);
const SWAY = degrees(24);
const SWAY_SECONDS = 110;
const DISTANCE = 10.5;
const HEIGHT = 2.6;
/**
 * How far to the side of the rig and how high it looks, in metres. The rig then leaves room for the title.
 * In a narrow window it looks less far aside, by this much for each time the window is as wide as it is high.
 */
const LOOKS_ASIDE = 3.4;
const ASIDE_FOR_WIDTH = 1.9;
const LOOKS_AT_HEIGHT = 2.7;
/** The camera follows the swell this slowly. */
const SWELL_SECONDS = 1.5;
/** How long the camera takes to come round behind the windsurfer when the cruise begins. */
const LEAVE_SECONDS = 3;

/** A slow view of the island with the rig before it, which hands over to the camera behind the windsurfer. */
export function createTitleCamera() {
  const target = new THREE.Vector3();
  const gaze = new THREE.Vector3();
  let time = 0;
  let risen = 0;
  /** How far round the rig it is to the camera under way. Followed from frame to frame, so it never changes sides. */
  let round = 0;
  /** Undefined until the cruise begins, and then the seconds since. */
  let leaving: number | undefined;

  return {
    /** Begins to hand over. */
    leave() {
      leaving ??= 0;
    },
    /** Moves a camera that stands where it will be when the cruise is under way. */
    update(camera: THREE.PerspectiveCamera, { position, height }: CruiseState, seconds: number) {
      if (leaving !== undefined && leaving >= LEAVE_SECONDS) return;
      time += seconds;
      if (leaving !== undefined) leaving += seconds;
      risen += (height - risen) * easing(seconds, SWELL_SECONDS);
      const left = smooth((leaving ?? 0) / LEAVE_SECONDS);

      const bearing = BEARING + SWAY * Math.sin((time / SWAY_SECONDS) * Math.PI * 2);
      const aside = Math.min(LOOKS_ASIDE, ASIDE_FOR_WIDTH * camera.aspect);
      target.set(
        position.x + Math.cos(bearing) * aside,
        LOOKS_AT_HEIGHT + risen,
        position.z + Math.sin(bearing) * aside,
      );

      const [eastwards, southwards] = [camera.position.x - position.x, camera.position.z - position.z];
      const chaseAway = Math.hypot(eastwards, southwards);
      // The camera under way looks at a point over the rig. Moving on to that keeps the rig in view.
      camera.getWorldDirection(gaze);
      gaze.multiplyScalar(chaseAway / Math.hypot(gaze.x, gaze.z)).add(camera.position);
      target.lerp(gaze, left);

      // Go round the rig and not through it.
      const chaseBearing = Math.atan2(eastwards, -southwards);
      round += wrapAngle(chaseBearing - bearing - round);
      const around = bearing + round * left;
      const away = DISTANCE + (chaseAway - DISTANCE) * left;
      camera.position.set(
        position.x + Math.sin(around) * away,
        HEIGHT + risen + (camera.position.y - HEIGHT - risen) * left,
        position.z - Math.cos(around) * away,
      );
      camera.lookAt(target);
    },
  };
}
