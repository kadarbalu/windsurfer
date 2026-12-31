// PROTOTYPE, throwaway (issue #36): photographs a tack, one held moment at a time. node prototype/tack.mjs <folder>
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
const folder = process.argv[2];
await mkdir(folder, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (error) => console.log('ERROR', String(error)));
await page.goto(`file://${fileURLToPath(new URL('../dist/index.html', import.meta.url))}`);
await page.waitForFunction(() => window.prototype?.ready);
await page.evaluate(() => window.prototype.ready);
await page.keyboard.down('ArrowUp');
await page.waitForTimeout(6000);
const off = () => page.evaluate(() => Math.sin(window.game.state.heading - window.game.state.wind.from));
const start = await off();
await page.keyboard.down(start > 0 ? 'ArrowLeft' : 'ArrowRight');
await page.waitForFunction((s) => Math.sin(window.game.state.heading - window.game.state.wind.from) * s < 0, start, { polling: 'raf', timeout: 20000 });
for (const moment of ['tack1', 'tack2', 'tack3']) {
  await page.waitForTimeout(300);
  await page.evaluate(() => window.prototype.hold());
  for (const [i, model] of ['today', 'quaternius', 'makehuman'].entries()) {
    await page.keyboard.press(String(i + 1));
    const view = { from: [-0.3, 2.3, -3.2], to: [0, 1.1, 0] };
    const png = await page.evaluate((v) => (window.prototype.shoot(16, v), window.prototype.shoot(16, v)), view);
    await writeFile(`${folder}/${moment}-${model}.png`, Buffer.from(png.split(',')[1], 'base64'));
  }
  await page.evaluate(() => window.prototype.letGo());
}
await browser.close();
