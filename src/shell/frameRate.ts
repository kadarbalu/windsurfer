const WINDOW_SECONDS = 5;
/** A gap longer than this means the page was held up, by its window or the computer, and not slow. */
const HELD_UP_SECONDS = 1;

/**
 * Shows how smoothly the game runs when the page's address ends in #fps: the average
 * over the last few seconds and the slowest frame among them.
 */
export function createFrameRate(canvas: HTMLCanvasElement) {
  const readout = document.createElement('output');
  readout.style.cssText =
    'position:fixed;top:12px;left:12px;padding:6px 12px;border-radius:8px;background:#06324acc;color:#fff;font:500 16px system-ui,sans-serif';
  readout.textContent = 'Measuring…';
  let frames: number[] = [];
  let total = 0;
  const startOver = () => {
    frames = [];
    total = 0;
  };
  const show = () => {
    startOver();
    if (location.hash === '#fps') document.body.append(readout);
    else readout.remove();
  };
  addEventListener('hashchange', show);
  show();

  return {
    add(seconds: number, triangles: number) {
      if (!readout.isConnected) return;
      if (seconds > HELD_UP_SECONDS) return startOver();
      frames.push(seconds);
      total += seconds;
      if (total < WINDOW_SECONDS) return;
      const average = Math.round(frames.length / total);
      const slowest = Math.round(Math.max(...frames) * 1000);
      readout.textContent = `${average} frames per second · slowest frame ${slowest} ms · ${canvas.width} × ${canvas.height} · ${Math.round(triangles / 1000)}k triangles`;
      startOver();
    },
  };
}
