// End-to-end check: real app + real MediaPipe models, driven by a fake webcam.
// usage: NODE_PATH=... node scripts/e2e/run.mjs <feed.y4m> <trick|-> <seconds> <outPrefix>
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const [feed, trick = '-', secs = '6', out = 'out'] = process.argv.slice(2);
const browser = await chromium.launch({
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
    `--use-file-for-fake-video-capture=${feed}`, '--autoplay-policy=no-user-gesture-required',
    '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 860 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto(process.env.URL ?? 'http://localhost:5173/?debug');
await page.getByRole('button', { name: /enter my world/i }).click();
await page.waitForFunction(() => window.__enchante?.inspect().state.phase === 'running', null, { timeout: 90000 });
const skip = page.getByRole('button', { name: /skip/i });
if (await skip.count()) await skip.first().click();
if (process.env.SETTINGS) await page.evaluate((j) => window.__enchante.setSettings(JSON.parse(j)), process.env.SETTINGS);
if (trick !== '-') await page.evaluate((t) => window.__enchante.selectTrick(t), trick);
const samples = [];
const t0 = Date.now();
while (Date.now() - t0 < Number(secs) * 1000) {
  await page.waitForTimeout(Number(process.env.EVERY ?? 250));
  const s = await page.evaluate(() => {
    const i = window.__enchante.inspect();
    return { t: performance.now() | 0, L: i.hands.left?.shape ?? null, R: i.hands.right?.shape ?? null,
      gesture: i.state.gesture ?? i.state.lastGesture ?? null, wand: i.hasWand, flower: i.flower,
      vanish: i.vanish, head: !!i.head, particles: i.particles, seg: i.segmentation, status: i.state.trickStatus ?? null,
      ptr: i.pointer && [Math.round(i.pointer.x), Math.round(i.pointer.y)], hold: +i.holdProgress.toFixed(2), bloom: +i.bloom.toFixed(2), cd: i.clapDistance && +i.clapDistance.toFixed(2), Rp: i.hands.right && [Math.round(i.hands.right.palm.x), Math.round(i.hands.right.size)],
      Lp: i.hands.left && [Math.round(i.hands.left.palm.x), Math.round(i.hands.left.palm.y), Math.round(i.hands.left.size)] };
  });
  samples.push(s);
}
await page.screenshot({ path: `${out}.png` });
const state = await page.evaluate(() => window.__enchante.inspect().state);
console.log(JSON.stringify({ samples, state, errors }, null, 0));
await browser.close();
