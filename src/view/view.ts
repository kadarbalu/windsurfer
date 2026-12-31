import * as THREE from 'three';
import { createChangingSides } from '../cruise/changingSides';
import type { CruiseState } from '../cruise/cruise';
import { createChaseCamera } from './camera';
import { createDaylight } from './daylight';
import { createDolphins } from './dolphins';
import { createDrawnSwell } from './drawnSwell';
import { createLand } from './land';
import { RICHNESS, type Richness } from './richness';
import { createRig } from './rig';
import { createSailboats } from './sailboats';
import { createSea } from './sea';
import { createSeagulls } from './seagulls';
import { createSky } from './sky';
import { createSpray } from './spray';
import { createTitleCamera } from './titleCamera';
import { createWake } from './wake';
import { createWaterChart } from './waterChart';

/** Draws the cruise, at first as a slow view behind the title. It only ever reads the state it is given. */
export function createView(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  const chase = createChaseCamera();
  const title = createTitleCamera();
  const daylight = createDaylight();
  const sky = createSky(scene, daylight);
  const swell = createDrawnSwell(createWaterChart());
  const sea = createSea(scene, swell, daylight);
  const land = createLand(scene);
  const wake = createWake(scene, swell, daylight);
  const changingSides = createChangingSides();
  const rig = createRig(scene, daylight);
  const spray = createSpray(scene, daylight);
  const sailboats = createSailboats(scene);
  const seagulls = createSeagulls(scene);
  const dolphins = createDolphins(scene, daylight);

  let size = { width: 1, height: 1, pixelRatio: 1 };
  let { sharpest, sharpness } = RICHNESS[0]!;
  const fit = () => {
    renderer.setPixelRatio(Math.min(size.pixelRatio, sharpest) * sharpness);
    renderer.setSize(size.width, size.height, false);
  };

  return {
    look: chase.look,
    setRichness(richness: Richness) {
      ({ sharpest, sharpness } = richness);
      land.setRichness(richness);
      sky.setRichness(richness);
      fit();
    },
    chooseSail: rig.chooseSail,
    /** Takes the camera from the title to its place behind the windsurfer. */
    leaveTitle: title.leave,
    /** How many triangles the last frame drew. */
    get triangles() {
      return renderer.info.render.triangles;
    },
    /** The compass direction the player is looking in, in radians. */
    get direction() {
      return chase.direction;
    },
    resize(width: number, height: number, pixelRatio: number) {
      size = { width, height, pixelRatio };
      fit();
      chase.camera.aspect = width / height;
      chase.camera.updateProjectionMatrix();
    },
    models: rig.models,
    /** PROTOTYPE: `from` and `to` place the camera beside the rig, in the board's own frame. */
    draw(state: CruiseState, seconds: number, looking: boolean, closeUp?: { from: number[]; to: number[]; zoom?: number }) {
      daylight.update(state);
      land.update(state, daylight);
      swell.update(state);
      sea.update(state, seconds);
      wake.update(state, seconds);
      rig.update(state, changingSides.update(state, seconds), seconds);
      spray.update(state, seconds);
      sailboats.update(state, daylight);
      seagulls.update(state);
      dolphins.update(state, seconds);
      chase.update(state, seconds, looking);
      title.update(chase.camera, state, seconds);
      if (closeUp) {
        const upright = new THREE.Matrix4().makeRotationY(-state.heading).setPosition(rig.group.position);
        chase.camera.position.fromArray(closeUp.from).applyMatrix4(upright);
        chase.camera.lookAt(new THREE.Vector3().fromArray(closeUp.to).applyMatrix4(upright));
      }
      sky.update(chase.camera.position, seconds);
      renderer.render(scene, chase.camera);
    },
  };
}
