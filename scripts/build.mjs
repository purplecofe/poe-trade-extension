import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import { ENGINE_DIR, buildEngine } from './pob/build-engine.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');

async function main() {
  await fs.rm(DIST, { recursive: true, force: true });
  await fs.mkdir(DIST, { recursive: true });

  const { schemaVersion, bundledBuildId } = JSON.parse(
    await fs.readFile(path.join(SRC, 'data', 'dictionary.json'), 'utf8')
  );

  await Promise.all(
    [
      ['background/service-worker.js', 'background.js', 'esm'],
      ['content/main-world.js', 'content/main-world.js', 'iife'],
      ['content/isolated.js', 'content/isolated.js', 'iife'],
      ['popup/popup.js', 'popup/popup.js', 'iife'],
      ['offscreen/pob-offscreen.js', 'offscreen/pob-offscreen.js', 'iife'],
      ['offscreen/pob-worker.js', 'offscreen/pob-worker.js', 'iife']
    ].map(([entry, outfile, format]) =>
      esbuild.build({
        entryPoints: [path.join(SRC, entry)],
        outfile: path.join(DIST, outfile),
        bundle: true,
        format,
        target: 'chrome116',
        // wasmoon imports these Node built-ins only when it runs under Node.
        external: ['module', 'url'],
        define: { BUNDLED_DICT_INFO: JSON.stringify({ schemaVersion, bundledBuildId }) }
      })
    )
  );

  const engineBuilt = await fs.stat(path.join(ENGINE_DIR, 'engine.bin')).catch(() => null);
  if (!engineBuilt) await buildEngine();

  await Promise.all([
    fs.cp(ENGINE_DIR, path.join(DIST, 'pob'), { recursive: true }),
    fs.copyFile(path.join(SRC, 'offscreen', 'pob-offscreen.html'), path.join(DIST, 'offscreen', 'pob-offscreen.html')),
    fs.copyFile(path.join(SRC, 'manifest.json'), path.join(DIST, 'manifest.json')),
    fs.copyFile(path.join(SRC, 'content', 'overlay.css'), path.join(DIST, 'content', 'overlay.css')),
    fs.copyFile(path.join(SRC, 'popup', 'popup.html'), path.join(DIST, 'popup', 'popup.html')),
    fs.copyFile(path.join(SRC, 'popup', 'popup.css'), path.join(DIST, 'popup', 'popup.css')),
    fs.cp(path.join(SRC, 'data'), path.join(DIST, 'data'), { recursive: true }),
    fs.cp(path.join(SRC, 'icons'), path.join(DIST, 'icons'), { recursive: true })
  ]);

  console.log('Build succeeded -> dist/');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
