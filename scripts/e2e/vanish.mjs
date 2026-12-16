// Vanishing-spell check with a real segmentation model: dissolve, stay invisible,
// reappear — and measure whether ANY trace of the person remains while vanished.
// Ground truth: the feed's first 2 s are the empty room (saved next to the feed as .bg.png).
// usage: NODE_PATH=... node scripts/e2e/vanish.mjs <vanish.y4m> <out_dir>   (dev server on :5173)
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [feed, out] = process.argv.slice(2);
const bgRef = 'data:image/png;base64,' + fs.readFileSync(feed.replace(/\.y4m$/, '.bg.png')).toString('base64');
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${feed}`] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errors = []; p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await p.goto('http://127.0.0.1:5173/?debug&cpu');
await p.getByRole('button', { name: /enter my world/i }).click();
await p.waitForFunction(() => window.__enchante?.inspect().state.phase === 'running', null, { timeout: 90000 });
const t0 = Date.now();
const skip = p.getByRole('button', { name: /skip/i }); if (await skip.count()) await skip.first().click();
await p.evaluate(() => { window.__enchante.execute({ type: 'set-quality', quality: 'high' }); window.__enchante.execute({ type: 'select-spell', spell: 'vanish' }); });
// metric: inside the eroded person mask, how far is the output from (a) the live frame (b) the empty room
const metric = async (ref) => { for (let i = 0; i < 5; i++) { try { return await metric1(ref); } catch { await p.waitForTimeout(50); } } return 'failed'; };
const metric1 = (ref) => p.evaluate(async (ref) => {
  const e = window.__enchante; const v = e.tricks.vanish; const seg = e.seg; const src = e.segSource;
  if (!seg || !src) return null;
  const W = v.comp.vw, H = v.comp.vh;
  const grab = (img) => { const c = new OffscreenCanvas(W, H); const g = c.getContext('2d'); g.drawImage(img, 0, 0, W, H); return g.getImageData(0, 0, W, H).data; };
  const im = new Image(); im.src = ref; await im.decode();
  const out = grab(v.comp.out), fr = grab(src), bg = grab(im);
  let n = 0, dFrame = 0, dBg = 0, frBg = 0;
  for (let y = 4; y < seg.height - 4; y++) for (let x = 4; x < seg.width - 4; x++) {
    let core = true; for (const [a, b2] of [[-4,0],[4,0],[0,-4],[0,4]]) if (seg.mask[(y+b2)*seg.width + x + a] < 0.9) core = false;
    if (!core) continue;
    const px = Math.floor(x / seg.width * W), py = Math.floor(y / seg.height * H), o = (py * W + px) * 4;
    let a1 = 0, a2 = 0, a3 = 0; for (let c = 0; c < 3; c++) { a1 += Math.abs(out[o+c]-fr[o+c]); a2 += Math.abs(out[o+c]-bg[o+c]); a3 += Math.abs(fr[o+c]-bg[o+c]); }
    dFrame += a1/3; dBg += a2/3; frBg += a3/3; n++;
  }
  return { phase: v.phase, corePixels: n, outVsLive: +(dFrame/n).toFixed(1), outVsEmptyRoom: +(dBg/n).toFixed(1), liveVsEmptyRoom: +(frBg/n).toFixed(1), hidden: v.comp.hidden, coverage: +v.comp.coverage.toFixed(2) };
}, ref);
await p.waitForTimeout(Math.max(0, 6500 - (Date.now() - t0)));
const st = async (l) => console.log(l, JSON.stringify(await p.evaluate(() => { const i = window.__enchante.inspect(); return { status: i.state.trickStatus.text, fps: i.state.fps, particles: i.particles }; })));
await st('ready');
await p.locator('canvas').first().screenshot({ path: `${out}/0-visible.png` });
console.log('m-visible', JSON.stringify(await metric(bgRef)));
console.log(JSON.stringify(await p.evaluate(() => window.__enchante.execute({ type: 'vanish' }))));
for (const [ms, name] of [[600, '1-dissolve'], [1200, '2-dissolve'], [1900, '3-dissolve']]) { await p.waitForTimeout(ms === 600 ? 600 : 650); await p.locator('canvas').first().screenshot({ path: `${out}/${name}.png` }); await st(name); }
await p.waitForTimeout(1500);
await p.locator('canvas').first().screenshot({ path: `${out}/4-vanished.png` });
await st('vanished');
for (let i = 0; i < 4; i++) { console.log('m-vanished', JSON.stringify(await metric(bgRef))); await p.waitForTimeout(1500); }
await p.locator('canvas').first().screenshot({ path: `${out}/5-vanished-later.png` });
console.log(JSON.stringify(await p.evaluate(() => window.__enchante.execute({ type: 'reappear' }))));
for (const [ms, name] of [[700, '6-appear'], [700, '7-appear']]) { await p.waitForTimeout(ms); await p.locator('canvas').first().screenshot({ path: `${out}/${name}.png` }); }
await p.waitForTimeout(1500);
await p.locator('canvas').first().screenshot({ path: `${out}/8-back.png` });
console.log('m-back', JSON.stringify(await metric(bgRef)));
console.log('elapsed', Date.now() - t0, 'errors', errors);
await b.close();
