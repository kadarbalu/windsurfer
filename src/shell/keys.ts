/** The key's name in lower case, or undefined for browser shortcuts such as Alt+Left, which are left alone. */
export const nameOf = (event: KeyboardEvent) =>
  event.altKey || event.ctrlKey || event.metaKey ? undefined : event.key.toLowerCase();

/** Does what a key does once for each press, and tells whether it does anything. */
export function press(event: KeyboardEvent, presses: ReadonlyMap<string, () => void>) {
  const act = presses.get(nameOf(event) ?? '');
  if (!act) return false;
  event.preventDefault();
  // Holding the key down repeats it, which would flicker.
  if (!event.repeat) act();
  return true;
}

/** The keys held down at any moment. */
export function createHeldKeys(): ReadonlySet<string> {
  const held = new Set<string>();
  addEventListener('keydown', (event) => {
    const name = nameOf(event);
    if (name) held.add(name);
  });
  addEventListener('keyup', (event) => held.delete(event.key.toLowerCase()));
  // A key released in another window never reports it.
  addEventListener('blur', () => held.clear());
  return held;
}
