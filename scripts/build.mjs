import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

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
      ['popup/popup.js', 'popup/popup.js', 'iife']
    ].map(([entry, outfile, format]) =>
      esbuild.build({
        entryPoints: [path.join(SRC, entry)],
        outfile: path.join(DIST, outfile),
        bundle: true,
        format,
        target: 'chrome111',
        define: { BUNDLED_DICT_INFO: JSON.stringify({ schemaVersion, bundledBuildId }) }
      })
    )
  );

  await Promise.all([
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
