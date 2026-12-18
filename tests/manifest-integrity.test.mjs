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
