// Builds the PoB2 and PoB1 engine bundles the extension runs in wasmoon.
// Output (.cache/pob/engine/ and .cache/pob/engine-poe1/): engine.bin + engine.idx.json, glue.wasm.
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { transpile } from './pob-dialect.mjs';

export const POB_VERSION = '0.28.0';
export const POB1_VERSION = '2.69.1';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CACHE = path.join(ROOT, '.cache/pob');
export const ENGINE_DIR = path.join(CACHE, 'engine');
export const POB1_ENGINE_DIR = path.join(CACHE, 'engine-poe1');

const POB_ENGINES = {
  poe2: {
    game: 'poe2',
    version: POB_VERSION,
    sha256: 'c6efe15a7208cc5fad2668695283ef33a4b9a8642176c17e8db20e0ecdbbf667',
    url: `https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/archive/refs/tags/v${POB_VERSION}.zip`,
    zipName: `pob2-${POB_VERSION}.zip`,
    outDir: ENGINE_DIR,
    treeVersion: '1_0',
    extraTreeFiles: new Set(),
    stubTimeless: false
  },
  poe1: {
    game: 'poe1',
    version: POB1_VERSION,
    sha256: 'a5517a17b806edbcefd3be8f83ed02daeb79f7657bfa594d18561ea7227a4346',
    url: `https://github.com/PathOfBuildingCommunity/PathOfBuilding/archive/refs/tags/v${POB1_VERSION}.zip`,
    zipName: `pob1-${POB1_VERSION}.zip`,
    outDir: POB1_ENGINE_DIR,
    treeVersion: '3_30',
    extraTreeFiles: new Set(['TreeData/3_19/Assets.lua', 'TreeData/legion/tree-legion.lua']),
    // The 170 MB lookup tables are zip files, which enginePath leaves out, so their loader is stubbed.
    stubTimeless: true
  }
};

// Lua 5.4 prints integral floats as "10.0"; LuaJIT prints "10". PoB's ModParser depends on the latter.
// lua_Number2str skips the ".0" append when the buffer "looks like an int" (lobject.c tostringbuff, via
// strspn(buff, "-0123456789")). Replacing that charset makes every number look like a float to that check.
const FLOATMARK_FROM = Buffer.from('-0123456789\0', 'latin1');
const FLOATMARK_TO = Buffer.from('-----------\0', 'latin1');

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function getConfig(game = 'poe2') {
  const cfg = POB_ENGINES[game];
  if (!cfg) throw new Error(`Unknown PoB engine game: ${game}`);
  return cfg;
}

async function loadPobZip(cfg) {
  const zipPath = path.join(CACHE, cfg.zipName);
  let buf = await fs.readFile(zipPath).catch(() => null);
  if (!buf) {
    console.log(`Downloading ${cfg.url}`);
    const res = await fetch(cfg.url);
    if (!res.ok) throw new Error(`PoB (${cfg.game}) download failed: HTTP ${res.status}`);
    buf = Buffer.from(await res.arrayBuffer());
    await fs.mkdir(CACHE, { recursive: true });
    await fs.writeFile(zipPath, buf);
  }
  const hash = sha256(buf);
  if (hash !== cfg.sha256) {
    throw new Error(`PoB (${cfg.game}) zip SHA-256 mismatch: got ${hash}, want ${cfg.sha256} (${zipPath})`);
  }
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
    yield { name, read: () => (method === 0 ? raw : zlib.inflateRawSync(raw)) };
  }
}

function enginePath(zipName, cfg) {
  const rel = zipName.slice(zipName.indexOf('/') + 1);
  if (rel === 'manifest.xml') return rel;
  if (rel.startsWith('runtime/lua/') && rel.endsWith('.lua')) return 'lua/' + rel.slice('runtime/lua/'.length);
  if (!rel.startsWith('src/') || !/\.(lua|jsonc?|xml)$/.test(rel)) return null;
  const p = rel.slice('src/'.length);
  if (p.startsWith('Export/')) return null; // PoB's developer-only data exporter; nothing outside it loads it
  if (p.startsWith('TreeData/') && !p.startsWith(`TreeData/${cfg.treeVersion}/`) && !cfg.extraTreeFiles.has(p)) {
    return null;
  }
  return p;
}

function patchTimelessHelper(src) {
  const target1 = 'assert(next(data.timelessJewelLUTs[jewelType].data), "Error occurred loading Glorious Vanity data")';
  const target2 = 'assert(data.timelessJewelLUTs[jewelType].data, "Error occurred loading Timeless Jewel data")';
  if (!src.includes(target1) || !src.includes(target2)) {
    throw new Error('PoB1 DataLegionLookUpTableHelper.lua: expected assert() lines not found; re-verify timeless patch');
  }
  return src
    .replace(
      target1,
      'if not next(data.timelessJewelLUTs[jewelType].data) then _G.__pob_timeless_skipped = true return { } end'
    )
    .replace(
      target2,
      'if not data.timelessJewelLUTs[jewelType].data then _G.__pob_timeless_skipped = true return { } end'
    );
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

const ENGINE_INPUTS = [
  'scripts/pob/build-engine.mjs',
  'scripts/pob/pob-dialect.mjs',
  'src/pob/pob-prelude.lua',
  'src/pob/pob-driver.lua',
  'node_modules/wasmoon/dist/glue.wasm'
];

async function inputsHash(cfg) {
  const bufs = await Promise.all(ENGINE_INPUTS.map((p) => fs.readFile(path.join(ROOT, p))));
  return sha256(Buffer.concat([Buffer.from(cfg.game + ':' + cfg.sha256), ...bufs]));
}

export async function engineIsCurrentForGame(game = 'poe2') {
  const cfg = getConfig(game);
  const idx = await fs.readFile(path.join(cfg.outDir, 'engine.idx.json'), 'utf8').catch(() => null);
  if (!idx) return false;
  try {
    return JSON.parse(idx).inputs === (await inputsHash(cfg));
  } catch {
    return false;
  }
}

export async function buildEngineForGame(game = 'poe2') {
  const cfg = getConfig(game);
  const zip = await loadPobZip(cfg);
  const files = [];
  const stats = { game: cfg.game, version: cfg.version, files: 0, transpiled: 0 };
  let license = null;
  let patchedTimeless = false;
  for (const entry of zipEntries(zip)) {
    if (entry.name.endsWith('/LICENSE.md') && entry.name.split('/').length === 2) license = entry.read();
    const p = enginePath(entry.name, cfg);
    if (!p) continue;
    let data = entry.read();
    if (p.endsWith('.lua')) {
      let src = data.toString('latin1');
      if (cfg.stubTimeless && p === 'Modules/DataLegionLookUpTableHelper.lua') {
        src = patchTimelessHelper(src);
        patchedTimeless = true;
      }
      const { code } = transpile(src);
      if (code !== data.toString('latin1')) {
        data = Buffer.from(code, 'latin1');
        stats.transpiled++;
      }
    }
    files.push([p, data]);
  }
  if (cfg.stubTimeless && !patchedTimeless) {
    throw new Error('PoB1 Modules/DataLegionLookUpTableHelper.lua was not found in zip');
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

  if (!license) throw new Error(`PoB (${cfg.game}) zip has no LICENSE.md`);
  const glue = await fs.readFile(path.join(ROOT, 'node_modules/wasmoon/dist/glue.wasm'));
  await fs.rm(cfg.outDir, { recursive: true, force: true });
  await fs.mkdir(cfg.outDir, { recursive: true });
  await Promise.all([
    fs.writeFile(path.join(cfg.outDir, 'engine.bin'), Buffer.concat(files.map(([, d]) => d))),
    fs.writeFile(
      path.join(cfg.outDir, 'engine.idx.json'),
      JSON.stringify({
        game: cfg.game,
        pobVersion: cfg.version,
        treeVersion: cfg.treeVersion,
        inputs: await inputsHash(cfg),
        files: index
      })
    ),
    fs.writeFile(path.join(cfg.outDir, 'glue.wasm'), patchFloatMark(glue)),
    fs.writeFile(path.join(cfg.outDir, 'LICENSE-PathOfBuilding.md'), license),
    fs.copyFile(path.join(ROOT, 'node_modules/wasmoon/LICENSE'), path.join(cfg.outDir, 'LICENSE-wasmoon.txt'))
  ]);
  return { ...stats, bytes: offset };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (process.argv[2] || 'poe2').toLowerCase();
  const targets = arg === 'all' || arg === '--all' ? ['poe2', 'poe1'] : [arg];
  (async () => {
    for (const g of targets) {
      const s = await buildEngineForGame(g);
      console.log(`PoB (${g}) ${s.version} engine -> ${path.relative(ROOT, getConfig(g).outDir)}`, s);
    }
  })().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
