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
  await page.waitForFunction(() => window.game);

  const cruise = () => page.evaluate(() => window.game.state);
  const shoot = (name) => page.screenshot({ path: `${output}${name}.png` });
  const start = await cruise();
  await shoot('start');

  await page.keyboard.down('ArrowUp');
  await page.waitForFunction(() => window.game.state.speed > 3, null, { timeout: 60_000 });
  await page.keyboard.up('ArrowUp');
  const sailing = await cruise();
  assert.ok(sailing.position.x > start.position.x + 1, 'the rig moves when the sail is pulled in');

  await page.keyboard.down('ArrowRight');
  await page.waitForFunction((heading) => window.game.state.heading > heading + 0.3, sailing.heading, { timeout: 60_000 });
  await page.keyboard.up('ArrowRight');
  await shoot('sailing');

  const ahead = await page.evaluate(() => window.game.viewDirection);
  await page.mouse.move(480, 270);
  await page.mouse.down();
  await page.mouse.move(700, 270, { steps: 4 });
  await page.waitForFunction((before) => window.game.viewDirection < before - 0.5, ahead, { timeout: 10_000 });
  await shoot('looking');
  await page.mouse.up();

  // While still looking aside: the arrow and speed have to match what the rig feels.
  const shown = await page.evaluate(() => {
    const { state, viewDirection } = window.game;
    const display = document.querySelector('#sailing-display');
    const arrow = new DOMMatrix(getComputedStyle(display.querySelector('.arrow')).transform);
    // The arrow is drawn pointing up the screen, which is where the player looks.
    const across = arrow.c * -1;
    const ahead = arrow.d;
    const goingTo = state.wind.from + Math.PI;
    return {
      arrow: [across, ahead],
      wind: [Math.sin(goingTo - viewDirection), Math.cos(goingTo - viewDirection)],
      speed: display.querySelector('.speed').textContent,
      sailing: `${Math.round(state.speed * 3.6)} km/h`,
    };
  });
  shown.arrow.forEach((part, i) => assert.ok(Math.abs(part - shown.wind[i]) < 0.02, `the arrow matches the wind (${JSON.stringify(shown)})`));
  assert.equal(shown.speed, shown.sailing, "the speed shown is the rig's");

  const display = page.locator('#sailing-display');
  await page.keyboard.press('h');
  assert.equal(await display.isVisible(), false, 'H hides the display');
  await page.keyboard.press('h');
  assert.equal(await display.isVisible(), true, 'H shows it again');

  await page.keyboard.press('r');
  await page.waitForFunction((x) => Math.abs(window.game.state.position.x - x) < 1, start.position.x, { timeout: 10_000 });
  await shoot('returned');

  await page.keyboard.down('ArrowUp');
  // It can take most of a minute for a gust to come.
  await page.waitForFunction(() => window.game.state.planing, null, { timeout: 180_000 });
  await page.keyboard.up('ArrowUp');
  await page.waitForTimeout(1500); // For the board to lift and the spray to fly.
  await shoot('planing');
  await page.keyboard.down('ArrowDown');
  await page.waitForFunction(() => !window.game.state.planing, null, { timeout: 60_000 });
  await page.keyboard.up('ArrowDown');

  // Look at the drawing alone, without the text over it.
  await page.addStyleTag({ content: 'p, #sailing-display { display: none }' });
  const { colours, sailPixels } = await page.evaluate(async (png) => {
    const image = await createImageBitmap(await (await fetch(png)).blob());
    const context = new OffscreenCanvas(image.width, image.height).getContext('2d');
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, image.width, image.height);
    const seen = new Set();
    let sailPixels = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] > data[i + 1] * 1.5 && data[i] > data[i + 2] * 1.5) sailPixels++;
      seen.add(((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4));
    }
    return { colours: seen.size, sailPixels };
  }, `data:image/png;base64,${(await page.locator('canvas').screenshot()).toString('base64')}`);
  assert.ok(colours > 40, `the picture isn't blank (${colours} colours)`);
  assert.ok(sailPixels > 500, `the red sail is in the picture (${sailPixels} pixels)`);
  assert.deepEqual(problems, [], 'the page runs without errors');
  console.log(`Browser check passed. Screenshots are in ${output}`);
} finally {
  await browser.close();
}
