// End-to-end probe of the Enchanted Flower Ritual with a scripted fake webcam
// (see make_ritual_feed.py). Logs every stage change and saves screenshots.
// usage: NODE_PATH=<global node_modules> node scripts/e2e/ritual.mjs <ritual.y4m> <out_dir> [loop_seconds=30]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const [feed, outDir, loopS = '30'] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const base = process.env.URL ?? 'http://127.0.0.1:5173/';
const browser = await chromium.launch({
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${feed}`, '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: Number(process.env.W ?? 1440), height: Number(process.env.H ?? 860) } });
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}?debug${process.env.GPU ? '' : '&cpu'}`);
await page.getByRole('button', { name: /enter my world/i }).click();
await page.waitForFunction(() => window.__enchante?.inspect().state.phase === 'running', null, { timeout: 90000 });
const skip = page.getByRole('button', { name: /skip/i });
if (await skip.count()) await skip.first().click();
await page.evaluate(() => window.__enchante.selectTrick('ritual'));

// start at the beginning of the feed loop
const L = Number(loopS);
await page.waitForFunction((L) => (document.querySelector('video').currentTime % L) < 0.3, L, { timeout: (L + 5) * 1000, polling: 50 });
await page.evaluate(() => window.__enchante.resetScene());
const t0 = Date.now();
let last = '';
const shots = new Set();
while (Date.now() - t0 < (L + 2) * 1000) {
  const s = await page.evaluate(() => {
    const i = window.__enchante.inspect();
    return {
      wand: i.wand,
      ritual: i.ritual,
      step: i.ritualStep,
      flower: i.flower,
      bloom: Math.round(i.bloom * 100),
      tiara: i.tiara,
      gesture: i.state.gesture,
      status: i.state.trickStatus.text,
      hands: `${i.hands.left ? 'L:' + i.hands.left.shape : '-'} ${i.hands.right ? 'R:' + i.hands.right.shape : '-'}`,
      head: !!i.head,
      fps: i.state.fps,
    };
  });
  const key = `${s.wand}|${s.ritual}|${s.flower}|${Math.floor(s.bloom / 25)}|${s.tiara}|${s.gesture}|${s.hands}`;
  if (key !== last) {
    console.log(`${((Date.now() - t0) / 1000).toFixed(1).padStart(5)}s  wand=${s.wand} stage=${s.ritual}(${s.step + 1}) flower=${s.flower} bloom=${s.bloom}% tiara=${s.tiara} head=${s.head} hands=[${s.hands}] gesture="${s.gesture ?? ''}" fps=${s.fps}\n        status: ${s.status}`);
    last = key;
  }
  const shot = s.tiara ? 'tiara' : s.bloom >= 100 ? 'bloomed' : s.bloom > 30 ? 'blooming' : s.flower ? `bud-${s.flower}` : s.wand === 'ready' ? 'wand' : null;
  if (shot && !shots.has(shot)) {
    shots.add(shot);
    await page.waitForTimeout(shot === 'tiara' ? 6500 : shot === 'wand' ? 300 : 120);
    await page.screenshot({ path: `${outDir}/${String(shots.size).padStart(2, '0')}-${shot.replace(/\s+/g, '_')}.png` });
  }
  await page.waitForTimeout(150);
}
console.log('errors:', errors.filter((e) => !e.includes('INFO')).slice(0, 10));
await browser.close();
