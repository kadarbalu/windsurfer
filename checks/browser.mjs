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
  const fetched = [];
  page.on('request', (request) => fetched.push(request.url()));
  // Listen in on whatever the page sends to the speakers.
  await page.addInitScript(() => {
    window.ears = [];
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (to, ...rest) {
      if (to === this.context.destination && this.context instanceof AudioContext) {
        const ear = new AnalyserNode(this.context, { fftSize: 32768 });
        connect.call(this, ear);
        window.ears.push(ear);
      }
      return connect.call(this, to, ...rest);
    };
  });
  await page.goto(`file://${pagePath}`);
  // Browsers don't let this key start sound. It has to come first, because the check's own calls count as a press.
  await page.keyboard.press('Shift');
  await page.waitForFunction(() => window.game);

  const cruise = () => page.evaluate(() => window.game.state);
  const shoot = (name) => page.screenshot({ path: `${output}${name}.png` });
  /** How loud the page is on average over the last moment, or undefined before it has any sound. */
  const loudness = () =>
    page.evaluate(() => {
      const [ear] = window.ears;
      if (!ear || ear.context.state !== 'running') return undefined;
      const samples = new Float32Array(ear.fftSize);
      ear.getFloatTimeDomainData(samples);
      return Math.sqrt(samples.reduce((sum, sample) => sum + sample ** 2, 0) / samples.length);
    });
  /** Long enough for a change to settle and fill the moment that `loudness` hears. */
  const listen = async () => {
    await page.waitForTimeout(1800);
    return loudness();
  };
  const title = page.getByRole('heading', { name: 'Windsurfer' });
  const hints = page.locator('#hints');
  await page.getByRole('button', { name: 'Start sailing' }).waitFor();
  const start = await cruise();
  await shoot('title');
  assert.equal(await page.evaluate(() => window.ears.length), 0, 'no sound is started before a key or click');
  assert.ok(await title.isVisible(), 'the title shows first');

  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  assert.ok(await page.getByRole('radio', { name: 'Bougainvillea' }).isChecked(), 'the arrows choose another sail');

  const board = () => page.evaluate(() => window.game.board);
  const chosenBoard = (name) => page.getByRole('radio', { name }).isChecked();
  assert.ok(await chosenBoard('Freeride'), 'the freeride is chosen at first');
  assert.equal(await board(), 'Freeride', 'and it is the one behind the title');
  for (const name of ['Wave', 'Longboard', 'Freeride']) {
    await page.keyboard.press('b');
    assert.ok(await chosenBoard(name), `B goes on to the next board (${name})`);
    assert.equal(await board(), name, 'the board behind the title changes at once');
  }
  await page.getByTitle('Longboard').click();
  assert.ok(await chosenBoard('Longboard'), 'clicking a board chooses it');
  assert.equal(await board(), 'Longboard', 'and shows it behind the title');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowRight');
  assert.ok(await page.getByRole('radio', { name: 'Bougainvillea' }).isChecked(), 'the arrows still choose the sail after that');
  assert.ok(await chosenBoard('Longboard'), 'and leave the board alone');
  await shoot('boards');

  for (const [width, height] of [[320, 568], [375, 667], [568, 320], [667, 375], [1440, 525], [1440, 601]]) {
    await page.setViewportSize({ width, height });
    const outside = await page.evaluate(() =>
      [...document.querySelectorAll('#title h1, #title legend, #title label, #title button')]
        .filter((part) => {
          const { left, top, right, bottom } = part.getBoundingClientRect();
          return left < 0 || top < 0 || right > innerWidth || bottom > innerHeight;
        })
        .map((part) => part.textContent.trim() || part.title),
    );
    assert.deepEqual(outside, [], `the whole title fits in a window of ${width} by ${height}`);
  }
  await page.setViewportSize({ width: 960, height: 540 });

  assert.deepEqual((await cruise()).position, start.position, 'the rig waits behind the title');
  assert.equal(await hints.count(), 0, 'the controls show only once the cruise begins');
  await page.keyboard.down('ArrowUp');
  await hints.waitFor();
  await title.waitFor({ state: 'detached' });
  assert.equal(await board(), 'Longboard', 'the cruise begins with the chosen board');
  await shoot('hints');

  // Still held since it began the cruise.
  await page.waitForFunction(() => window.game.state.speed > 3, null, { timeout: 60_000 });
  await page.keyboard.up('ArrowUp');
  const sailing = await cruise();
  assert.ok(sailing.position.x > start.position.x + 1, 'the rig moves when the sail is pulled in');

  await page.keyboard.down('ArrowRight');
  await page.waitForFunction((heading) => window.game.state.heading > heading + 0.3, sailing.heading, { timeout: 60_000 });
  await page.keyboard.up('ArrowRight');
  await shoot('sailing');

  // A browser under a script never hides its page, so say that it is hidden.
  const hide = (hidden) => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
    document.dispatchEvent(new Event('visibilitychange'));
  };
  await page.evaluate(hide, true);
  const paused = await cruise();
  await page.waitForTimeout(1500);
  assert.equal((await cruise()).time, paused.time, 'the cruise pauses while the page is hidden');
  await page.evaluate(hide, false);
  await page.waitForFunction((time) => window.game.state.time !== time, paused.time, { polling: 'raf' });
  const resumed = await cruise();
  assert.ok(resumed.time - paused.time < 0.35, `it resumes where it paused (${resumed.time - paused.time} s later)`);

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

  // This browser draws without a graphics card, so the picture has to become plainer.
  await page.waitForFunction(() => window.game.plainness > 0, null, { timeout: 60_000 });

  const heard = await listen();
  assert.ok(heard > 0.001, `sound plays after the first key (${heard})`);
  await page.keyboard.press('m');
  const muted = await listen();
  assert.ok(muted < heard / 100, `M mutes the sound (${muted} after ${heard})`);
  await page.keyboard.press('m');
  const restored = await listen();
  assert.ok(restored > heard / 4, `M restores the sound (${restored} after ${heard})`);

  await page.keyboard.press('r');
  await page.waitForFunction((x) => Math.abs(window.game.state.position.x - x) < 1, start.position.x, { timeout: 10_000 });
  await shoot('returned');
  const atRest = await listen();

  await page.keyboard.down('ArrowUp');
  // It can take most of a minute for a gust to come.
  await page.waitForFunction(() => window.game.state.planing, null, { timeout: 180_000 });
  const gliding = await loudness(); // The moment before, at the same speed.
  await page.keyboard.up('ArrowUp');
  const planing = await listen(); // The board lifts and the spray flies meanwhile.
  assert.ok(gliding > atRest * 2, `speed is louder than lying still (${gliding} against ${atRest})`);
  assert.ok(planing > gliding * 1.3, `planing is louder than gliding just as fast (${planing} against ${gliding})`);
  await shoot('planing');
  // They go by the cruise's own time, which passes slowly here, and planing may begin before it is up.
  await hints.waitFor({ state: 'detached', timeout: 120_000 });
  await page.keyboard.down('ArrowDown');
  await page.waitForFunction(() => !window.game.state.planing, null, { timeout: 60_000 });
  await page.keyboard.up('ArrowDown');

  // Look at the drawing alone, without the text over it.
  await page.addStyleTag({ content: '#sailing-display { display: none }' });
  const { colours, sailPixels } = await page.evaluate(async (png) => {
    const image = await createImageBitmap(await (await fetch(png)).blob());
    const context = new OffscreenCanvas(image.width, image.height).getContext('2d');
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, image.width, image.height);
    const seen = new Set();
    let sailPixels = 0;
    for (let i = 0; i < data.length; i += 4) {
      // Only the sail chosen and the windsurfer's matching clothes are this pink.
      if (data[i] > data[i + 1] * 1.5 && data[i + 2] > data[i + 1] * 1.3) sailPixels++;
      seen.add(((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4));
    }
    return { colours: seen.size, sailPixels };
  }, `data:image/png;base64,${(await page.locator('canvas').screenshot()).toString('base64')}`);
  assert.ok(colours > 40, `the picture isn't blank (${colours} colours)`);
  // The clothes alone make about 700.
  assert.ok(sailPixels > 4000, `the chosen sail is in the picture (${sailPixels} pixels)`);
  assert.deepEqual(problems, [], 'the page runs without errors');
  const elsewhere = fetched.filter((url) => !/^(data|blob):/.test(url) && url !== `file://${pagePath}`);
  assert.deepEqual(elsewhere, [], 'the page is complete in itself and calls no servers');
  await page.close();

  const pageWithout3D = await browser.newPage({ viewport: { width: 960, height: 540 } });
  pageWithout3D.on('pageerror', (error) => problems.push(String(error)));
  await pageWithout3D.addInitScript(() => (HTMLCanvasElement.prototype.getContext = () => null));
  await pageWithout3D.goto(`file://${pagePath}`);
  await pageWithout3D.getByText("can't show 3D").waitFor({ timeout: 5000 });
  assert.deepEqual(problems, [], 'a browser without 3D gets a message and no errors');
  console.log(`Browser check passed. Screenshots are in ${output}`);
} finally {
  await browser.close();
}
