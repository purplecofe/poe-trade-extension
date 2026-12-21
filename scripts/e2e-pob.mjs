// End-to-end check of the PoB try-on feature in the real, loaded extension:
// SW -> offscreen document -> worker -> wasm PoB, driven through the trade page's 比較 buttons.
// Usage: npm run build && node scripts/e2e-pob.mjs   (needs `npx playwright install chromium`)
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildMockTradeHtml, getServiceWorker, launchExtensionContext } from './e2e-interactive.mjs';
import { encodePobCode } from './pob/export-code.mjs';
import { formatPct, summarizePobResult } from '../src/core/pob-delta.js';
import { tradeItemToPobText } from '../src/core/pob-item.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURES = path.join(ROOT, 'tests', 'fixtures');
const SCREENSHOT_DIR = process.env.E2E_SCREENSHOT_DIR || null;
const TRADE_URL = 'https://www.pathofexile.com/trade2/search/poe2/Conquerors%20of%20Wraeclast/PobSlug';
const BUILD = 'pob-build-warrior.xml';
const OTHER_BUILD = 'pob-build-duelist-set2.xml';
const ROW = '.resultset > div.row[data-id]';
const BUTTON = '.poe2zh-pob-compare';
const WIDTHS = [1024, 1280, 1920]; // 1024: narrowest width at which the mock's three columns still fit
const BROWSE_MS = 8000; // how long a user looks at the results before the first click

const readJson = async (name) => JSON.parse(await fs.readFile(path.join(FIXTURES, name), 'utf8'));
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

async function main() {
  const [{ cases }, golden, ninja, xml, otherXml] = await Promise.all([
    readJson('pob-trade-items.json'),
    readJson('pob-engine-golden.json'),
    readJson('poe-ninja-league.json'),
    fs.readFile(path.join(FIXTURES, BUILD), 'utf8'),
    fs.readFile(path.join(FIXTURES, OTHER_BUILD), 'utf8')
  ]);
  const entries = cases.map((c, i) => ({
    id: `pob_${i}`,
    listing: { price: { type: '~b/o', amount: 1, currency: 'exalted' } },
    item: { ...c.item, id: `pob_${i}`, baseType: c.item.baseType || c.item.typeLine }
  }));
  const ids = entries.filter((e) => tradeItemToPobText(e.item)).map((e) => e.id);
  // What each row's button should end up showing after its click, from native-PoB golden values.
  const base = golden.builds[BUILD].base.stats;
  const expected = Object.fromEntries(
    cases.map((c, i) => {
      const s = summarizePobResult(base, golden.builds[BUILD].items.find((it) => it.id === c.why));
      return [`pob_${i}`, s.status === 'ok' ? `DPS ${formatPct(s.best.dps)}EHP ${formatPct(s.best.ehp)}` : s.status];
    })
  );

  const userDataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'poe2zh-e2e-pob-'));
  const checks = [];
  const timings = {};
  const check = (name, ok, detail = '') => checks.push({ name, ok: Boolean(ok), detail });
  let context = null;

  try {
    context = await launchExtensionContext(userDataDir);
    const sw = await getServiceWorker(context);
    const hasEngine = () => sw.evaluate(() => chrome.offscreen.hasDocument());
    const waitForEngine = (running) =>
      sw.evaluate(async (want) => {
        for (let i = 0; i < 100 && (await chrome.offscreen.hasDocument()) !== want; i++) {
          await new Promise((r) => setTimeout(r, 50));
        }
        return chrome.offscreen.hasDocument();
      }, running);
    // Count the compare requests that reach the service worker, the only way to the engine.
    // A restarted worker loses the counter and reads null, which fails the checks instead of passing them.
    await sw.evaluate(() => {
      self.__pobCompareEntries = [];
      chrome.runtime.onMessage.addListener((message) => {
        if (message?.type === 'POB_COMPARE') self.__pobCompareEntries.push(message.entries.length);
      });
    });
    const compares = () => sw.evaluate(() => self.__pobCompareEntries ?? null);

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
      await page.waitForSelector(ROW, { timeout: 15000 });
      return page;
    };
    // [row id, data-state, label] for every button, in row order.
    const buttons = (page) =>
      page.$$eval(BUTTON, (els) =>
        els.map((b) => [b.closest('.row').getAttribute('data-id'), b.getAttribute('data-state'), b.textContent])
      );
    const waitForButtons = (page, state) =>
      page.waitForFunction(
        ([sel, state, n]) => {
          const els = [...document.querySelectorAll(sel)];
          return els.length === n && els.every((b) => b.getAttribute('data-state') === state);
        },
        [BUTTON, state, ids.length],
        { timeout: 15000, polling: 20 }
      );
    // Real mouse click on one row's button; returns ms from the click event to the result on the button.
    const clickCompare = async (page, id) => {
      const row = `div.row[data-id="${id}"]`;
      await page.hover(row);
      await page.evaluate(() => {
        document.addEventListener('click', () => (window.__pobClickAt = performance.now()), { capture: true, once: true });
      });
      await page.click(`${row} ${BUTTON}`);
      const ms = await page.waitForFunction(
        (sel) => {
          const b = document.querySelector(sel);
          return (!b || b.getAttribute('data-state') !== 'pending') && performance.now() - window.__pobClickAt;
        },
        `${row} ${BUTTON}`,
        { timeout: 90000, polling: 10 }
      );
      return Math.round(await ms.jsonValue());
    };
    const closeDrawer = (page) => page.keyboard.press('Escape'); // below 1600px its backdrop covers the results
    const closePobModal = async (page) => {
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('#poe2zh-pob-modal-host')?.shadowRoot?.querySelector('dialog')?.open);
    };
    // Screenshot of the given rows, or of the whole viewport without rows.
    const shot = async (page, name, rowIds = [], settleMs = 300) => {
      if (!SCREENSHOT_DIR) return;
      await page.waitForTimeout(settleMs); // let the 0.22s drawer slide-in finish
      if (rowIds.length === 0) {
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, `${name}.png`) });
        return;
      }
      const rows = rowIds.map((id) => page.locator(`div.row[data-id="${id}"]`));
      await rows[0].evaluate((el) => el.scrollIntoView({ block: 'nearest' }));
      const boxes = await Promise.all(rows.map((r) => r.boundingBox()));
      const { width, height } = page.viewportSize();
      const top = Math.max(0, boxes[0].y - 8);
      const bottom = Math.min(height, Math.max(...boxes.map((b) => b.y + b.height)) + 8);
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, `${name}.png`), clip: { x: 0, y: top, width, height: bottom - top } });
    };
    if (SCREENSHOT_DIR) await fs.mkdir(SCREENSHOT_DIR, { recursive: true });

    // 1. No build saved: buttons are there but only point at the import form; no engine, no compare.
    let page = await openTradePage();
    await waitForButtons(page, 'no-build');
    await page.waitForTimeout(1000);
    check('no build: engine not started', !(await hasEngine()));
    check('no build: page load sends no compare', (await compares())?.length === 0);
    await page.hover(`div.row[data-id="${ids[0]}"]`);
    await page.click(`div.row[data-id="${ids[0]}"] ${BUTTON}`);
    await page.waitForSelector('textarea[data-k="pob-code"]', { timeout: 5000 });
    check('no build: button opens the PoB import form', true);

    // 2. Import an export code through the side panel: buttons turn idle, nothing is computed.
    await page.fill('textarea[data-k="pob-code"]', 'https://pobb.in/abc');
    await page.click('button[data-k="pob-import"]');
    await page.waitForSelector('.pob-error', { timeout: 10000 });
    check('link instead of code is rejected', (await page.textContent('.pob-error')).includes('連結'));

    await page.fill('textarea[data-k="pob-code"]', encodePobCode(xml));
    let t0 = Date.now();
    await page.click('button[data-k="pob-import"]');
    await page.waitForSelector('.pob-stats', { timeout: 60000 });
    timings.importColdMs = Date.now() - t0;
    const summaryText = await page.textContent('.pob-stats');
    check('build summary shows native-PoB DPS', summaryText.includes(Math.round(base.TotalDPS).toLocaleString('en-US')), summaryText);
    await waitForButtons(page, 'idle');
    check('import computes nothing', (await compares())?.length === 0);
    await closeDrawer(page);

    // 3. Layout: .poe2zh-copy-item sits right of .searchBy, .poe2zh-pob-compare sits right of .poe2zh-copy-item,
    // bottoms aligned, at several widths. Mock rows cycle: [0] .copy hidden, [1] .copy shown, [2] .searchBy hidden.
    await page.mouse.move(0, 0);
    const unhovered = await page.$eval(`div.row[data-id="${ids[2]}"] ${BUTTON}`, (b) => getComputedStyle(b).display);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      const rects = [];
      for (const id of ids.slice(0, 3)) {
        await page.hover(`div.row[data-id="${id}"]`);
        rects.push(
          await page.$eval(`div.row[data-id="${id}"]`, (row) => {
            const sbEl = row.querySelector('.searchBy');
            const copyEl = row.querySelector('.poe2zh-copy-item');
            const btnEl = row.querySelector('.poe2zh-pob-compare');
            const copy = copyEl.getBoundingClientRect();
            const btn = btnEl.getBoundingClientRect();
            const gapCopyToPob = btn.left - copy.right;
            const dBottomCopyToPob = btn.bottom - copy.bottom;
            if (getComputedStyle(sbEl).display === 'none') {
              // offset* are relative to the row's padding box, where the site's own bottom:8px/left:8px apply.
              const dBottom = row.clientHeight - copyEl.offsetTop - copyEl.offsetHeight - 8;
              return {
                id: row.getAttribute('data-id'),
                sbHidden: true,
                copyLeft: copyEl.offsetLeft,
                gapCopyToPob,
                dBottom,
                dBottomCopyToPob,
                ch: copy.height,
                cw: copy.width,
                h: btn.height,
                w: btn.width
              };
            }
            const sb = sbEl.getBoundingClientRect();
            return {
              id: row.getAttribute('data-id'),
              gap: copy.left - sb.right,
              gapCopyToPob,
              dBottom: copy.bottom - sb.bottom,
              dBottomCopyToPob,
              ch: copy.height,
              cw: copy.width,
              h: btn.height,
              w: btn.width
            };
          })
        );
      }
      check(
        `layout ${width}px: copy right of .searchBy and PoB right of copy, same bottom, no overlap`,
        rects.every(
          (r) =>
            (r.sbHidden ? Math.abs(r.copyLeft - 8) < 0.5 : Math.abs(r.gap - 8) < 0.5) &&
            Math.abs(r.gapCopyToPob - 8) < 0.5 &&
            Math.abs(r.dBottom) < 0.5 &&
            Math.abs(r.dBottomCopyToPob) < 0.5 &&
            r.ch === 30 &&
            r.cw === 30 &&
            r.h === 30 &&
            r.w > 0
        ) && rects.some((r) => r.sbHidden),
        JSON.stringify(rects)
      );
    }
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.hover(`div.row[data-id="${ids[0]}"]`);
    check('idle buttons show only on row hover', unhovered === 'none', unhovered);
    await shot(page, 'pob-1-idle-hover', [ids[0]]);

    // 4. Click 比較 on every row: opens independent <dialog> modal (not side drawer), numbers equal native PoB.
    const warmClicks = [];
    for (const id of ids) {
      warmClicks.push(await clickCompare(page, id));
      if (id === `pob_${cases.findIndex((c) => c.why === 'one-hand mace')}`) {
        const modalInfo = await page.evaluate(() => {
          const modal = document.querySelector('#poe2zh-pob-modal-host')?.shadowRoot?.querySelector('dialog');
          const drawer = document.querySelector('#poe2zh-drawer-host')?.shadowRoot?.querySelector('.drawer');
          const tabs = [...(modal?.querySelectorAll('.slot-tab') || [])].map((t) => t.textContent);
          const coreRows = [...(modal?.querySelectorAll('tbody tr') || [])].map((tr) => tr.textContent);
          return {
            modalOpen: Boolean(modal?.open),
            drawerOpen: Boolean(drawer?.classList?.contains('open')),
            tabs,
            coreRowCount: coreRows.length,
            detailExpanded: modal?.querySelector('[data-k="pob-detail-toggle"]')?.getAttribute('aria-expanded')
          };
        });
        check(
          'click opens independent modal with slot tabs and collapsed details while drawer stays closed',
          modalInfo.modalOpen && !modalInfo.drawerOpen && modalInfo.tabs.length === 2 && modalInfo.tabs[0].startsWith('主手') && modalInfo.tabs[1].startsWith('副手') && modalInfo.coreRowCount > 0 && modalInfo.detailExpanded === 'false',
          JSON.stringify(modalInfo)
        );
        // Switch slot tab and expand detailed stats table
        await page.evaluate(() => {
          const sr = document.querySelector('#poe2zh-pob-modal-host').shadowRoot;
          sr.querySelectorAll('.slot-tab')[1].click();
          sr.querySelector('[data-k="pob-detail-toggle"]').click();
        });
        const switched = await page.evaluate(() => {
          const sr = document.querySelector('#poe2zh-pob-modal-host').shadowRoot;
          return {
            secondTabSelected: sr.querySelectorAll('.slot-tab')[1].getAttribute('aria-selected'),
            detailExpanded: sr.querySelector('[data-k="pob-detail-toggle"]').getAttribute('aria-expanded'),
            tableCount: sr.querySelectorAll('table').length
          };
        });
        check(
          'slot tab switch and detailed table expand work inside modal',
          switched.secondTabSelected === 'true' && switched.detailExpanded === 'true' && switched.tableCount === 2,
          JSON.stringify(switched)
        );
        await shot(page, 'pob-4-compare');
      }
      await closePobModal(page);
    }
    timings.warmClickMs = { median: median(warmClicks), min: Math.min(...warmClicks), max: Math.max(...warmClicks) };
    const sent = await compares();
    check(`each click sends one single-item compare (${ids.length})`, sent?.length === ids.length && sent.every((n) => n === 1), JSON.stringify(sent));
    const results = Object.fromEntries((await buttons(page)).map(([id, state, label]) => [id, state === 'ok' ? label : state]));
    const got = (id) => results[id] ?? 'unsupported'; // PoB-unknown bases lose their button
    const wrong = ids.filter((id) => !got(id).startsWith(expected[id]));
    check(
      `clicked results match native PoB golden values (${ids.length} items)`,
      wrong.length === 0,
      wrong.map((id) => `${id}: got ${got(id)} want ${expected[id]}`).join('; ')
    );
    await page.mouse.move(0, 0);
    const pinned = await page.$$eval(BUTTON, (els) => els.every((b) => getComputedStyle(b).display !== 'none'));
    check('results stay visible without hover', pinned);
    await shot(page, 'pob-3-result', ids.slice(0, 3));

    // 5. The site re-renders its rows: one button per row again, results kept.
    await page.evaluate(() => window.__mockRerender());
    await page.waitForFunction(
      ([sel, n]) => document.querySelectorAll(sel).length >= n,
      [BUTTON, Object.keys(results).length],
      { timeout: 5000 }
    );
    await page.waitForTimeout(300);
    const rerendered = Object.fromEntries((await buttons(page)).map(([id, state, label]) => [id, state === 'ok' ? label : state]));
    check(
      're-rendered rows: one button each, results kept',
      (await page.$$eval(ROW, (rows) => rows.every((r) => r.querySelectorAll('.poe2zh-pob-compare').length <= 1))) &&
        JSON.stringify(rerendered) === JSON.stringify(results),
      JSON.stringify(rerendered)
    );

    // 6. Reload: one idle button per row, and loading the page computes nothing.
    let before = (await compares())?.length;
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector(ROW, { timeout: 15000 });
    await waitForButtons(page, 'idle');
    await page.waitForTimeout(1000);
    check('reload: one idle button per row', (await buttons(page)).length === ids.length);
    check('reload computes nothing', (await compares())?.length === before);

    // 7. Closing the last trade tab frees the engine.
    await page.close();
    check('engine closes when no trade tab is open', !(await waitForEngine(false)));

    // 8. Cold start: open the page, look at the results while the engine preloads, then click twice.
    before = (await compares())?.length;
    t0 = Date.now();
    page = await openTradePage();
    await waitForButtons(page, 'idle');
    timings.openToIdleButtonsMs = Date.now() - t0;
    await page.waitForTimeout(BROWSE_MS);
    check('saved build: page load preloads the engine', await hasEngine());
    check('page load computes nothing', (await compares())?.length === before);
    timings.firstClickAfterBrowseMs = await clickCompare(page, ids[0]);
    await closePobModal(page);
    timings.laterClickMs = await clickCompare(page, ids[1]);
    await closePobModal(page);
    await page.close();
    await waitForEngine(false);

    // 9. Cold start, clicking as soon as the buttons appear.
    page = await openTradePage();
    await waitForButtons(page, 'idle');
    const row = `div.row[data-id="${ids[0]}"]`;
    await page.hover(row);
    await page.evaluate(() => {
      document.addEventListener('click', () => (window.__pobClickAt = performance.now()), { capture: true, once: true });
    });
    await page.click(`${row} ${BUTTON}`);
    await page.mouse.move(0, 0);
    if ((await page.getAttribute(`${row} ${BUTTON}`, 'data-state')) === 'pending') await shot(page, 'pob-2-pending', ids.slice(0, 2), 0);
    const ms = await page.waitForFunction(
      (sel) => document.querySelector(sel)?.getAttribute('data-state') !== 'pending' && performance.now() - window.__pobClickAt,
      `${row} ${BUTTON}`,
      { timeout: 90000, polling: 10 }
    );
    timings.firstClickImmediateMs = Math.round(await ms.jsonValue());
    await closePobModal(page);

    // 10. Another build resets every result and computes nothing.
    before = (await compares())?.length;
    await page.click('button.toggle-tab');
    await page.click('button[data-k="tab:pob"]');
    await page.click('button[data-k="pob-edit"]');
    await page.fill('textarea[data-k="pob-code"]', encodePobCode(otherXml));
    await page.click('button[data-k="pob-import"]');
    await page.waitForFunction(() => !document.querySelector('textarea[data-k="pob-code"]'), null, { timeout: 60000 });
    await waitForButtons(page, 'idle');
    await page.waitForTimeout(500);
    check('build change resets results and computes nothing', (await compares())?.length === before);

    // 11. Removing the build: buttons go back to the no-build state and the engine stops.
    await page.click('button[data-k="pob-clear"]');
    await page.click('button[data-k="pob-clear"]');
    await waitForButtons(page, 'no-build');
    check('remove build: buttons back to no-build', true);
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
