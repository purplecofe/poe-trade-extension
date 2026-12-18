// End-to-end check of the PoB try-on feature in the real, loaded extension:
// SW -> offscreen document -> worker -> wasm PoB, driven through the trade page UI.
// Usage: npm run build && node scripts/e2e-pob.mjs   (needs `npx playwright install chromium`)
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildMockTradeHtml, getServiceWorker, launchExtensionContext } from './e2e-interactive.mjs';
import { encodePobCode } from './pob/export-code.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURES = path.join(ROOT, 'tests', 'fixtures');
const SCREENSHOT_DIR = process.env.E2E_SCREENSHOT_DIR || null;
const TRADE_URL = 'https://www.pathofexile.com/trade2/search/poe2/Conquerors%20of%20Wraeclast/PobSlug';
const BUILD = 'pob-build-warrior.xml';

const readJson = async (name) => JSON.parse(await fs.readFile(path.join(FIXTURES, name), 'utf8'));

async function main() {
  const [{ cases }, golden, ninja, xml] = await Promise.all([
    readJson('pob-trade-items.json'),
    readJson('pob-engine-golden.json'),
    readJson('poe-ninja-league.json'),
    fs.readFile(path.join(FIXTURES, BUILD), 'utf8')
  ]);
  const entries = cases.map((c, i) => ({
    id: `pob_${i}`,
    listing: { price: { type: '~b/o', amount: 1, currency: 'exalted' } },
    item: { ...c.item, id: `pob_${i}`, baseType: c.item.baseType || c.item.typeLine }
  }));
  const base = golden.builds[BUILD].base.stats;

  const userDataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'poe2zh-e2e-pob-'));
  const checks = [];
  const timings = {};
  const check = (name, ok, detail = '') => checks.push({ name, ok: Boolean(ok), detail });
  let context = null;

  try {
    context = await launchExtensionContext(userDataDir);
    const sw = await getServiceWorker(context);
    const hasEngine = () => sw.evaluate(() => chrome.offscreen.hasDocument());

    await context.route('https://www.pathofexile.com/**', async (route) => {
      const url = route.request().url();
      if (url.includes('/api/trade2/fetch/')) {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ result: entries }) });
      } else if (url.includes('/trade2/')) {
        await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: buildMockTradeHtml() });
      } else {
        await route.abort();
      }
    });
    await context.route('https://poe.ninja/poe2/api/**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ninja.data) })
    );

    const pageErrors = [];
    const openTradePage = async () => {
      const page = await context.newPage();
      page.on('pageerror', (e) => pageErrors.push(e.message));
      await page.goto(TRADE_URL, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('.resultset > div.row[data-id]', { timeout: 15000 });
      return page;
    };
    const shot = async (page, name) => {
      if (!SCREENSHOT_DIR) return;
      await page.waitForTimeout(300); // let the 0.22s drawer slide-in finish
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, `${name}.png`) });
    };
    if (SCREENSHOT_DIR) await fs.mkdir(SCREENSHOT_DIR, { recursive: true });

    // 1. No build saved: no engine.
    let page = await openTradePage();
    await page.waitForTimeout(1500);
    check('no build: engine not started', !(await hasEngine()));

    // 2. Import an export code through the side panel.
    await page.click('button.toggle-tab');
    await page.click('button[data-k="tab:pob"]');
    await page.fill('textarea[data-k="pob-code"]', 'https://pobb.in/abc');
    await page.click('button[data-k="pob-import"]');
    await page.waitForSelector('.pob-error', { timeout: 10000 });
    check('link instead of code is rejected', (await page.textContent('.pob-error')).includes('連結'));

    await page.fill('textarea[data-k="pob-code"]', encodePobCode(xml));
    const t0 = Date.now();
    await page.click('button[data-k="pob-import"]');
    await page.waitForSelector('.pob-stats', { timeout: 60000 });
    timings.importColdMs = Date.now() - t0;
    const summaryText = await page.textContent('.pob-stats');
    check('build summary shows native-PoB DPS', summaryText.includes(Math.round(base.TotalDPS).toLocaleString('en-US')), summaryText);
    await shot(page, 'pob-1-imported');

    // 3. Closing the last trade tab frees the engine.
    await page.close();
    await new Promise((r) => setTimeout(r, 1500));
    check('engine closes when no trade tab is open', !(await hasEngine()));

    // 4. Opening a trade page preloads the saved build (cold start).
    page = await openTradePage();
    await page.waitForTimeout(1500);
    check('preload on open: engine running', await hasEngine());

    // 5. Removing the build stops the engine.
    await page.click('button.toggle-tab');
    await page.click('button[data-k="tab:pob"]');
    await page.click('button[data-k="pob-clear"]');
    await page.click('button[data-k="pob-clear"]');
    await page.waitForSelector('textarea[data-k="pob-code"]', { timeout: 5000 });
    check('remove build: engine stopped', !(await hasEngine()));

    check('no page errors', pageErrors.length === 0, pageErrors.join('; '));
  } finally {
    if (context) await context.close();
    await fs.rm(userDataDir, { recursive: true, force: true });
  }

  const failed = checks.filter((c) => !c.ok);
  console.log(JSON.stringify({ timings, checks }, null, 2));
  if (failed.length) {
    console.error(`${failed.length} check(s) failed`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
