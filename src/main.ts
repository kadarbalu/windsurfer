import { createCruise, type CruiseState } from './cruise/cruise';
import { createControls } from './shell/controls';
import { createFrameRate } from './shell/frameRate';
import { createSailingDisplay } from './shell/sailingDisplay';
import { createSound } from './sound/sound';
import { createView } from './view/view';

declare global {
  interface Window {
    /** Read-only look at the running cruise, for the browser check. */
    game: { readonly state: CruiseState; readonly viewDirection: number };
  }
}

/** A longer gap than this, such as a stalled tab, is skipped and not sailed through. */
const LONGEST_FRAME_SECONDS = 0.1;

const canvas = document.querySelector('canvas')!;
const cruise = createCruise({ seed: Date.now() });
const view = createView(canvas);
const frameRate = createFrameRate(canvas);
const display = createSailingDisplay();
const sound = createSound();
const controls = createControls(canvas, {
  look: view.look,
  toggleDisplay: display.toggle,
  toggleMute: sound.toggleMute,
});
window.game = {
  get state() {
    return cruise.state;
  },
  get viewDirection() {
    return view.direction;
  },
};

const resize = () => view.resize(innerWidth, innerHeight, devicePixelRatio);
addEventListener('resize', resize);
resize();

let last = performance.now();
requestAnimationFrame(function frame(now) {
  frameRate.add((now - last) / 1000, view.triangles);
  const seconds = Math.min(Math.max(now - last, 0) / 1000, LONGEST_FRAME_SECONDS);
  last = now;
  cruise.advance(controls.takeIntent(), seconds);
  view.draw(cruise.state, seconds, controls.looking);
  display.update(cruise.state, view.direction);
  sound.update(cruise.state, seconds);
  requestAnimationFrame(frame);
});
