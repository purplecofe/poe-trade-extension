import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const SCREENSHOT_DIR =
  '/Users/kai.huang/.gemini/antigravity/brain/d4d97575-b021-4d85-895a-496cc0d8400f/scratch/e2e-screenshots';

async function launchExtensionContext(userDataDir, headlessNew = true) {
  const args = [
    `--disable-extensions-except=${DIST}`,
    `--load-extension=${DIST}`,
    '--no-first-run',
    '--no-default-browser-check'
  ];
  if (headlessNew) {
    args.push('--headless=new');
  }
  return chromium.launchPersistentContext(userDataDir, {
    headless: false,
    viewport: { width: 1440, height: 900 },
    args
  });
}

async function getExtensionServiceWorker(context, timeoutMs = 8000) {
  let [sw] = context.serviceWorkers();
  if (!sw) {
    try {
      sw = await context.waitForEvent('serviceworker', { timeout: timeoutMs });
    } catch {
      return null;
    }
  }
  return sw;
}

async function main() {
  await fs.mkdir(SCREENSHOT_DIR, { recursive: true });
  const userDataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'poe2zh-live-'));

  let context = null;
  try {
    context = await launchExtensionContext(userDataDir, true);
    let sw = await getExtensionServiceWorker(context, 6000);
    let modeLabel = 'headless=new';
    if (!sw) {
      await context.close();
      context = await launchExtensionContext(userDataDir, false);
      sw = await getExtensionServiceWorker(context, 8000);
      modeLabel = 'headed';
    }

    if (!sw) {
      throw new Error('Extension Service Worker failed to start in both headless=new and headed mode');
    }

    const extensionId = new URL(sw.url()).host;
    console.log(`Extension loaded (${modeLabel}), extensionId=${extensionId}`);

    const swErrors = [];
    sw.on('pageerror', (err) => swErrors.push(err.message));

    const page = await context.newPage();
    const consoleErrors = [];
    const pageErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    console.log('Navigating to https://www.pathofexile.com/trade2/search/Standard ...');
    const resp = await page.goto('https://www.pathofexile.com/trade2/search/Standard', {
      waitUntil: 'domcontentloaded',
      timeout: 30000
    });
    await page.waitForTimeout(4500);

    const status = resp?.status() ?? null;
    const title = await page.title();
    const probe = await page.evaluate(() => {
      const bodyText = document.body?.innerText?.slice(0, 1000) || '';
      const hasCloudflare =
        /just a moment|verify you are human|checking your browser|cf-turnstile|challenge-platform/i.test(
          document.documentElement.innerHTML
        );
      const hasLoginGate = /log in|sign in/i.test(titleCheck()) && !document.getElementById('trade');
      function titleCheck() {
        return document.title || '';
      }
      const tradeEl = document.getElementById('trade');
      const drawerHost = document.getElementById('poe2zh-drawer-host');
      const htmlClasses = Array.from(document.documentElement.classList);

      const selectorCounts = {
        trade: tradeEl ? 1 : 0,
        filterTitle: document.querySelectorAll('.filter-title').length,
        filterGroupHeader: document.querySelectorAll('.filter-group-header').length,
        filterGroupHeaderTitle: document.querySelectorAll('.filter-group-header .title').length,
        searchBar: document.querySelectorAll('.search-bar').length,
        searchBarBtn: document.querySelectorAll('.search-bar button').length,
        controlsBtn: document.querySelectorAll('.controls button').length,
        navTabsA: document.querySelectorAll('.nav-tabs a').length,
        tabsA: document.querySelectorAll('.tabs a').length,
        searchBtn: document.querySelectorAll('.search-btn, button.search-btn').length,
        multiselect: document.querySelectorAll('.multiselect').length,
        uiZhInjected: document.querySelectorAll('.poe2zh-ui-zh').length
      };

      const sampleFilterStructure = Array.from(
        document.querySelectorAll('.filter-group, .filter-group-header, .search-bar, .nav-tabs, .controls')
      )
        .slice(0, 8)
        .map((el) => ({
          tag: el.tagName,
          className: el.className,
          text: el.textContent?.trim().slice(0, 80)
        }));

      return {
        url: window.location.href,
        title: document.title,
        hasCloudflare,
        hasLoginGate,
        hasTradeRoot: Boolean(tradeEl),
        hasDrawerHost: Boolean(drawerHost),
        htmlClasses,
        selectorCounts,
        sampleFilterStructure,
        bodySnippet: bodyText.slice(0, 400)
      };
    });

    console.log('HTTP status:', status);
    console.log('Page probe:', JSON.stringify(probe, null, 2));

    if (probe.hasCloudflare || !probe.hasTradeRoot) {
      const blockedPath = path.join(SCREENSHOT_DIR, 'live-blocked.png');
      await page.screenshot({ path: blockedPath, fullPage: false });
      console.log(`Live trade2 blocked or trade root absent. Screenshot saved to ${blockedPath}`);
      console.log('Console errors:', consoleErrors);
      console.log('Page errors:', pageErrors);
      console.log('SW errors:', swErrors);
      return;
    }

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'live-initial.png') });

    // Try clicking the Shadow DOM drawer toggle tab
    await page.evaluate(() => {
      const host = document.getElementById('poe2zh-drawer-host');
      host?.shadowRoot?.querySelector('.toggle-tab')?.click();
    });
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'live-drawer-open.png') });

    // Try clicking Search button on live page if available
    const searchTriggered = await page.evaluate(() => {
      const btn = document.querySelector('button.search-btn, .controls .search-btn, .search-bar button');
      if (btn) {
        btn.click();
        return btn.textContent?.trim() || 'clicked';
      }
      return null;
    });
    console.log('Live search button click:', searchTriggered);
    if (searchTriggered) {
      await page.waitForTimeout(4000);
    }

    const resultProbe = await page.evaluate(() => {
      const rows = Array.from(document.querySelectorAll('.resultset > div.row[data-id]'));
      const firstRow = rows[0];
      return {
        rowCount: rows.length,
        patchedCount: rows.filter((r) => r.hasAttribute('data-poe2zh-patched')).length,
        firstRowHtmlSnippet: firstRow ? firstRow.outerHTML.slice(0, 1500) : null,
        modZhCount: document.querySelectorAll('.poe2zh-mod-zh').length,
        priceEqCount: document.querySelectorAll('.poe2zh-price-eq').length,
        hitCount: document.querySelectorAll('[data-poe2zh-hit="1"]').length
      };
    });
    console.log('Live result probe:', JSON.stringify(resultProbe, null, 2));

    // Capture zh and en modes if drawer exists
    await page.evaluate(() => {
      const host = document.getElementById('poe2zh-drawer-host');
      const btns = Array.from(host?.shadowRoot?.querySelectorAll('.seg button') || []);
      btns.find((b) => b.textContent === '純中')?.click();
    });
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'live-mode-zh.png') });

    await page.evaluate(() => {
      const host = document.getElementById('poe2zh-drawer-host');
      const btns = Array.from(host?.shadowRoot?.querySelectorAll('.seg button') || []);
      btns.find((b) => b.textContent === '原文')?.click();
    });
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'live-mode-en.png') });

    console.log('Console errors:', consoleErrors);
    console.log('Page errors:', pageErrors);
    console.log('SW errors:', swErrors);
  } finally {
    if (context) await context.close();
    await fs.rm(userDataDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
