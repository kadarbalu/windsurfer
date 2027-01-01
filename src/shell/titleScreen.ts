import { clamp } from '../angles';
import type { BoardDesign } from '../view/boards';
import type { SailColours } from '../view/sails';
import { press } from './keys';
import { drawBoard, drawSail } from './pictures';

const FADE_SECONDS = 0.7;
const NO_3D =
  "This browser can't show 3D graphics, which Windsurfer needs. Try the latest version of Chrome, Edge, Firefox or Safari, and check that graphics acceleration is turned on in its settings.";

/** Fills a row with pictures to choose from. The first one is chosen. */
function createChoice<Item extends { readonly name: string }>(
  row: HTMLFieldSetElement,
  items: readonly Item[],
  draw: (item: Item) => string,
  choose: (item: Item) => void,
) {
  const inputs = items.map((item, i) => {
    const label = document.createElement('label');
    label.title = item.name;
    label.innerHTML = `<input type="radio" name="${row.id}" aria-label="${item.name}" ${i ? '' : 'checked'} />${draw(item)}`;
    row.append(label);
    const input = label.querySelector('input')!;
    input.addEventListener('change', () => choose(item));
    return input;
  });
  return {
    /** Where in the row the chosen item is. */
    get place() {
      return inputs.findIndex(({ checked }) => checked);
    },
    /** Chooses the item at a place in the row. */
    goTo(place: number) {
      inputs[place]!.checked = true;
      if (row.contains(document.activeElement)) inputs[place]!.focus();
      choose(items[place]!);
    },
  };
}

/** The title, the choice of sails and boards, and the way to begin, over the view of the island. */
export function createTitleScreen() {
  const screen = document.querySelector<HTMLElement>('#title')!;
  const status = screen.querySelector('p')!;
  const choices = screen.querySelector<HTMLElement>('#choices')!;
  const button = screen.querySelector('button')!;

  return {
    /** Tells the player why there is no game. */
    explainNo3D() {
      status.textContent = NO_3D;
    },
    /** Lets the player choose a sail and a board, and begin. */
    open({
      sails,
      chooseSail,
      boards,
      chooseBoard,
      begin,
      toggleMute,
    }: {
      sails: readonly SailColours[];
      chooseSail: (sail: SailColours) => void;
      boards: readonly BoardDesign[];
      chooseBoard: (board: BoardDesign) => void;
      begin: () => void;
      toggleMute: () => void;
    }) {
      const listening = new AbortController();
      const sailChoice = createChoice(choices.querySelector('#sails')!, sails, drawSail, chooseSail);
      const boardChoice = createChoice(choices.querySelector('#boards')!, boards, drawBoard, chooseBoard);
      const stepSail = (by: number) => sailChoice.goTo(clamp(sailChoice.place + by, 0, sails.length - 1));
      const leave = () => {
        listening.abort();
        screen.inert = true;
        screen.style.transition = `opacity ${FADE_SECONDS}s`;
        screen.classList.add('leaving');
        setTimeout(() => screen.remove(), FADE_SECONDS * 1000);
        begin();
      };
      const presses = new Map([
        ['arrowleft', () => stepSail(-1)],
        ['arrowright', () => stepSail(1)],
        // One key for the whole row, so it goes round.
        ['b', () => boardChoice.goTo((boardChoice.place + 1) % boards.length)],
        ['enter', leave],
        [' ', leave],
        // Whoever pulls the sail in at once wants to go.
        ['arrowup', leave],
        ['m', toggleMute],
      ]);
      addEventListener('keydown', (event) => press(event, presses), { signal: listening.signal });
      button.addEventListener('click', leave, { signal: listening.signal });
      status.remove();
      choices.hidden = button.hidden = false;
    },
  };
}
