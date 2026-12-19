// Renders the extension icons: the character 市 (market) with its dot drawn as a gem.
// Usage: npm run build:icons   (needs `npx playwright install chromium`)
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GOLD = '#e5b453';
const INK = '#0f0f10';

const tile = (viewBox, size, radius, shapes) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}"><rect width="${size}" height="${size}" rx="${radius}" fill="${GOLD}"/><g fill="${INK}">${shapes}</g></svg>\n`;

const LOGO_SHAPES =
  '<path d="M48 9 59 20 48 31 37 20Z"/><path d="M14 35H82V45H53V52H76V76H66V62H53V87H43V62H30V76H20V52H43V45H14Z"/>';
const LOGO = tile('0 0 96 96', 96, 18, LOGO_SHAPES);
// The Chrome Web Store asks for 96px artwork inside a transparent 128px canvas.
const STORE = tile('-16 -16 128 128', 96, 18, LOGO_SHAPES);
// Redrawn on whole pixels so the toolbar size stays sharp.
const SMALL = tile('0 0 16 16', 16, 3, '<path d="M7 1H9V3H7Z"/><path d="M2 4H14V6H9V7H13V12H11V9H9V15H7V9H5V12H3V7H7V6H2Z"/>');

const icons = path.join(ROOT, 'src', 'icons');
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  for (const [size, svg] of [[16, SMALL], [48, LOGO], [128, STORE]]) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<style>body { margin: 0 } svg { display: block; width: ${size}px; height: ${size}px }</style>${svg}`);
    await page.screenshot({ path: path.join(icons, `icon-${size}.png`), omitBackground: true });
  }
} finally {
  await browser.close();
}
await fs.writeFile(path.join(ROOT, 'store-assets', 'logo.svg'), LOGO);
await fs.copyFile(path.join(icons, 'icon-128.png'), path.join(ROOT, 'store-assets', 'real-ui', 'store-icon-128x128.png'));
console.log(`Wrote icons to ${icons}`);
