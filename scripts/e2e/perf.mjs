// Performance probe: runs the real app with a fake webcam and reports the
// frame-time breakdown for several modes and effect levels.
// usage: NODE_PATH=<global node_modules> node scripts/e2e/perf.mjs <feed.y4m> <modes,comma> [seconds] [cpu|gpu]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const [feed, modes = 'wand', secs = '8', delegate = 'cpu'] = process.argv.slice(2);
const levels = (process.env.LEVELS ?? 'high').split(',');
const base = process.env.URL ?? 'http://127.0.0.1:5173/';
const browser = await chromium.launch({
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${feed}`],
});
const page = await browser.newPage({ viewport: { width: Number(process.env.W ?? 1440), height: Number(process.env.H ?? 860) } });
const errors = [];
page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('INFO') && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}?debug${delegate === 'cpu' ? '&cpu' : ''}`);
await page.getByRole('button', { name: /enter my world/i }).click();
await page.waitForFunction(() => window.__enchante?.inspect().state.phase === 'running', null, { timeout: 90000 });
const skip = page.getByRole('button', { name: /skip/i });
if (await skip.count()) await skip.first().click();
const rows = [];
for (const level of levels) {
  for (const mode of modes.split(',')) {
    await page.evaluate(([m, l]) => { window.__enchante.setIntensity(l); window.__enchante.selectTrick(m); }, [mode, level]);
    await page.waitForTimeout(2500); // settle
    const a = await page.evaluate(() => ({ p: { ...window.__enchante.inspect().perf }, t: performance.now() }));
    await page.waitForTimeout(Number(secs) * 1000);
    const b = await page.evaluate(() => { const i = window.__enchante.inspect(); return { p: i.perf, t: performance.now(), particles: i.particles, canvas: i.canvas, quality: i.state.quality }; });
    const sec = (b.t - a.t) / 1000;
    const r = (x) => Math.round(x * 10) / 10;
    rows.push({
      level, mode, effective: b.quality,
      renderFps: r((b.p.frames - a.p.frames) / sec),
      visionFps: r((b.p.visionFrames - a.p.visionFrames) / sec),
      handsMs: r(b.p.hands), poseMs: r(b.p.pose), segMs: r(b.p.seg), logicMs: r(b.p.logic), renderMs: r(b.p.render),
      particles: b.particles, canvas: `${b.canvas.w}x${b.canvas.h}`,
    });
  }
}
console.table(rows);
console.log('errors:', JSON.stringify(errors));
await browser.close();
