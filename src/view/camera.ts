import * as THREE from 'three';
import { clamp, degrees, wrapAngle } from '../angles';
import type { CruiseState } from '../cruise/cruise';

const DISTANCE = 7.5;
const REST_PITCH = degrees(13);
const FOLLOW_SECONDS = 0.6;
const RETURN_DELAY_SECONDS = 3;
const RETURN_SECONDS = 1.5;

/** Follows behind the windsurfer. The player can look around, and it drifts back a while after they let go. */
export function createChaseCamera() {
  const camera = new THREE.PerspectiveCamera(55, 1, 0.3, 9000);
  const target = new THREE.Vector3();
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
      const ease = (over: number) => 1 - Math.exp(-seconds / over);
      followed = wrapAngle(followed + wrapAngle(state.heading - followed) * ease(FOLLOW_SECONDS));
      sinceLook = looking ? 0 : sinceLook + seconds;
      if (sinceLook > RETURN_DELAY_SECONDS) {
        yaw -= yaw * ease(RETURN_SECONDS);
        pitch -= pitch * ease(RETURN_SECONDS);
      }

      const direction = followed + yaw;
      const elevation = REST_PITCH + pitch;
      target.set(state.position.x, 1.9, state.position.z);
      camera.position.set(
        target.x - Math.sin(direction) * Math.cos(elevation) * DISTANCE,
        target.y + Math.sin(elevation) * DISTANCE,
        target.z + Math.cos(direction) * Math.cos(elevation) * DISTANCE,
      );
      camera.lookAt(target);
    },
  };
}
