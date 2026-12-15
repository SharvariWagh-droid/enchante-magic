// Usage: node scripts/e2e/shot.mjs <url> <out.png> [width] [height]
import { createRequire } from 'node:module';
// Uses the machine's Playwright (global install) — not a project dependency.
const { chromium } = createRequire(import.meta.url)('playwright');
const [url, out, w = '1400', h = '700'] = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(url);
await page.waitForFunction(() => document.title === 'ready', null, { timeout: 15000 }).catch(() => {});
await page.screenshot({ path: out, fullPage: true });
console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no console errors');
await browser.close();
