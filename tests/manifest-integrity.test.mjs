import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');

function readPngDimensions(filePath) {
  const buf = fs.readFileSync(filePath);
  assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${filePath} is not a valid PNG`);
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20)
  };
}

test('dist/manifest.json follows Chrome MV3 rules and references existing files', () => {
  assert.ok(fs.existsSync(DIST), 'dist/ directory must exist (run npm run build first)');
  const manifest = JSON.parse(fs.readFileSync(path.join(DIST, 'manifest.json'), 'utf8'));

  assert.equal(manifest.manifest_version, 3);
  assert.ok(manifest.action);
  assert.equal(manifest.host_permissions.includes('<all_urls>'), false);
  assert.ok(manifest.host_permissions.includes('https://www.pathofexile.com/trade/*'));
  assert.ok(manifest.host_permissions.includes('https://www.pathofexile.com/api/trade/*'));
  assert.ok(manifest.host_permissions.includes('https://pathofexile.tw/api/trade/*'));
  assert.ok(manifest.host_permissions.includes('https://poe.ninja/poe1/api/*'));
  assert.ok(manifest.host_permissions.includes('https://www.pathofexile.com/trade2/*'));
  assert.ok(manifest.host_permissions.includes('https://pathofexile2.com/trade/*'));
  assert.ok(manifest.host_permissions.includes('https://poe.ninja/poe2/api/*'));
  assert.equal(
    manifest.host_permissions.some((p) => p.includes('pathofexile2.com/api/')),
    false,
    'host_permissions must not request unnecessary pathofexile2.com/api/* access'
  );
  assert.equal(manifest.content_scripts.length, 2);
  for (const cs of manifest.content_scripts) {
    assert.ok(cs.matches.includes('https://www.pathofexile.com/trade/*'));
    assert.ok(cs.matches.includes('https://www.pathofexile.com/trade2/*'));
    assert.ok(cs.matches.includes('https://pathofexile2.com/trade/*'));
  }

  for (const [size, rel] of Object.entries(manifest.icons)) {
    const full = path.join(DIST, rel);
    assert.ok(fs.existsSync(full), `Missing icon ${full}`);
    const dims = readPngDimensions(full);
    assert.equal(dims.width, Number(size));
    assert.equal(dims.height, Number(size));
  }

  for (const [size, rel] of Object.entries(manifest.action.default_icon)) {
    const full = path.join(DIST, rel);
    assert.ok(fs.existsSync(full), `Missing action icon ${full}`);
    const dims = readPngDimensions(full);
    assert.equal(dims.width, Number(size));
    assert.equal(dims.height, Number(size));
  }

  assert.ok(fs.existsSync(path.join(DIST, manifest.background.service_worker)));
  assert.ok(fs.existsSync(path.join(DIST, manifest.action.default_popup)));
  assert.ok(fs.existsSync(path.join(DIST, 'data', 'dictionary.json')));
  assert.ok(fs.existsSync(path.join(DIST, 'data', 'dictionary-poe1.json')));

  for (const cs of manifest.content_scripts) {
    for (const jsFile of cs.js || []) {
      assert.ok(fs.existsSync(path.join(DIST, jsFile)), `Missing content script ${jsFile}`);
    }
    for (const cssFile of cs.css || []) {
      assert.ok(fs.existsSync(path.join(DIST, cssFile)), `Missing content CSS ${cssFile}`);
    }
  }
});

test('extension HTML has no inline scripts or inline event handlers, and JS has no .then() chains', () => {
  const popupHtml = fs.readFileSync(path.join(DIST, 'popup', 'popup.html'), 'utf8');
  assert.equal(/<script(?![^>]*\bsrc=)[^>]*>/i.test(popupHtml), false, 'Inline <script> found in popup.html');
  assert.equal(/\bon[a-z]+\s*=/i.test(popupHtml), false, 'Inline event handler found in popup.html');
  assert.match(popupHtml, /data-mode="zh"[^>]*>中文</, 'popup.html must provide 中文 mode button');
  assert.match(popupHtml, /data-mode="en"[^>]*>英文</, 'popup.html must provide 英文 mode button');
  assert.equal(/data-mode="bilingual"|雙顯/.test(popupHtml), false, 'popup.html must not contain bilingual/雙顯 mode');

  const jsFiles = [
    path.join(DIST, 'background.js'),
    path.join(DIST, 'content', 'main-world.js'),
    path.join(DIST, 'content', 'isolated.js'),
    path.join(DIST, 'popup', 'popup.js')
  ];
  for (const file of jsFiles) {
    const code = fs.readFileSync(file, 'utf8');
    assert.equal(/\.then\s*\(/.test(code), false, `.then() chain found in ${file}`);
  }
});

test('PoB engines: offscreen host, wasm CSP and complete, patched PoB2 + PoB1 engine bundles', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(DIST, 'manifest.json'), 'utf8'));
  assert.ok(manifest.permissions.includes('offscreen'));
  const csp = manifest.content_security_policy.extension_pages;
  assert.match(csp, /script-src 'self' 'wasm-unsafe-eval'/);
  assert.equal(/'unsafe-eval'|'unsafe-inline'|https?:/.test(csp), false, `CSP must not allow eval, inline or remote code: ${csp}`);
  assert.ok(Number(manifest.minimum_chrome_version) >= 116, 'chrome.offscreen.hasDocument needs Chrome 116');

  const html = fs.readFileSync(path.join(DIST, 'offscreen', 'pob-offscreen.html'), 'utf8');
  assert.equal(/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), false, 'Inline <script> found in pob-offscreen.html');
  for (const src of html.match(/src="([^"]+)"/g).map((m) => m.slice(5, -1))) {
    assert.ok(fs.existsSync(path.join(DIST, 'offscreen', src)), `Missing ${src}`);
  }
  assert.ok(fs.existsSync(path.join(DIST, 'offscreen', 'pob-worker.js')));

  for (const [dirName, expectedGame] of [['pob', 'poe2'], ['pob-poe1', 'poe1']]) {
    const pob = path.join(DIST, dirName);
    const index = JSON.parse(fs.readFileSync(path.join(pob, 'engine.idx.json'), 'utf8'));
    assert.equal(index.game, expectedGame, `${dirName} engine.idx.json game mismatch`);
    const bundleSize = fs.statSync(path.join(pob, 'engine.bin')).size;
    const end = Math.max(...index.files.map(([, offset, length]) => offset + length));
    assert.equal(end, bundleSize, `${dirName}/engine.idx.json must cover engine.bin exactly`);
    for (const name of ['HeadlessWrapper.lua', 'pob-prelude.lua', 'pob-driver.lua', 'lua/dkjson.lua', 'manifest.xml']) {
      assert.ok(index.files.some(([p]) => p === name), `${dirName} engine bundle is missing ${name}`);
    }
    const glue = fs.readFileSync(path.join(pob, 'glue.wasm'));
    assert.equal(glue.includes(Buffer.from('-0123456789\0', 'latin1')), false, `${dirName}/glue.wasm is not float-mark patched`);
    assert.ok(fs.existsSync(path.join(pob, 'LICENSE-PathOfBuilding.md')));
    assert.ok(fs.existsSync(path.join(pob, 'LICENSE-wasmoon.txt')));
  }
});
