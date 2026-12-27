import type { Intent } from '../cruise/cruise';

const SAILING_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
const RADIANS_PER_PIXEL = 0.005;

/** Turns keys into sailing intent, and mouse drags into looking around. */
export function createControls(canvas: HTMLCanvasElement, look: (yaw: number, pitch: number) => void) {
  const held = new Set<string>();
  let dragging = false;

  addEventListener('keydown', (event) => {
    // Leave browser shortcuts such as Alt+Left alone.
    if (event.altKey || event.ctrlKey || event.metaKey || !SAILING_KEYS.includes(event.key)) return;
    event.preventDefault();
    held.add(event.key);
  });
  addEventListener('keyup', (event) => held.delete(event.key));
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
    get intent(): Intent {
      return { steer: axis('ArrowLeft', 'ArrowRight'), sail: axis('ArrowDown', 'ArrowUp') };
    },
    get looking() {
      return dragging;
    },
  };
}
