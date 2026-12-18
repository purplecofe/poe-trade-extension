// Builds the PoB2 engine bundle the extension runs in wasmoon.
// Output (.cache/pob/engine/): engine.bin + engine.idx.json ([[path, offset, length]]), glue.wasm.
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { transpile } from './pob-dialect.mjs';

export const POB_VERSION = '0.26.0';
const POB_SHA256 = '6cd59e91c2f1c4d53728c87c22c810f9fbd3389eabdf1c479f299ca4ae395cc7';
const POB_URL = `https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/archive/refs/tags/v${POB_VERSION}.zip`;
const TREE_VERSION = '1_0';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CACHE = path.join(ROOT, '.cache/pob');
export const ENGINE_DIR = path.join(CACHE, 'engine');

// Lua 5.4 prints integral floats as "10.0"; LuaJIT prints "10". PoB's ModParser depends on the latter.
// lua_Number2str skips the ".0" append when the buffer "looks like an int" (lobject.c tostringbuff, via
// strspn(buff, "-0123456789")). Replacing that charset makes every number look like a float to that check.
const FLOATMARK_FROM = Buffer.from('-0123456789\0', 'latin1');
const FLOATMARK_TO = Buffer.from('-----------\0', 'latin1');

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

async function loadPobZip() {
  const zipPath = path.join(CACHE, `pob2-${POB_VERSION}.zip`);
  let buf = await fs.readFile(zipPath).catch(() => null);
  if (!buf) {
    console.log(`Downloading ${POB_URL}`);
    const res = await fetch(POB_URL);
    if (!res.ok) throw new Error(`PoB download failed: HTTP ${res.status}`);
    buf = Buffer.from(await res.arrayBuffer());
    await fs.mkdir(CACHE, { recursive: true });
    await fs.writeFile(zipPath, buf);
  }
  const hash = sha256(buf);
  if (hash !== POB_SHA256) throw new Error(`PoB zip SHA-256 mismatch: got ${hash}, want ${POB_SHA256} (${zipPath})`);
  return buf;
}

function* zipEntries(buf) {
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd < 0) throw new Error('Not a zip file');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('Bad zip central directory');
    const method = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOff = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    p += 46 + nameLen + extraLen + commentLen;
    if (name.endsWith('/')) continue;
    const dataOff = localOff + 30 + buf.readUInt16LE(localOff + 26) + buf.readUInt16LE(localOff + 28);
    const raw = buf.subarray(dataOff, dataOff + compSize);
    yield { name, read: () => (method === 0 ? raw : method === 8 ? zlib.inflateRawSync(raw) : null) };
  }
}

// Zip path -> engine path, or null to leave the file out.
function enginePath(zipName) {
  const rel = zipName.slice(zipName.indexOf('/') + 1);
  if (rel === 'manifest.xml') return rel;
  if (rel.startsWith('runtime/lua/') && rel.endsWith('.lua')) return 'lua/' + rel.slice('runtime/lua/'.length);
  if (!rel.startsWith('src/') || !/\.(lua|json|xml)$/.test(rel)) return null;
  const p = rel.slice('src/'.length);
  if (p.startsWith('TreeData/') && !p.startsWith(`TreeData/${TREE_VERSION}/`)) return null;
  return p;
}

export function patchFloatMark(glue) {
  const at = glue.indexOf(FLOATMARK_FROM);
  if (at < 0 || glue.indexOf(FLOATMARK_FROM, at + 1) >= 0) {
    throw new Error('wasmoon glue.wasm: expected exactly one "-0123456789" literal; the wasmoon version changed, re-verify the patch');
  }
  const out = Buffer.from(glue);
  FLOATMARK_TO.copy(out, at);
  return out;
}

// Everything baked into the engine besides the pinned PoB zip: when any of it changes, rebuild.
const ENGINE_INPUTS = [
  'scripts/pob/build-engine.mjs',
  'scripts/pob/pob-dialect.mjs',
  'src/pob/pob-prelude.lua',
  'src/pob/pob-driver.lua',
  'node_modules/wasmoon/dist/glue.wasm'
];

async function inputsHash() {
  const bufs = await Promise.all(ENGINE_INPUTS.map((p) => fs.readFile(path.join(ROOT, p))));
  return sha256(Buffer.concat([Buffer.from(POB_SHA256), ...bufs]));
}

// True when .cache/pob/engine was built from the current inputs.
export async function engineIsCurrent() {
  const idx = await fs.readFile(path.join(ENGINE_DIR, 'engine.idx.json'), 'utf8').catch(() => null);
  if (!idx) return false;
  try {
    return JSON.parse(idx).inputs === (await inputsHash());
  } catch {
    return false;
  }
}

export async function buildEngine() {
  const zip = await loadPobZip();
  const files = [];
  const stats = { files: 0, transpiled: 0 };
  let license = null;
  for (const entry of zipEntries(zip)) {
    if (entry.name.endsWith('/LICENSE.md') && entry.name.split('/').length === 2) license = entry.read();
    const p = enginePath(entry.name);
    if (!p) continue;
    let data = entry.read();
    if (!data) throw new Error(`Unsupported zip compression: ${entry.name}`);
    if (p.endsWith('.lua')) {
      const src = data.toString('latin1');
      const { code } = transpile(src);
      if (code !== src) {
        data = Buffer.from(code, 'latin1');
        stats.transpiled++;
      }
    }
    files.push([p, data]);
  }
  const srcDir = path.join(ROOT, 'src/pob');
  for (const name of ['pob-prelude.lua', 'pob-driver.lua']) {
    files.push([name, await fs.readFile(path.join(srcDir, name))]);
  }
  files.sort(([a], [b]) => (a < b ? -1 : 1));

  let offset = 0;
  const index = files.map(([p, data]) => {
    const row = [p, offset, data.length];
    offset += data.length;
    return row;
  });
  stats.files = files.length;

  if (!license) throw new Error('PoB zip has no LICENSE.md');
  const glue = await fs.readFile(path.join(ROOT, 'node_modules/wasmoon/dist/glue.wasm'));
  await fs.rm(ENGINE_DIR, { recursive: true, force: true });
  await fs.mkdir(ENGINE_DIR, { recursive: true });
  await Promise.all([
    fs.writeFile(path.join(ENGINE_DIR, 'engine.bin'), Buffer.concat(files.map(([, d]) => d))),
    fs.writeFile(path.join(ENGINE_DIR, 'engine.idx.json'), JSON.stringify({ pobVersion: POB_VERSION, inputs: await inputsHash(), files: index })),
    fs.writeFile(path.join(ENGINE_DIR, 'glue.wasm'), patchFloatMark(glue)),
    fs.writeFile(path.join(ENGINE_DIR, 'LICENSE-PathOfBuilding.md'), license),
    fs.copyFile(path.join(ROOT, 'node_modules/wasmoon/LICENSE'), path.join(ENGINE_DIR, 'LICENSE-wasmoon.txt'))
  ]);
  return { ...stats, bytes: offset };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  buildEngine()
    .then((s) => console.log(`PoB2 ${POB_VERSION} engine -> ${path.relative(ROOT, ENGINE_DIR)}`, s))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
