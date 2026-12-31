import { createCruise, type CruiseState, type Intent } from './cruise/cruise';
import { createControls } from './shell/controls';
import { createFrameRate } from './shell/frameRate';
import { createHeldKeys } from './shell/keys';
import { createSwitcher } from './shell/prototypeSwitcher';
import { createHints } from './shell/hints';
import { createPaceKeeper } from './shell/paceKeeper';
import { createSailingDisplay } from './shell/sailingDisplay';
import { createTitleScreen } from './shell/titleScreen';
import { createSound } from './sound/sound';
import { RICHNESS } from './view/richness';
import { SAILS } from './view/sails';
import { createView } from './view/view';

declare global {
  interface Window {
    /** Read-only look at the running game, for the browser check. */
    game: { readonly state: CruiseState; readonly viewDirection: number; readonly plainness: number };
  }
}

/** A longer gap than this, such as a stalled tab, is skipped and not sailed through. */
const LONGEST_FRAME_SECONDS = 0.1;
const WAITING: Intent = { steer: 0, sail: 0, waiting: true };

function canShow3D() {
  const context = document.createElement('canvas').getContext('webgl2');
  // Browsers allow only a few of these at a time.
  context?.getExtension('WEBGL_lose_context')?.loseContext();
  return context !== null;
}

function play(titleScreen: ReturnType<typeof createTitleScreen>) {
  const canvas = document.querySelector('canvas')!;
  const cruise = createCruise({ seed: Date.now() });
  const view = createView(canvas);
  const frameRate = createFrameRate(canvas);
  const pace = createPaceKeeper(RICHNESS.length - 1, (plainness) => view.setRichness(RICHNESS[plainness]!));
  const sound = createSound();
  // From the start, so that a key held while the cruise begins counts at once.
  const held = createHeldKeys();
  window.game = {
    get state() {
      return cruise.state;
    },
    get viewDirection() {
      return view.direction;
    },
    get plainness() {
      return pace.plainness;
    },
  };

  const resize = () => {
    view.resize(innerWidth, innerHeight, devicePixelRatio);
    pace.forget();
  };
  addEventListener('resize', resize);
  resize();

  /** What the player sails with, once the title is gone. */
  let sailing: ReturnType<typeof beginSailing> | undefined;
  function beginSailing() {
    view.leaveTitle();
    const display = createSailingDisplay();
    const controls = createControls(canvas, held, {
      look: view.look,
      toggleDisplay: display.toggle,
      toggleMute: sound.toggleMute,
    });
    return { display, controls, hints: createHints() };
  }

  /** When the last frame was drawn, or undefined if none was since the page last showed. */
  let last: number | undefined;
  document.addEventListener('visibilitychange', () => {
    last = undefined;
    pace.forget();
  });
  createSwitcher(view.models.show);
  // PROTOTYPE: holds one moment still, so that every windsurfer is seen in the same one.
  let held_: CruiseState | undefined;
  Object.assign(window, {
    prototype: {
      ready: view.models.ready,
      triangles: view.models.triangles,
      hold: () => void (held_ = { ...cruise.state }),
      letGo: () => void (held_ = undefined),
      shoot(timeOfDay: number, closeUp?: { from: number[]; to: number[] }) {
        view.draw({ ...held_!, timeOfDay }, 0, false, closeUp);
        return canvas.toDataURL('image/png');
      },
    },
  });
  requestAnimationFrame(function frame(now) {
    requestAnimationFrame(frame);
    if (held_) return void (last = undefined);
    if (document.hidden) return;
    const gap = last === undefined ? 0 : Math.max(now - last, 0) / 1000;
    last = now;
    const seconds = Math.min(gap, LONGEST_FRAME_SECONDS);
    if (gap > 0) {
      frameRate.add(gap, view.triangles);
      pace.add(gap);
    }
    cruise.advance(sailing?.controls.takeIntent() ?? WAITING, seconds);
    view.draw(cruise.state, seconds, sailing?.controls.looking ?? false);
    sailing?.display.update(cruise.state, view.direction);
    sailing?.hints.update(seconds);
    sound.update(cruise.state, seconds);
  });

  titleScreen.open(SAILS, {
    chooseSail: view.chooseSail,
    begin: () => (sailing = beginSailing()),
    toggleMute: sound.toggleMute,
  });
}

const titleScreen = createTitleScreen();
if (canShow3D()) {
  // Building the island takes a moment, so let the title show first.
  requestAnimationFrame(() => setTimeout(() => play(titleScreen)));
} else titleScreen.explainNo3D();
