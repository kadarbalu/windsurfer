// Opens the built page in a real browser and plays it for a few seconds.
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const pagePath = fileURLToPath(new URL('../dist/index.html', import.meta.url));
const output = fileURLToPath(new URL('./output/', import.meta.url));
await mkdir(output, { recursive: true });

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  const problems = [];
  page.on('pageerror', (error) => problems.push(String(error)));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.goto(`file://${pagePath}`);
  await page.waitForFunction(() => window.windsurfer);

  const cruise = () => page.evaluate(() => window.windsurfer.state);
  const shoot = (name) => page.screenshot({ path: `${output}${name}.png` });
  const start = await cruise();
  await shoot('start');

  await page.keyboard.down('ArrowUp');
  await page.waitForFunction(() => window.windsurfer.state.speed > 3, null, { timeout: 60_000 });
  await page.keyboard.up('ArrowUp');
  const sailing = await cruise();
  assert.ok(sailing.position.x > start.position.x + 1, 'the rig moves when the sail is pulled in');

  await page.keyboard.down('ArrowRight');
  await page.waitForFunction((heading) => window.windsurfer.state.heading > heading + 0.3, sailing.heading, { timeout: 60_000 });
  await page.keyboard.up('ArrowRight');
  await shoot('sailing');

  await page.mouse.move(480, 270);
  await page.mouse.down();
  await page.mouse.move(700, 270, { steps: 4 });
  await shoot('looking');
  await page.mouse.up();

  // A blank picture has one colour; this one has sea, sky, sail and board.
  const colours = await page.evaluate(async (png) => {
    const image = await createImageBitmap(await (await fetch(png)).blob());
    const context = new OffscreenCanvas(image.width, image.height).getContext('2d');
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, image.width, image.height);
    const seen = new Set();
    for (let i = 0; i < data.length; i += 4) seen.add(((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4));
    return seen.size;
  }, `data:image/png;base64,${(await page.locator('canvas').screenshot()).toString('base64')}`);
  assert.ok(colours > 40, `the picture isn't blank (${colours} colours)`);
  assert.deepEqual(problems, [], 'the page runs without errors');
  console.log(`Browser check passed. Screenshots are in ${output}`);
} finally {
  await browser.close();
}
