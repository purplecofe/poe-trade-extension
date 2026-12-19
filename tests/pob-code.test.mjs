import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { decodePobCode, pobBuildId } from '../src/core/pob-code.js';
import { encodePobCode as toCode } from '../scripts/pob/export-code.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const xml = fs.readFileSync(path.join(ROOT, 'tests/fixtures/pob-build-warrior.xml'), 'utf8');

const rejects = (input, code) => assert.rejects(decodePobCode(input), (err) => err.code === code);

test('decodes a PoB2 export code back to the build XML', async () => {
  assert.equal(await decodePobCode(toCode(xml)), xml);
});

test('tolerates surrounding whitespace, line breaks and standard base64 alphabet', async () => {
  const code = toCode(xml);
  const wrapped = `  ${code.match(/.{1,76}/g).join('\n')}\n`;
  assert.equal(await decodePobCode(wrapped), xml);
  const standard = code.replace(/-/g, '+').replace(/_/g, '/');
  assert.equal(await decodePobCode(standard), xml);
});

test('rejects input that is not an export code', async () => {
  await rejects('', 'EMPTY');
  await rejects('https://pobb.in/abc123', 'IS_LINK');
  await rejects('這不是匯出碼', 'NOT_BASE64');
  await rejects(Buffer.from('plain text').toString('base64'), 'NOT_DEFLATE');
  await rejects(toCode(xml).slice(0, 200), 'NOT_DEFLATE');
});

test('rejects PoE1 builds and non-PoB XML with a specific reason', async () => {
  await rejects(toCode('<?xml version="1.0"?><PathOfBuilding><Build/></PathOfBuilding>'), 'POE1_BUILD');
  await rejects(toCode('<html><body/></html>'), 'NOT_POB_XML');
});

test('decodes PoE1 builds and rejects PoE2 builds when game is poe1', async () => {
  const poe1Xml = '<?xml version="1.0"?><PathOfBuilding><Build/></PathOfBuilding>';
  assert.equal(await decodePobCode(toCode(poe1Xml), 'poe1'), poe1Xml);
  await assert.rejects(decodePobCode(toCode(xml), 'poe1'), (err) => err.code === 'POE2_BUILD');
  await assert.rejects(decodePobCode(toCode('<html><body/></html>'), 'poe1'), (err) => err.code === 'NOT_POB_XML');
});

test('rejects a decompression bomb instead of inflating it', async () => {
  const bomb = zlib.deflateSync(Buffer.alloc(16 * 1024 * 1024, 0x20)).toString('base64');
  await rejects(bomb, 'TOO_LARGE');
});

test('build id is stable and changes with the XML', async () => {
  assert.equal(await pobBuildId(xml), await pobBuildId(xml));
  assert.notEqual(await pobBuildId(xml), await pobBuildId(xml + ' '));
  assert.match(await pobBuildId(xml), /^[0-9a-f]{16}$/);
});
