const SHOWN_SECONDS = 14;
const FADE_SECONDS = 1.5;

const HINTS = [
  ['↑', 'pull the sail in to go'],
  ['↓', 'let it out to stop'],
  ['← →', 'steer'],
  ['drag', 'look around'],
  ['R', 'back to the start'],
  ['H', 'hide wind and speed'],
  ['M', 'mute'],
];

/** Shows the controls for the first seconds of a cruise. */
export function createHints() {
  const hints = document.createElement('ul');
  hints.id = 'hints';
  hints.style.transition = `opacity ${FADE_SECONDS}s`;
  hints.innerHTML = HINTS.map(([key, what]) => `<li><kbd>${key}</kbd> ${what}</li>`).join('');
  document.body.append(hints);
  let shown = 0;

  return {
    update(seconds: number) {
      if (!hints.isConnected) return;
      shown += seconds;
      hints.classList.toggle('fading', shown > SHOWN_SECONDS);
      if (shown > SHOWN_SECONDS + FADE_SECONDS) hints.remove();
    },
  };
}
