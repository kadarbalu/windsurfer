import { toDegrees } from '../angles';
import type { CruiseState } from '../cruise/cruise';

const KMH_PER_METRE_A_SECOND = 3.6;

/** The small wind arrow and speed in the corner of the screen. */
export function createSailingDisplay() {
  const display = document.createElement('section');
  display.id = 'sailing-display';
  display.setAttribute('aria-label', 'Wind and speed');
  display.innerHTML = `
    <svg viewBox="-50 -50 100 100" width="64" height="64" aria-hidden="true">
      <circle r="46" fill="none" stroke="currentColor" stroke-opacity="0.45" stroke-width="3" />
      <path class="arrow" d="M0 -36 L18 -6 L6 -10 L6 34 L-6 34 L-6 -10 L-18 -6 Z" fill="currentColor" />
    </svg>
    <dl>
      <dt>Wind</dt><dd class="wind"></dd>
      <dt>Speed</dt><dd class="speed"></dd>
    </dl>`;
  document.body.append(display);
  const arrow = display.querySelector('.arrow')!;
  const wind = display.querySelector('.wind')!;
  const speed = display.querySelector('.speed')!;
  const inKmh = (metresPerSecond: number) => `${Math.round(metresPerSecond * KMH_PER_METRE_A_SECOND)} km/h`;

  return {
    /** Hides the display, or shows it again. */
    toggle() {
      display.hidden = !display.hidden;
    },
    /** `viewDirection` is where the player looks. Up on the arrow is away from them. */
    update(state: CruiseState, viewDirection: number) {
      if (display.hidden) return;
      // The arrow points where the wind is going.
      const downwind = state.wind.from + Math.PI - viewDirection;
      arrow.setAttribute('transform', `rotate(${toDegrees(downwind).toFixed(1)})`);
      wind.textContent = inKmh(state.wind.speed);
      speed.textContent = inKmh(state.speed);
    },
  };
}
