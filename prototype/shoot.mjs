// PROTOTYPE, throwaway (issue #36): photographs each windsurfer in the same held moment. node prototype/shoot.mjs <folder> [views…]
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const [folder, ...only] = process.argv.slice(2);
await mkdir(folder, { recursive: true });
const DAY = 16;
const SUNSET = 19.3;
// `x` is flipped so that every view is from the windsurfer's own side.
const VIEWS = {
  sailing: [DAY],
  'sailing-sunset': [SUNSET],
  close: [DAY, { from: [2.1, 1.75, 1.75], to: [0.35, 1.05, 0.35] }],
  'close-sunset': [SUNSET, { from: [2.1, 1.75, 1.75], to: [0.35, 1.05, 0.35] }],
  front: [DAY, { from: [1.5, 1.6, -1.9], to: [0.35, 1.1, 0.35] }],
  hands: [DAY, { from: [0.75, 1.95, 1.35], to: [0.05, 1.3, 0.3] }],
  grip: [DAY, { from: [0.55, 1.5, -0.35], to: [0.12, 1.38, 0.35] }],
  under: [DAY, { from: [0.6, 1.1, 0.5], to: [0.1, 1.38, 0.5] }],
  head: [DAY, { from: [0.55, 1.75, -0.95], to: [0.6, 1.5, 0.35] }],
};
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (error) => console.log('ERROR', String(error)));
  page.on('console', (message) => message.type() === 'error' && console.log('ERROR', message.text()));
  await page.goto(`file://${fileURLToPath(new URL('../dist/index.html', import.meta.url))}`);
  await page.waitForFunction(() => window.prototype?.ready);
  await page.evaluate(() => window.prototype.ready);
  console.log(await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    return [gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER), JSON.stringify(window.prototype.triangles())].join(' ');
  }));
  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(9000);
  await page.evaluate(() => window.prototype.hold());
  const state = await page.evaluate(() => window.game.state);
  console.log('speed', state.speed.toFixed(1), 'sail angle', state.sailAngle.toFixed(2), 'planing', state.planing);
  const side = state.sailAngle > 0 ? -1 : 1;
  for (const [name, [time, view]] of Object.entries(VIEWS)) {
    if (only.length && !only.includes(name)) continue;
    const seen = view && { from: [view.from[0] * side, view.from[1], view.from[2]], to: [view.to[0] * side, view.to[1], view.to[2]] };
    for (const [i, model] of ['today', 'quaternius', 'makehuman'].entries()) {
      await page.keyboard.press(String(i + 1));
      const png = await page.evaluate(([t, v]) => (window.prototype.shoot(t, v), window.prototype.shoot(t, v)), [time, seen]);
      await writeFile(`${folder}/${name}-${model}.png`, Buffer.from(png.split(',')[1], 'base64'));
    }
  }
} finally {
  await browser.close();
}
