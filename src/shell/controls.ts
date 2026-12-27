import type { Intent } from '../cruise/cruise';

const SAILING_KEYS = ['arrowleft', 'arrowright', 'arrowup', 'arrowdown'];
const RADIANS_PER_PIXEL = 0.005;

/** Turns keys into sailing intent or a change of display or sound, and mouse drags into looking around. */
export function createControls(
  canvas: HTMLCanvasElement,
  {
    look,
    toggleDisplay,
    toggleMute,
  }: { look: (yaw: number, pitch: number) => void; toggleDisplay: () => void; toggleMute: () => void },
) {
  const held = new Set<string>();
  let returning = false;
  let dragging = false;

  /** Keys that do one thing for each press. */
  const presses = new Map([
    ['r', () => (returning = true)],
    ['h', toggleDisplay],
    ['m', toggleMute],
  ]);

  const nameOf = (event: KeyboardEvent) => event.key.toLowerCase();

  addEventListener('keydown', (event) => {
    // Leave browser shortcuts such as Alt+Left alone.
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const name = nameOf(event);
    const press = presses.get(name);
    if (press) {
      // Holding the key down repeats it, which would flicker.
      if (!event.repeat) press();
    } else if (SAILING_KEYS.includes(name)) held.add(name);
    else return;
    event.preventDefault();
  });
  addEventListener('keyup', (event) => held.delete(nameOf(event)));
  // A key released in another window never reports it.
  addEventListener('blur', () => held.clear());

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    dragging = true;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    // The scenery follows the hand, so the view turns the other way.
    if (dragging) look(-event.movementX * RADIANS_PER_PIXEL, -event.movementY * RADIANS_PER_PIXEL);
  });
  canvas.addEventListener('lostpointercapture', () => (dragging = false));

  const axis = (negative: string, positive: string) => Number(held.has(positive)) - Number(held.has(negative));
  return {
    /** What the player wants now. Taking it uses up a press of the return key. */
    takeIntent(): Intent {
      const returnToStart = returning;
      returning = false;
      return {
        steer: axis('arrowleft', 'arrowright'),
        sail: axis('arrowdown', 'arrowup'),
        returnToStart,
      };
    },
    get looking() {
      return dragging;
    },
  };
}
