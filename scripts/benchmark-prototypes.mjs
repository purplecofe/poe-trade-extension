import fs from 'node:fs/promises';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { parsePoeNinjaOverview } from '../src/core/currency.js';
import { extractActiveFilters, matchModToFilters } from '../src/core/highlighter.js';
import { normalizeFetchedEntry, translateMod } from '../src/core/translator.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function main() {
  const [dictRaw, searchRaw, fetchRaw, ninjaLeagueRaw, ninjaStdRaw, ninjaHcRaw] = await Promise.all([
    fs.readFile(path.join(ROOT, 'src/data/dictionary.json'), 'utf8'),
    fs.readFile(path.join(ROOT, 'tests/fixtures/search-payload.json'), 'utf8'),
    fs.readFile(path.join(ROOT, 'tests/fixtures/fetch-items.json'), 'utf8'),
    fs.readFile(path.join(ROOT, 'tests/fixtures/poe-ninja-league.json'), 'utf8'),
    fs.readFile(path.join(ROOT, 'tests/fixtures/poe-ninja-standard.json'), 'utf8'),
    fs.readFile(path.join(ROOT, 'tests/fixtures/poe-ninja-hardcore.json'), 'utf8')
  ]);

  // 1. Dictionary parse latency & storage budget
  const t0 = performance.now();
  const dict = JSON.parse(dictRaw);
  const dictParseMs = performance.now() - t0;

  const search = JSON.parse(searchRaw);
  const fetchItems = JSON.parse(fetchRaw);
  const sampleHistory = Array.from({ length: 500 }, (_, i) => ({
    id: `h${i}`,
    league: search.league,
    queryId: search.queryId,
    title: `搜尋紀錄 #${i}`,
    ts: Date.now() + i,
    payload: search.payload
  }));
  const sampleBookmarks = {
    folders: [{ id: 'default', name: '常用裝備', collapsed: false }],
    bookmarks: Array.from({ length: 200 }, (_, i) => ({
      id: `b${i}`,
      folderId: 'default',
      title: `書籤 #${i}`,
      league: search.league,
      queryId: search.queryId,
      payload: search.payload,
      createdAt: Date.now()
    }))
  };

  const dictBytes = Buffer.byteLength(dictRaw);
  const userDataBytes = Buffer.byteLength(JSON.stringify({ sampleHistory, sampleBookmarks }));
  const totalBytes = dictBytes + userDataBytes;
  const quotaPct = ((totalBytes / (10 * 1024 * 1024)) * 100).toFixed(2);

  console.log('=== Experiment 1: Storage Budget & Cold Parse ===');
  console.log(`Dictionary JSON: ${(dictBytes / 1024).toFixed(1)} KB, V8 parse: ${dictParseMs.toFixed(2)} ms`);
  console.log(`500 history + 200 bookmarks: ${(userDataBytes / 1024).toFixed(1)} KB (exceeds sync 100 KB limit)`);
  console.log(`Combined local storage footprint: ${(totalBytes / 1024 / 1024).toFixed(2)} MB (${quotaPct}% of 10 MB quota)`);

  // 2. Highlight accuracy: structured hash vs translated DOM text regex
  const filters = extractActiveFilters(search.payload);
  let totalTargetHits = 0;
  let naiveEnRegexHitsOnZhDom = 0;

  const enFilterTexts = [];
  for (const id of filters.activeStatIds) {
    if (dict.stats[id]?.en) {
      const re = new RegExp(dict.stats[id].en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/#/g, '[+-]?\\d+'), 'i');
      enFilterTexts.push(re);
    }
  }

  for (const entry of fetchItems.result) {
    const norm = normalizeFetchedEntry(entry);
    for (const mod of norm.modsByDomain.explicit || []) {
      if (matchModToFilters(mod, filters).matched) totalTargetHits++;
      const zhText = translateMod(mod, dict).tw;
      if (enFilterTexts.some((re) => re.test(zhText))) {
        naiveEnRegexHitsOnZhDom++;
      }
    }
  }

  console.log('\n=== Experiment 2: Highlight Accuracy (Structured Hash vs DOM Regex) ===');
  console.log(`Structured hash hits (language-independent): ${totalTargetHits}`);
  console.log(`Naive EN DOM-regex hits on zh text: ${naiveEnRegexHitsOnZhDom}/${totalTargetHits}`);

  // 3. League currency rate coverage
  console.log('\n=== Experiment 3: poe.ninja League Currency Coverage ===');
  for (const raw of [ninjaLeagueRaw, ninjaStdRaw, ninjaHcRaw]) {
    const fixture = JSON.parse(raw);
    const parsed = parsePoeNinjaOverview(fixture.league, fixture.data, Date.now());
    console.log(
      `${parsed.league}: status=${parsed.status}, primary=${parsed.primary}, currencies=${Object.keys(parsed.ratesToPrimary).length}`
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
