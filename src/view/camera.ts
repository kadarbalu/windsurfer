import * as THREE from 'three';
import { clamp, degrees, easing, smooth, wrapAngle } from '../angles';
import type { CruiseState } from '../cruise/cruise';
import { island } from '../cruise/island';
import { distanceToArch } from './archRock';

const DISTANCE = 7.5;
const REST_PITCH = degrees(13);
const FOLLOW_SECONDS = 0.6;
/** The camera rises and falls with this share of the swell, and a little late, so the view stays calm. */
const SWELL_FOLLOWED = 0.6;
const SWELL_SECONDS = 0.5;
const RETURN_DELAY_SECONDS = 3;
const RETURN_SECONDS = 1.5;
/** How far the camera stays above land and still water, in metres. Over swell it is always higher than this. */
const HEADROOM = 1;
const GROUND_MARGIN = 4;
/** Over a boat the camera stays this high, which is above its furled sail, and it starts to rise this far off, in metres. */
const ABOVE_BOATS = 4.2;
const BOAT_MARGIN = 5;
/** How far off land the line from the camera to the windsurfer stays, in metres. */
const SIGHT_ROOM = 0.3;
const BACK_OFF_SECONDS = 0.8;

/** The highest ground at or this near to a point, because the drawn land can bulge above its true height. */
function groundAround(x: number, z: number, margin: number) {
  const spots = [[0, 0], [margin, 0], [-margin, 0], [0, margin], [0, -margin]] as const;
  return Math.max(0, ...spots.map(([dx, dz]) => island.elevationAt(x + dx, z + dz)));
}

/**
 * The longest reach from `target` along `direction`, up to `DISTANCE`, that ends well above land and water.
 * The view back to `target` may pass over something low, such as a quay, but not through land.
 */
function clearReach(target: THREE.Vector3, direction: THREE.Vector3) {
  let clear = 0;
  for (let reach = 0.25; reach <= DISTANCE; reach += 0.25) {
    const x = target.x + direction.x * reach;
    const z = target.z + direction.z * reach;
    const height = target.y + direction.y * reach;
    const toArch = distanceToArch(x, height, z);
    if (height < island.elevationAt(x, z) + SIGHT_ROOM || toArch < SIGHT_ROOM) break;
    // Close to the rig there is water all around, so a wall beside it is no reason to come closer.
    if (toArch > HEADROOM && height > groundAround(x, z, Math.min(GROUND_MARGIN, reach / 2)) + HEADROOM) clear = reach;
  }
  return clear;
}

/** Follows behind the windsurfer. The player can look around, and it drifts back a while after they let go. */
export function createChaseCamera() {
  const camera = new THREE.PerspectiveCamera(55, 1, 0.3, 9000);
  const target = new THREE.Vector3();
  const backwards = new THREE.Vector3();
  let reach = DISTANCE;
  let risen = 0;
  let followed: number | undefined;
  let yaw = 0;
  let pitch = 0;
  let sinceLook = Infinity;

  return {
    camera,
    get direction() {
      return wrapAngle((followed ?? 0) + yaw);
    },
    /** Turns the view by angles in radians. */
    look(yawBy: number, pitchBy: number) {
      yaw = wrapAngle(yaw + yawBy);
      pitch = clamp(pitch + pitchBy, degrees(-9), degrees(50));
      sinceLook = 0;
    },
    update(state: CruiseState, seconds: number, looking: boolean) {
      followed ??= state.heading;
      const ease = (over: number) => easing(seconds, over);
      followed = wrapAngle(followed + wrapAngle(state.heading - followed) * ease(FOLLOW_SECONDS));
      sinceLook = looking ? 0 : sinceLook + seconds;
      if (sinceLook > RETURN_DELAY_SECONDS) {
        yaw -= yaw * ease(RETURN_SECONDS);
        pitch -= pitch * ease(RETURN_SECONDS);
      }

      const direction = followed + yaw;
      const elevation = REST_PITCH + pitch;
      risen += (state.height * SWELL_FOLLOWED - risen) * ease(SWELL_SECONDS);
      target.set(state.position.x, 1.9 + risen, state.position.z);
      backwards.set(
        -Math.sin(direction) * Math.cos(elevation),
        Math.sin(elevation),
        Math.cos(direction) * Math.cos(elevation),
      );
      // Come closer at once when land is in the way, and back off gently afterwards.
      reach = Math.min(clearReach(target, backwards), reach + (DISTANCE - reach) * ease(BACK_OFF_SECONDS));
      camera.position.copy(target).addScaledVector(backwards, reach);
      const toBoat = island.nearestBoat(camera.position.x, camera.position.z).distance;
      camera.position.y = Math.max(camera.position.y, ABOVE_BOATS * smooth(1 - toBoat / BOAT_MARGIN));
      camera.lookAt(target);
    },
  };
}
