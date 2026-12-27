import { clamp } from '../angles';
import { panelsOf, type SailColours } from '../view/sails';

const FADE_MILLISECONDS = 800;
const NO_3D =
  "This browser can't show 3D graphics, which Windsurfer needs. Try the latest version of Chrome, Edge, Firefox or Safari, and check that graphics acceleration is turned on in its settings.";

/** A small picture of a sail, as wide at each height as the real one looks. */
function drawSail(sail: SailColours) {
  let bottom = 0;
  const stripes = panelsOf(sail).map(({ top, colour }) => {
    const stripe = `<rect y="${100 - top * 100}" width="50" height="${(top - bottom) * 100 + 0.5}" fill="#${colour.toString(16).padStart(6, '0')}" />`;
    bottom = top;
    return stripe;
  });
  const id = `sail-${sail.name.toLowerCase()}`;
  return `<svg viewBox="0 0 50 100" aria-hidden="true">
    <clipPath id="${id}"><path d="M2 100 L2 0 L14 1 C34 28 46 58 46 72 L42 95 Z" /></clipPath>
    <g clip-path="url(#${id})">${stripes.reverse().join('')}</g>
  </svg>`;
}

/** The title, the choice of sails and the way to begin, over the view of the island. */
export function createTitleScreen() {
  const screen = document.querySelector<HTMLElement>('#title')!;
  const status = screen.querySelector('p')!;
  const choice = screen.querySelector('fieldset')!;
  const button = screen.querySelector('button')!;

  return {
    /** Tells the player why there is no game. */
    explainNo3D() {
      status.textContent = NO_3D;
    },
    /** Lets the player choose a sail and begin. */
    open(
      sails: readonly SailColours[],
      { chooseSail, begin, toggleMute }: { chooseSail: (sail: SailColours) => void; begin: () => void; toggleMute: () => void },
    ) {
      const listening = new AbortController();
      const inputs = sails.map((sail, i) => {
        const label = document.createElement('label');
        label.title = sail.name;
        label.innerHTML = `<input type="radio" name="sail" aria-label="${sail.name}" ${i ? '' : 'checked'} />${drawSail(sail)}`;
        choice.append(label);
        const input = label.querySelector('input')!;
        input.addEventListener('change', () => chooseSail(sail));
        return input;
      });
      const step = (by: number) => {
        const next = clamp(inputs.findIndex(({ checked }) => checked) + by, 0, sails.length - 1);
        inputs[next]!.checked = true;
        chooseSail(sails[next]!);
      };
      const leave = () => {
        listening.abort();
        screen.inert = true;
        screen.classList.add('leaving');
        setTimeout(() => screen.remove(), FADE_MILLISECONDS);
        begin();
      };
      const presses = new Map([
        ['arrowleft', () => step(-1)],
        ['arrowright', () => step(1)],
        ['enter', leave],
        [' ', leave],
        // Whoever pulls the sail in at once wants to go.
        ['arrowup', leave],
        ['m', toggleMute],
      ]);
      addEventListener(
        'keydown',
        (event) => {
          if (event.altKey || event.ctrlKey || event.metaKey) return;
          const press = presses.get(event.key.toLowerCase());
          if (!press) return;
          event.preventDefault();
          if (!event.repeat) press();
        },
        { signal: listening.signal },
      );
      button.addEventListener('click', leave, { signal: listening.signal });
      status.remove();
      choice.hidden = button.hidden = false;
    },
  };
}
