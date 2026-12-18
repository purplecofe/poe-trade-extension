// Load ext-test into real Chrome via Playwright and read the offscreen PoB result.
import { createRequire } from 'node:module'; import path from 'node:path'; import fs from 'node:fs';
const require = createRequire('C:/Users/user/Documents/poe-trade-extension/package.json');
const { chromium } = require('playwright');
const ext = path.resolve('ext-test'); const udd = path.resolve('chrome-profile-' + Date.now());
const ctx = await chromium.launchPersistentContext(udd, { channel: 'chrome', headless: false, args: ['--headless=new', `--disable-extensions-except=${ext}`, `--load-extension=${ext}`, '--disable-features=DisableLoadExtensionCommandLineSwitch', '--no-first-run'] });
const t0 = Date.now();
let sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 20000 }).catch(() => null);
if (!sw) { console.log(JSON.stringify({ error: 'extension did not load (no service worker)' })); await ctx.close(); process.exit(0); }
let st;
for (;;) { st = await sw.evaluate(() => chrome.storage.local.get(null)); if (st.status === 'done' || st.status === 'error' || Date.now() - t0 > 240000) break; await new Promise((r) => setTimeout(r, 500)); }
// memory of the offscreen renderer via CDP
let mem = null;
try { const b = ctx.browser ? null : null; const cdp = await ctx.newCDPSession(ctx.pages()[0] || await ctx.newPage()); const info = await cdp.send('SystemInfo.getProcessInfo').catch(() => null); mem = info; } catch {}
console.log(JSON.stringify({ wallMs: Date.now() - t0, ...st, procInfo: mem && mem.processInfo ? mem.processInfo.length : null }));
await ctx.close(); fs.rmSync(udd, { recursive: true, force: true });
