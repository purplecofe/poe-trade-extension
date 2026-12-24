import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { parsePoeNinjaOverview } from '../src/core/currency.js';
import { extractActiveFilters } from '../src/core/highlighter.js';
import { normalizeFetchedEntry } from '../src/core/translator.js';
import { summarizePobResult } from '../src/core/pob-delta.js';
import {
  applyDisplayClasses,
  extractDomPrice,
  patchAllRows,
  patchCopyItemButton,
  patchInputPlaceholders,
  patchItemRow,
  patchPobButton,
  patchUiLabels,
  syncDisplayModeText
} from '../src/content/dom-patcher.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dict = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/dictionary.json'), 'utf8'));
const searchFixture = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/search-payload.json'), 'utf8'));
const fetchItems = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/fetch-items.json'), 'utf8'));
const ninjaLeague = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/poe-ninja-league.json'), 'utf8'));

// Minimal DOM mock implementing only standard DOM methods used by dom-patcher.
function createMockDom() {
  class MockClassList {
    constructor(el) { this.el = el; this.set = new Set(); }
    add(...names) { names.forEach((n) => this.set.add(n)); }
    remove(...names) { names.forEach((n) => this.set.delete(n)); }
    toggle(name, force) {
      if (force === undefined) {
        if (this.set.has(name)) this.set.delete(name);
        else this.set.add(name);
      } else if (force) this.set.add(name);
      else this.set.delete(name);
    }
    contains(name) { return this.set.has(name); }
  }

  class MockElement {
    constructor(tagName) {
      this.tagName = tagName.toUpperCase();
      this.children = [];
      this.attributes = new Map();
      this.classList = new MockClassList(this);
      this._textContent = '';
      this.title = '';
    }
    get className() { return Array.from(this.classList.set).join(' '); }
    set className(val) {
      this.classList.set = new Set(String(val).split(/\s+/).filter(Boolean));
    }
    get textContent() {
      if (this.children.length === 0) return this._textContent;
      return this._textContent + this.children.map((c) => c.textContent).join('');
    }
    set textContent(v) {
      this._textContent = String(v);
      this.children = [];
    }
    setAttribute(k, v) { this.attributes.set(k, String(v)); }
    getAttribute(k) { return this.attributes.get(k) ?? null; }
    hasAttribute(k) { return this.attributes.has(k); }
    removeAttribute(k) { this.attributes.delete(k); }
    appendChild(child) {
      if (child.parentNode) child.remove();
      child.parentNode = this;
      this.children.push(child);
      return child;
    }
    get lastElementChild() {
      return this.children.at(-1) || null;
    }
    remove() {
      if (!this.parentNode) return;
      this.parentNode.children = this.parentNode.children.filter((c) => c !== this);
    }
    matchesSelector(sel) {
      if (sel === '.resultset > div.row[data-id]') {
        return (
          this.parentNode?.classList?.contains('resultset') &&
          this.tagName === 'DIV' &&
          this.classList.contains('row') &&
          this.hasAttribute('data-id')
        );
      }
      if (sel === 'input[placeholder]') {
        return this.tagName === 'INPUT' && this.hasAttribute('placeholder');
      }
      if (sel === '[data-field^="stat."]') {
        return (this.getAttribute('data-field') || '').startsWith('stat.');
      }
      if (sel === '.lc.s') {
        return this.classList.contains('lc') && this.classList.contains('s');
      }
      if (sel === '.multiselect__option > div > span') {
        return (
          this.tagName === 'SPAN' &&
          this.parentNode?.tagName === 'DIV' &&
          this.parentNode?.parentNode?.classList?.contains('multiselect__option')
        );
      }
      if (sel === '.multiselect__option > span') {
        return this.tagName === 'SPAN' && this.parentNode?.classList?.contains('multiselect__option');
      }
      if (sel === '.load-more-btn > span') {
        return this.tagName === 'SPAN' && this.parentNode?.classList?.contains('load-more-btn');
      }
      if (sel === '.info > small') {
        return this.tagName === 'SMALL' && this.parentNode?.classList?.contains('info');
      }
      if (sel === '.currency-text img') {
        return this.tagName === 'IMG' && Boolean(this.closest('.currency-text'));
      }
      if (sel === '[data-field="price"]') {
        return this.getAttribute('data-field') === 'price';
      }
      if (sel === '.filter-title.filter-title-clickable > span') {
        return (
          this.tagName === 'SPAN' &&
          this.parentNode?.classList?.contains('filter-title') &&
          this.parentNode?.classList?.contains('filter-title-clickable')
        );
      }
      if (sel === 'li[class^="menu-"] a > span') {
        return (
          this.tagName === 'SPAN' &&
          this.parentNode?.tagName === 'A' &&
          this.parentNode?.parentNode?.tagName === 'LI' &&
          (this.parentNode.parentNode.className || '').startsWith('menu-')
        );
      }
      if (sel === '.results h3' || sel === '#trade h3' || sel === 'main.trade__main h3') {
        return this.tagName === 'H3';
      }
      if (/^(?:\.[a-zA-Z0-9_-]+)*(?:\[[a-zA-Z0-9_-]+="[^"]*"\])+$/.test(sel)) {
        const clsMatches = sel.match(/\.[a-zA-Z0-9_-]+/g) || [];
        const attrMatches = [...sel.matchAll(/\[([a-zA-Z0-9_-]+)="([^"]*)"\]/g)];
        return (
          clsMatches.every((c) => this.classList.contains(c.slice(1))) &&
          attrMatches.every(([, k, v]) => this.getAttribute(k) === v)
        );
      }
      if (sel.startsWith('.')) {
        const parts = sel.split(' ');
        if (parts.length > 1) return this.classList.contains(parts[parts.length - 1].slice(1));
        return this.classList.contains(sel.slice(1));
      }
      return false;
    }
    insertBefore(newChild, refChild) {
      newChild.parentNode = this;
      const idx = refChild ? this.children.indexOf(refChild) : -1;
      if (idx >= 0) this.children.splice(idx, 0, newChild);
      else this.children.push(newChild);
      return newChild;
    }
    get nextSibling() {
      if (!this.parentNode) return null;
      const idx = this.parentNode.children.indexOf(this);
      return idx >= 0 && idx + 1 < this.parentNode.children.length
        ? this.parentNode.children[idx + 1]
        : null;
    }
    closest(selector) {
      let cur = this;
      while (cur) {
        if (selector.startsWith('#') && cur.getAttribute('id') === selector.slice(1)) return cur;
        if (selector.startsWith('.') && cur.classList.contains(selector.slice(1))) return cur;
        cur = cur.parentNode || null;
      }
      return null;
    }
    querySelectorAll(selector) {
      const selectors = selector.split(',').map((s) => s.trim());
      const out = [];
      const walk = (node) => {
        for (const child of node.children) {
          if (selectors.some((s) => child.matchesSelector(s))) out.push(child);
          walk(child);
        }
      };
      walk(this);
      return out;
    }
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null;
    }
  }

  const root = new MockElement('html');
  const body = new MockElement('body');
  const resultset = new MockElement('div');
  resultset.className = 'resultset';
  body.appendChild(resultset);
  root.appendChild(body);

  return {
    documentElement: root,
    body,
    resultset,
    createElement: (tag) => new MockElement(tag),
    querySelectorAll: (sel) => root.querySelectorAll(sel)
  };
}

function buildRowFromItem(doc, rawEntry, rowIdOverride = null) {
  const row = doc.createElement('div');
  row.className = 'row';
  row.setAttribute('data-id', rowIdOverride || rawEntry.id);

  const header = doc.createElement('div');
  header.className = 'itemHeader';
  const nameEl = doc.createElement('div');
  nameEl.className = 'itemName';
  nameEl.textContent = rawEntry.item.baseType;
  header.appendChild(nameEl);
  row.appendChild(header);

  const price = doc.createElement('div');
  price.className = 'price';
  price.textContent = `${rawEntry.listing.price.amount} ${rawEntry.listing.price.currency}`;
  row.appendChild(price);

  for (const mod of rawEntry.item.explicitMods || []) {
    const modDiv = doc.createElement('div');
    modDiv.className = 'explicitMod';
    const lc = doc.createElement('span');
    lc.className = 'lc';
    lc.textContent = mod.description;
    modDiv.appendChild(lc);
    row.appendChild(modDiv);
  }
  return row;
}

test('patchItemRow preserves original Vue .lc text, is idempotent, and highlights consistently across modes', () => {
  const doc = createMockDom();
  const sample = fetchItems.result[0];
  const row = buildRowFromItem(doc, sample);
  doc.resultset.appendChild(row);

  const norm = normalizeFetchedEntry(sample);
  const filters = extractActiveFilters(searchFixture.payload);
  const rates = parsePoeNinjaOverview(ninjaLeague.league, ninjaLeague.data, 1000);
  const settings = { displayMode: 'zh', highlightEnabled: true, currencyEnabled: true, currencyTarget: 'dual' };

  patchItemRow(doc, row, norm, filters, rates, settings, dict);
  // Call twice to verify idempotency
  patchItemRow(doc, row, norm, filters, rates, settings, dict);

  const zhSpans = row.querySelectorAll('.poe2zh-mod-zh');
  assert.ok(zhSpans.length > 0);
  // Ensure no duplicate .poe2zh-mod-zh per mod line
  const firstMod = row.querySelectorAll('.explicitMod')[0];
  assert.equal(firstMod.querySelectorAll('.poe2zh-mod-zh').length, 1);
  // Ensure Vue's original .lc node is completely intact
  assert.equal(firstMod.querySelector('.lc').textContent, sample.item.explicitMods[0].description);

  // Highlight attribute present
  const hitMods = row.querySelectorAll('.explicitMod').filter((el) => el.getAttribute('data-poe2zh-hit') === '1');
  assert.equal(hitMods.length, 1);

  // Switching display modes leaves highlight attribute untouched and normalizes legacy bilingual to zh
  applyDisplayClasses(doc, { ...settings, displayMode: 'bilingual' });
  assert.equal(doc.documentElement.classList.contains('poe2zh-mode-zh'), true);
  assert.equal(doc.documentElement.classList.contains('poe2zh-mode-bilingual'), false);
  applyDisplayClasses(doc, { ...settings, displayMode: 'zh' });
  assert.equal(doc.documentElement.classList.contains('poe2zh-mode-zh'), true);
  assert.equal(hitMods[0].getAttribute('data-poe2zh-hit'), '1');
});

test('patchAllRows processes 60 rows cleanly in batches', async () => {
  const doc = createMockDom();
  const sample = fetchItems.result[0];
  const normBase = normalizeFetchedEntry(sample);
  const itemsById = new Map();

  for (let i = 0; i < 60; i++) {
    const id = `item_${i}`;
    doc.resultset.appendChild(buildRowFromItem(doc, sample, id));
    itemsById.set(id, { ...normBase, id });
  }

  const filters = extractActiveFilters(searchFixture.payload);
  const rates = parsePoeNinjaOverview(ninjaLeague.league, ninjaLeague.data, 1000);
  const settings = { displayMode: 'zh', highlightEnabled: true, currencyEnabled: true, currencyTarget: 'dual' };

  await patchAllRows({ doc, itemsById, activeFilters: filters, leagueRates: rates, settings, dict, win: null });

  const patchedRows = doc.resultset.children.filter((r) => r.getAttribute('data-poe2zh-patched') === '1');
  assert.equal(patchedRows.length, 60);
});

test('patchUiLabels updates dropdown text dynamically and patchInputPlaceholders toggles modes cleanly', () => {
  const doc = createMockDom();
  const single = doc.createElement('span');
  single.className = 'multiselect__single';
  single.textContent = 'Any';
  doc.body.appendChild(single);

  const minInput = doc.createElement('input');
  minInput.setAttribute('placeholder', 'min');
  const searchInput = doc.createElement('input');
  searchInput.setAttribute('placeholder', 'Search Items...');
  doc.body.appendChild(minInput);
  doc.body.appendChild(searchInput);

  patchUiLabels(doc, doc.body, dict, { displayMode: 'zh' });
  assert.equal(single.querySelector('.poe2zh-ui-zh').textContent, '任何');
  assert.equal(single._textContent, '');

  // Simulate Vue updating dropdown selection from "Any" to "Rare"
  single.children = [];
  single._textContent = 'Rare';
  patchUiLabels(doc, doc.body, dict, { displayMode: 'zh' });
  assert.equal(single.querySelector('.poe2zh-ui-zh').textContent, '稀有');
  assert.equal(single.querySelectorAll('.poe2zh-ui-zh').length, 1);
  assert.equal(single._textContent, '');

  // Switching to en mode restores original English text cleanly
  syncDisplayModeText(doc.body, 'en');
  assert.equal(single._textContent, 'Rare');

  patchInputPlaceholders(doc.body, dict, { displayMode: 'zh' });
  assert.equal(minInput.getAttribute('placeholder'), '最小');
  assert.equal(searchInput.getAttribute('placeholder'), '搜尋物品名稱或關鍵字...');

  patchInputPlaceholders(doc.body, dict, { displayMode: 'en' });
  assert.equal(minInput.getAttribute('placeholder'), 'min');
  assert.equal(searchInput.getAttribute('placeholder'), 'Search Items...');
});

test('patchItemRow supports real PoE2 BEM .item-mod + data-field + .lc.l/.lc.r and .filter-tip exclusion', () => {
  const doc = createMockDom();
  const row = doc.createElement('div');
  row.className = 'row';
  row.setAttribute('data-id', 'real_bem_row');

  const headerLine = doc.createElement('div');
  headerLine.className = 'item-popup__header-line';
  headerLine.textContent = 'Prismatic Ring';
  row.appendChild(headerLine);

  const modDiv = doc.createElement('div');
  modDiv.className = 'item-mod item-mod--explicit';
  const sLc = doc.createElement('span');
  sLc.className = 's lc';
  sLc.setAttribute('data-field', 'stat.explicit.stat_3299347043');
  sLc.textContent = '+65 to maximum Life';
  const lLc = doc.createElement('span');
  lLc.className = 'lc l pr';
  lLc.textContent = 'P2 [60—79]';
  const rLc = doc.createElement('span');
  rLc.className = 'lc r pr';
  rLc.textContent = 'Stout (≥33)';
  modDiv.appendChild(sLc);
  modDiv.appendChild(lLc);
  modDiv.appendChild(rLc);
  row.appendChild(modDiv);
  doc.resultset.appendChild(row);

  // Also test .filter-title with .filter-tip and H3 result count
  const filterTitle = doc.createElement('div');
  filterTitle.className = 'filter-title';
  filterTitle._textContent = 'Armour ';
  const tip = doc.createElement('div');
  tip.className = 'filter-tip';
  tip.textContent = 'Includes base value';
  filterTitle.appendChild(tip);
  doc.body.appendChild(filterTitle);

  const h3 = doc.createElement('h3');
  h3.textContent = 'Showing 100 results (10000 matched)';
  doc.body.appendChild(h3);

  const filters = extractActiveFilters({
    query: { stats: [{ type: 'and', filters: [{ id: 'explicit.stat_3299347043' }] }] }
  });
  patchItemRow(doc, row, null, filters, null, { displayMode: 'zh' }, dict);
  patchUiLabels(doc, doc.body, dict);

  // Real BEM mod translates without itemsById and keeps .lc.l/.lc.r directly after .s.lc so static top stays aligned
  assert.equal(modDiv.getAttribute('data-poe2zh-has-s-lc'), '1');
  assert.equal(modDiv.getAttribute('data-poe2zh-hit'), '1');
  assert.equal(modDiv.querySelector('.poe2zh-mod-zh').textContent, '+65最大生命');
  assert.equal(modDiv.children[1].textContent, 'P2 [60—79]');
  assert.equal(modDiv.children[2].textContent, 'Stout (≥33)');
  assert.equal(modDiv.children[3].className, 'poe2zh-mod-zh');
  assert.equal(headerLine.querySelector('.poe2zh-item-zh').textContent, dict.items['Prismatic Ring']);
  // zh mode blanks headerLine EN text (Chinese-only); en restores original
  assert.equal(headerLine._textContent, '');
  syncDisplayModeText(doc.body, 'zh');
  assert.equal(headerLine._textContent, '');
  syncDisplayModeText(doc.body, 'en');
  assert.equal(headerLine._textContent, 'Prismatic Ring');

  // .filter-tip ignored so Armour translates cleanly
  assert.equal(filterTitle.querySelector('.poe2zh-ui-zh').textContent, '護甲');
  assert.equal(h3.querySelector('.poe2zh-ui-zh').textContent, '顯示 100 筆結果（共符合 10000 筆）');
});

test('patchItemRow translates Load More, Ignore Player, itemPopupAdditional, and DOM price fallback', () => {
  const doc = createMockDom();
  const row = doc.createElement('div');
  row.className = 'row';
  row.setAttribute('data-id', 'dom_fallback_row');

  const additional = doc.createElement('div');
  additional.className = 'itemPopupAdditional';
  const arSpan = doc.createElement('span');
  arSpan.setAttribute('data-field', 'ar');
  arSpan._textContent = 'Armour';
  const arVal = doc.createElement('span');
  arVal.className = 'colourAugmented';
  arVal.textContent = '262';
  arSpan.appendChild(arVal);
  additional.appendChild(arSpan);
  row.appendChild(additional);

  const priceEl = doc.createElement('div');
  priceEl.className = 'price';
  const priceField = doc.createElement('span');
  priceField.setAttribute('data-field', 'price');
  const amtSpan = doc.createElement('span');
  amtSpan.textContent = '250';
  const timesSpan = doc.createElement('span');
  timesSpan.textContent = '×';
  const curText = doc.createElement('span');
  curText.className = 'currency-text';
  const img = doc.createElement('img');
  img.setAttribute('alt', 'exalted');
  const curName = doc.createElement('span');
  curName.textContent = 'Exalted Orb';
  curText.appendChild(img);
  curText.appendChild(curName);
  priceField.appendChild(amtSpan);
  priceField.appendChild(timesSpan);
  priceField.appendChild(curText);
  priceEl.appendChild(priceField);
  row.appendChild(priceEl);

  const ignoreBtn = doc.createElement('button');
  ignoreBtn.className = 'btn ignore-btn';
  ignoreBtn.textContent = 'Ignore Player';
  row.appendChild(ignoreBtn);

  const loadMoreBtn = doc.createElement('button');
  loadMoreBtn.className = 'btn load-more-btn';
  const loadMoreSpan = doc.createElement('span');
  loadMoreSpan.textContent = 'Load More';
  loadMoreBtn.appendChild(loadMoreSpan);
  doc.body.appendChild(loadMoreBtn);

  const infoDiv = doc.createElement('div');
  infoDiv.className = 'info';
  const listedSmall = doc.createElement('small');
  listedSmall.textContent = 'listed 45 minutes ago';
  infoDiv.appendChild(listedSmall);
  row.appendChild(infoDiv);

  const reqRow = doc.createElement('div');
  reqRow.className = 'item-popup__property--requirements';
  const reqLc = doc.createElement('span');
  reqLc.className = 'lc';
  reqLc._textContent = 'Requires: ';
  const lvlSpan = doc.createElement('span');
  lvlSpan.setAttribute('data-field', 'lvl');
  lvlSpan.textContent = '51';
  reqLc.appendChild(lvlSpan);
  reqRow.appendChild(reqLc);
  row.appendChild(reqRow);

  doc.resultset.appendChild(row);

  assert.deepEqual(extractDomPrice(priceEl, dict), { amount: 250, currency: 'exalted' });

  const rates = parsePoeNinjaOverview(ninjaLeague.league, ninjaLeague.data, 1000);
  patchItemRow(doc, row, null, [], rates, { displayMode: 'zh', currencyEnabled: true, currencyTarget: 'dual' }, dict);
  patchUiLabels(doc, doc.body, dict, { displayMode: 'zh' });

  // .poe2zh-add-zh inserted BEFORE .colourAugmented so ::before ": " stays between label and number
  assert.equal(arSpan.getAttribute('data-poe2zh-add-matched'), '1');
  assert.equal(arSpan.children[0].className, 'poe2zh-add-zh');
  assert.equal(arSpan.children[0].textContent, '護甲');
  assert.equal(arSpan.children[1].className, 'colourAugmented');
  assert.equal(arSpan._textContent, '');

  assert.equal(ignoreBtn.querySelector('.poe2zh-ui-zh').textContent, '封鎖玩家');
  assert.equal(ignoreBtn._textContent, '');
  assert.equal(loadMoreSpan.querySelector('.poe2zh-ui-zh').textContent, '載入更多');
  assert.equal(loadMoreSpan._textContent, '');
  assert.equal(listedSmall.querySelector('.poe2zh-ui-zh').textContent, '45 分鐘前上架');
  assert.equal(listedSmall._textContent, '');
  assert.equal(reqLc.querySelector('.poe2zh-req-zh').textContent, '需求：');
  assert.equal(reqLc._textContent, '');
  assert.match(priceEl.querySelector('.poe2zh-price-eq')?.textContent || '', /^≈ [\d.]+ Div$/);

  syncDisplayModeText(doc.body, 'en');
  assert.equal(arSpan._textContent, 'Armour');
  assert.equal(ignoreBtn._textContent, 'Ignore Player');
  assert.equal(loadMoreSpan._textContent, 'Load More');
  assert.equal(listedSmall._textContent, 'listed 45 minutes ago');
  assert.equal(reqLc._textContent, 'Requires: ');
});

test('patchUiLabels handles nested div>span filter/stat options, multi-line stats, and v-html strong highlights cleanly', () => {
  const doc = createMockDom();

  // 1. Filter dropdown option: <span class="multiselect__option"><div><span>Any</span></div></span>
  const optFilter = doc.createElement('span');
  optFilter.className = 'multiselect__option';
  const optFilterDiv = doc.createElement('div');
  const optFilterSpan = doc.createElement('span');
  optFilterSpan.textContent = 'Any';
  optFilterDiv.appendChild(optFilterSpan);
  optFilter.appendChild(optFilterDiv);
  doc.body.appendChild(optFilter);

  // 2. Stat dropdown option: <span class="multiselect__option"><i class="mutate-type">pseudo</i><div><span>+#% total to Cold Resistance</span></div></span>
  const optStat = doc.createElement('span');
  optStat.className = 'multiselect__option';
  const statTag = doc.createElement('i');
  statTag.className = 'mutate-type';
  statTag.textContent = 'pseudo';
  const optStatDiv = doc.createElement('div');
  const optStatSpan = doc.createElement('span');
  optStatSpan.textContent = '+#% total to Cold Resistance';
  optStatDiv.appendChild(optStatSpan);
  optStat.appendChild(statTag);
  optStat.appendChild(optStatDiv);
  doc.body.appendChild(optStat);

  // 3. Multi-line stat option: <i class="mutate-type">implicit</i><div><span><strong>Adds Abysses to a Map</strong> </span><span># use remaining</span></div>
  const optAbyss = doc.createElement('span');
  optAbyss.className = 'multiselect__option';
  const abyssTag = doc.createElement('i');
  abyssTag.className = 'mutate-type';
  abyssTag.textContent = 'implicit';
  const optAbyssDiv = doc.createElement('div');
  const abyssLine1 = doc.createElement('span');
  const abyssStrong = doc.createElement('strong');
  abyssStrong.textContent = 'Adds Abysses to a Map';
  abyssLine1.appendChild(abyssStrong);
  abyssLine1._textContent = ' ';
  const abyssLine2 = doc.createElement('span');
  abyssLine2.textContent = '# use remaining';
  optAbyssDiv.appendChild(abyssLine1);
  optAbyssDiv.appendChild(abyssLine2);
  optAbyss.appendChild(abyssTag);
  optAbyss.appendChild(optAbyssDiv);
  doc.body.appendChild(optAbyss);

  // 4. Selected multi-line stat filter title: .filter-title.filter-title-clickable
  const selectedAbyssTitle = doc.createElement('span');
  selectedAbyssTitle.className = 'filter-title filter-title-clickable';
  const selLine1 = doc.createElement('span');
  selLine1.textContent = 'Adds Abysses to a Map ';
  const selLine2 = doc.createElement('span');
  selLine2.textContent = '# use remaining';
  selectedAbyssTitle.appendChild(selLine1);
  selectedAbyssTitle.appendChild(selLine2);
  doc.body.appendChild(selectedAbyssTitle);

  // 5. Search Items option with <strong> highlight + v-html wipe recovery
  const optSearch = doc.createElement('span');
  optSearch.className = 'multiselect__option';
  const optSearchSpan = doc.createElement('span');
  optSearchSpan._textContent = 'Iron ';
  const strongEl = doc.createElement('strong');
  strongEl.textContent = 'Ring';
  optSearchSpan.appendChild(strongEl);
  optSearch.appendChild(optSearchSpan);
  doc.body.appendChild(optSearch);

  patchUiLabels(doc, doc.body, dict, { displayMode: 'zh' });

  // Filter option: outer skipped, div gets optdiv-matched with pure Chinese child
  assert.equal(optFilter.getAttribute('data-poe2zh-ui-src'), null);
  assert.equal(optFilterDiv.getAttribute('data-poe2zh-optdiv-matched'), '1');
  assert.equal(optFilterDiv.querySelector('.poe2zh-ui-zh')?.textContent, '任何');

  // Stat option: mutate tag pure Chinese-only, div gets optdiv-matched, outer skipped
  assert.equal(statTag.getAttribute('data-poe2zh-ui-pure'), '1');
  assert.equal(statTag.querySelector('.poe2zh-ui-zh').textContent, '偽屬性');
  assert.equal(optStat.getAttribute('data-poe2zh-ui-src'), null);
  assert.equal(optStatDiv.getAttribute('data-poe2zh-optdiv-matched'), '1');
  assert.equal(
    optStatDiv.querySelector('.poe2zh-ui-zh').textContent,
    '+#% 冰冷抗性 (+#% total to Cold Resistance)'
  );

  // Multi-line Abyss stat option & multi-line selected title
  assert.equal(optAbyssDiv.getAttribute('data-poe2zh-optdiv-matched'), '1');
  assert.equal(
    optAbyssDiv.querySelector('.poe2zh-ui-zh')?.textContent,
    '在地圖內加入一個深淵\n剩餘#次使用次數 (Adds Abysses to a Map # use remaining)'
  );
  assert.equal(selectedAbyssTitle.getAttribute('data-poe2zh-optdiv-matched'), '1');
  assert.equal(selectedAbyssTitle.querySelector('.poe2zh-ui-zh')?.textContent, '在地圖內加入一個深淵\n剩餘#次使用次數');

  // Search autocomplete option with <strong>: treated as pure & re-injects if v-html wipes child
  assert.equal(optSearchSpan.getAttribute('data-poe2zh-ui-pure'), '1');
  assert.equal(optSearchSpan.querySelector('.poe2zh-ui-zh').textContent, '鍛鐵戒指 (Iron Ring)');
  assert.equal(optSearchSpan._textContent, '');

  // Simulate Vue v-html wiping .poe2zh-ui-zh while keeping data-poe2zh-ui-src
  optSearchSpan.children = [strongEl];
  optSearchSpan._textContent = 'Iron ';
  patchUiLabels(doc, doc.body, dict, { displayMode: 'zh' });
  assert.equal(optSearchSpan.querySelector('.poe2zh-ui-zh')?.textContent, '鍛鐵戒指 (Iron Ring)');
  assert.equal(optSearchSpan._textContent, '');

  syncDisplayModeText(doc.body, 'en');
  assert.equal(optSearchSpan._textContent, 'Iron ');
});

test('patchUiLabels shows Chinese (English) only for item search options and keeps groups, notices, filters, and selected values pure Chinese', () => {
  const doc = createMockDom();

  const makeSearchOpt = (text, extraClass = '') => {
    const opt = doc.createElement('span');
    opt.className = extraClass ? `multiselect__option ${extraClass}` : 'multiselect__option';
    const span = doc.createElement('span');
    span.textContent = text;
    opt.appendChild(span);
    return { opt, span };
  };

  const unique1 = makeSearchOpt('The Wanderer Leather Vest');
  const unique2 = makeSearchOpt('The Wanderer Runemastered Leather Vest');
  const groupOpt = makeSearchOpt('Armour', 'multiselect__option--group');
  const disabledOpt = makeSearchOpt(
    'No elements found. Consider changing the search query.',
    'multiselect__option--disabled'
  );
  doc.body.appendChild(unique1.opt);
  doc.body.appendChild(unique2.opt);
  doc.body.appendChild(groupOpt.opt);
  doc.body.appendChild(disabledOpt.opt);

  const searchRight = doc.createElement('div');
  searchRight.className = 'search-right';
  const rightOpt = doc.createElement('span');
  rightOpt.className = 'multiselect__option';
  const rightDiv = doc.createElement('div');
  const rightSpan = doc.createElement('span');
  rightSpan.textContent = 'Divine Orb';
  rightDiv.appendChild(rightSpan);
  rightOpt.appendChild(rightDiv);
  searchRight.appendChild(rightOpt);
  doc.body.appendChild(searchRight);

  const advPane = doc.createElement('div');
  advPane.className = 'search-advanced-pane';
  const advOpt = doc.createElement('span');
  advOpt.className = 'multiselect__option';
  const advDiv = doc.createElement('div');
  const advSpan = doc.createElement('span');
  advSpan.textContent = 'Divine Orb';
  advDiv.appendChild(advSpan);
  advOpt.appendChild(advDiv);
  advPane.appendChild(advOpt);
  doc.body.appendChild(advPane);

  const selectedSingle = doc.createElement('span');
  selectedSingle.className = 'multiselect__single';
  selectedSingle.textContent = 'The Wanderer Leather Vest';
  doc.body.appendChild(selectedSingle);

  patchUiLabels(doc, doc.body, dict, { displayMode: 'zh' });

  assert.equal(
    unique1.span.querySelector('.poe2zh-ui-zh')?.textContent,
    '漂泊旅者 皮革背心 (The Wanderer Leather Vest)'
  );
  assert.equal(unique1.span._textContent, '');
  assert.equal(
    unique2.span.querySelector('.poe2zh-ui-zh')?.textContent,
    '漂泊旅者 符煉皮革背心 (The Wanderer Runemastered Leather Vest)'
  );
  assert.equal(unique2.span._textContent, '');

  assert.equal(groupOpt.span.querySelector('.poe2zh-ui-zh')?.textContent, '護甲');
  assert.equal(
    disabledOpt.span.querySelector('.poe2zh-ui-zh')?.textContent,
    dict.ui['No elements found. Consider changing the search query.']
  );
  assert.equal(rightDiv.querySelector('.poe2zh-ui-zh')?.textContent, '神聖石');
  assert.equal(advDiv.querySelector('.poe2zh-ui-zh')?.textContent, '神聖石');
  assert.equal(selectedSingle.querySelector('.poe2zh-ui-zh')?.textContent, '漂泊旅者 皮革背心');

  syncDisplayModeText(doc.body, 'en');
  assert.equal(unique1.span._textContent, 'The Wanderer Leather Vest');
  assert.equal(unique2.span._textContent, 'The Wanderer Runemastered Leather Vest');
  assert.equal(selectedSingle._textContent, 'The Wanderer Leather Vest');
});

test('PoB compare button follows .searchBy, labels each state, and stays single across repatches', () => {
  const golden = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/pob-engine-golden.json'), 'utf8'));
  const warrior = golden.builds['pob-build-warrior.xml'];
  const mace = summarizePobResult(warrior.base.stats, warrior.items.find((i) => i.id === 'one-hand mace'));

  const doc = createMockDom();
  // The trade site's row: .left holds its hover buttons, then the item icon.
  const addRow = (id, leftChildren) => {
    const row = buildRowFromItem(doc, fetchItems.result[0], id);
    const left = doc.createElement('div');
    left.className = 'left';
    for (const cls of leftChildren) {
      const child = doc.createElement(cls === 'newItemContainer' ? 'div' : 'button');
      child.className = cls;
      left.appendChild(child);
    }
    row.insertBefore(left, row.children[0]);
    doc.resultset.appendChild(row);
    return { row, left };
  };
  const { row, left } = addRow('a', ['refresh', 'copy hidden', 'searchBy', 'newItemContainer']);
  const buttons = () => row.querySelectorAll('.poe2zh-pob-compare');
  const patchTwice = (pob) => {
    patchPobButton(doc, row, pob);
    patchPobButton(doc, row, pob);
  };

  patchTwice({ hasBuild: true, convertible: false });
  assert.equal(buttons().length, 0, 'no button for items PoB cannot equip');

  const cases = [
    [{ hasBuild: false }, 'no-build', '比較', /請先在側欄 PoB 分頁匯入構築/],
    [{ hasBuild: true }, 'idle', '比較', /DPS 與 EHP/],
    [{ hasBuild: true, state: { status: 'pending' } }, 'pending', '計算中…', /計算中/],
    [{ hasBuild: true, state: mace }, 'ok', 'DPS \u221239%EHP +1.4%⚠', /換上主手[\s\S]*1 行詞綴 PoB 無法解析/],
    [{ hasBuild: true, state: { status: 'no-slot', unparsed: [] } }, 'no-slot', '無可用槽位', /沒有可放這件物品的槽位/],
    [{ hasBuild: true, state: { status: 'error', error: 'ENGINE_ERROR' } }, 'error', '無法比較', /ENGINE_ERROR（點擊重試）/]
  ];
  for (const [pob, state, label, title] of cases) {
    patchTwice({ convertible: true, ...pob });
    assert.equal(buttons().length, 1, `${state}: one button`);
    const [button] = buttons();
    assert.equal(left.children[left.children.indexOf(row.querySelector('.searchBy')) + 1], button, `${state}: right after .searchBy`);
    assert.equal(button.getAttribute('data-state'), state);
    assert.equal(button.textContent, label);
    assert.match(button.title, title);
  }
  // The ok label keeps the up/down colours.
  patchTwice({ hasBuild: true, convertible: true, state: mace });
  assert.deepEqual(
    buttons()[0].children.map((c) => [c.textContent, c.className]),
    [['DPS \u221239%', 'poe2zh-pob-down'], ['EHP +1.4%', 'poe2zh-pob-up'], ['⚠', 'poe2zh-pob-warn']]
  );

  patchTwice({ hasBuild: true, convertible: true, state: { status: 'unsupported', detail: 'Waystone' } });
  assert.equal(buttons().length, 0, 'no button for bases PoB does not know');

  // Without the site's .searchBy the button still lands in .left.
  const bare = addRow('b', ['newItemContainer']);
  patchPobButton(doc, bare.row, { hasBuild: true, convertible: true });
  patchPobButton(doc, bare.row, { hasBuild: true, convertible: true });
  assert.equal(bare.row.querySelectorAll('.poe2zh-pob-compare').length, 1);
  assert.equal(bare.left.children.at(-1).className, 'poe2zh-pob-compare');
});

test('Copy item button sits immediately right of .searchBy before PoB compare button, updates state, and stays single', () => {
  const doc = createMockDom();
  const addRow = (id, leftChildren) => {
    const row = buildRowFromItem(doc, fetchItems.result[0], id);
    const left = doc.createElement('div');
    left.className = 'left';
    for (const cls of leftChildren) {
      const child = doc.createElement(cls === 'newItemContainer' ? 'div' : 'button');
      child.className = cls;
      left.appendChild(child);
    }
    row.insertBefore(left, row.children[0]);
    doc.resultset.appendChild(row);
    return { row, left };
  };

  const { row, left } = addRow('copy_a', ['refresh', 'copy hidden', 'searchBy', 'newItemContainer']);
  patchCopyItemButton(doc, row, { copyable: false });
  assert.equal(row.querySelectorAll('.poe2zh-copy-item').length, 0);

  // Order-independent: even if PoB button is mounted first, copy lands right after .searchBy and before PoB.
  patchPobButton(doc, row, { hasBuild: true, convertible: true });
  patchCopyItemButton(doc, row, { copyable: true, state: 'idle' });
  patchCopyItemButton(doc, row, { copyable: true, state: 'idle' });
  patchPobButton(doc, row, { hasBuild: true, convertible: true });

  const searchIdx = left.children.indexOf(row.querySelector('.searchBy'));
  assert.equal(row.querySelectorAll('.poe2zh-copy-item').length, 1);
  assert.equal(left.children[searchIdx + 1].className, 'poe2zh-copy-item');
  assert.equal(left.children[searchIdx + 2].className, 'poe2zh-pob-compare');
  assert.equal(left.children[searchIdx + 1].getAttribute('data-state'), 'idle');
  assert.match(left.children[searchIdx + 1].title, /複製裝備資訊/);

  patchCopyItemButton(doc, row, { copyable: true, state: 'copied' });
  assert.equal(left.children[searchIdx + 1].getAttribute('data-state'), 'copied');
  assert.match(left.children[searchIdx + 1].title, /已複製/);

  patchCopyItemButton(doc, row, { copyable: false });
  assert.equal(row.querySelectorAll('.poe2zh-copy-item').length, 0);
});

test('patchItemRow injects + / - quick-filter buttons for mods with statId, omits without statId, and stays idempotent', () => {
  const doc = createMockDom();
  const row = doc.createElement('div');
  row.className = 'row';
  row.setAttribute('data-id', 'qf_row_1');

  const hitModEl = doc.createElement('div');
  hitModEl.className = 'item-mod item-mod--explicit';
  const hitSpan = doc.createElement('span');
  hitSpan.className = 's lc';
  hitSpan.setAttribute('data-field', 'stat.explicit.stat_3299347043');
  hitSpan.textContent = '+65 to maximum Life';
  hitModEl.appendChild(hitSpan);

  const normalModEl = doc.createElement('div');
  normalModEl.className = 'item-mod item-mod--explicit';
  const normalSpan = doc.createElement('span');
  normalSpan.className = 's lc';
  normalSpan.setAttribute('data-field', 'stat.explicit.stat_2250533757');
  normalSpan.textContent = '10% increased Movement Speed';
  normalModEl.appendChild(normalSpan);

  const noStatModEl = doc.createElement('div');
  noStatModEl.className = 'item-mod item-mod--explicit';
  const noStatSpan = doc.createElement('span');
  noStatSpan.className = 's lc';
  noStatSpan.textContent = 'Some unhashed mod';
  noStatModEl.appendChild(noStatSpan);

  row.appendChild(hitModEl);
  row.appendChild(normalModEl);
  row.appendChild(noStatModEl);
  doc.resultset.appendChild(row);

  const filters = extractActiveFilters({
    query: {
      stats: [
        {
          type: 'weight',
          filters: [{ id: 'explicit.stat_3299347043', value: { min: 40, weight: 2.5 } }]
        }
      ]
    }
  });
  const settings = { displayMode: 'zh', highlightEnabled: true, currencyEnabled: false };

  patchItemRow(doc, row, null, filters, null, settings, dict);
  patchItemRow(doc, row, null, filters, null, settings, dict);

  for (const modEl of [hitModEl, normalModEl]) {
    assert.equal(modEl.getAttribute('data-poe2zh-qf'), '1');
    const wraps = modEl.querySelectorAll('.poe2zh-qf-wrap');
    assert.equal(wraps.length, 1);
    const btns = wraps[0].querySelectorAll('.poe2zh-qf-btn');
    assert.equal(btns.length, 2);
    assert.equal(btns[0].getAttribute('data-poe2zh-qf-mode'), 'and');
    assert.equal(btns[0].textContent, '+');
    assert.equal(btns[1].getAttribute('data-poe2zh-qf-mode'), 'not');
    assert.equal(btns[1].textContent, '−');
  }

  const normalZh = normalModEl.querySelector('.poe2zh-mod-zh')?.textContent;
  assert.ok(normalZh);
  const normalWrap = normalModEl.querySelector('.poe2zh-qf-wrap');
  assert.equal(normalWrap.getAttribute('data-poe2zh-stat-id'), 'explicit.stat_2250533757');
  assert.match(normalWrap.querySelector('.poe2zh-qf-add').getAttribute('aria-label'), new RegExp(normalZh));

  assert.equal(hitModEl.lastElementChild?.className, 'poe2zh-weight-badge');

  assert.equal(noStatModEl.querySelectorAll('.poe2zh-qf-wrap').length, 0);
  assert.equal(noStatModEl.getAttribute('data-poe2zh-qf'), null);

  patchUiLabels(doc, row, dict, settings);
  assert.equal(normalSpan.textContent, '10% increased Movement Speed');
});

test('patchUiLabels translates main.trade__main h3 result counts and teleported .trade__navigation tabs', () => {
  const doc = createMockDom();
  const main = doc.createElement('main');
  main.className = 'trade__main';
  const heading = doc.createElement('h3');
  heading.textContent = 'Showing 10 results (42 matched)';
  main.appendChild(heading);

  const nav = doc.createElement('div');
  nav.className = 'trade__navigation';
  const li = doc.createElement('li');
  li.className = 'menu-search';
  const link = doc.createElement('a');
  const labelSpan = doc.createElement('span');
  labelSpan.textContent = 'Search Listed Items';
  link.appendChild(labelSpan);
  li.appendChild(link);
  nav.appendChild(li);

  const settings = { displayMode: 'zh', highlightEnabled: true, currencyEnabled: false };
  patchUiLabels(doc, main, dict, settings);
  patchUiLabels(doc, nav, dict, settings);

  assert.equal(heading.querySelector('.poe2zh-ui-zh')?.textContent, '顯示 10 筆結果（共符合 42 筆）');
  assert.equal(labelSpan.getAttribute('data-poe2zh-ui-matched'), '1');
  assert.equal(labelSpan.querySelector('.poe2zh-ui-zh')?.textContent, dict.ui['Search Listed Items']);
});

test('patchUiLabels formats .filter-select-mutate stat options bilingually while keeping groups, notices, and PoE1 mutate badges pure Chinese', () => {
  const poe1Dict = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/dictionary-poe1.json'), 'utf8'));
  const doc = createMockDom();
  const mutateWrap = doc.createElement('div');
  mutateWrap.className = 'multiselect filter-select-mutate';

  const makeOpt = (text, extraClass = '') => {
    const opt = doc.createElement('span');
    opt.className = extraClass ? `multiselect__option ${extraClass}` : 'multiselect__option';
    const div = doc.createElement('div');
    const span = doc.createElement('span');
    span.textContent = text;
    div.appendChild(span);
    opt.appendChild(div);
    return { opt, div, span };
  };

  const statOpt = makeOpt('+# to maximum Life');
  const groupOpt = makeOpt('Explicit', 'multiselect__option--group');
  const emptyOpt = makeOpt(
    'No elements found. Consider changing the search query.',
    'multiselect__option--disabled'
  );
  mutateWrap.appendChild(statOpt.opt);
  mutateWrap.appendChild(groupOpt.opt);
  mutateWrap.appendChild(emptyOpt.opt);
  doc.body.appendChild(mutateWrap);

  patchUiLabels(doc, doc.body, dict, { displayMode: 'zh' });

  assert.equal(statOpt.div.querySelector('.poe2zh-ui-zh')?.textContent, '+#最大生命 (+# to maximum Life)');
  assert.equal(groupOpt.div.querySelector('.poe2zh-ui-zh')?.textContent, '外顯');
  assert.equal(
    emptyOpt.div.querySelector('.poe2zh-ui-zh')?.textContent,
    dict.ui['No elements found. Consider changing the search query.']
  );

  const poe1Doc = createMockDom();
  const poe1Wrap = poe1Doc.createElement('div');
  poe1Wrap.className = 'multiselect filter-select-mutate';
  const enchantOpt = poe1Doc.createElement('span');
  enchantOpt.className = 'multiselect__option';
  const enchantTag = poe1Doc.createElement('i');
  enchantTag.className = 'mutate-type';
  enchantTag.textContent = 'enchant';
  const enchantDiv = poe1Doc.createElement('div');
  const enchantSpan = poe1Doc.createElement('span');
  enchantSpan.textContent = '+# to maximum Life';
  enchantDiv.appendChild(enchantSpan);
  enchantOpt.appendChild(enchantTag);
  enchantOpt.appendChild(enchantDiv);
  poe1Wrap.appendChild(enchantOpt);
  poe1Doc.body.appendChild(poe1Wrap);

  patchUiLabels(poe1Doc, poe1Doc.body, poe1Dict, { displayMode: 'zh' });

  assert.equal(enchantTag.querySelector('.poe2zh-ui-zh')?.textContent, '附魔');
  assert.equal(enchantDiv.querySelector('.poe2zh-ui-zh')?.textContent, '+# 最大生命 (+# to maximum Life)');
});

test('patchUiLabels formats Item Category and Item Rarity dropdown options bilingually in PoE2 and PoE1 while keeping notices, selected values, and other filters pure Chinese', () => {
  const poe1Dict = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/dictionary-poe1.json'), 'utf8'));

  const buildFilterDom = (doc) => {
    const pane = doc.createElement('div');
    pane.className = 'search-advanced-pane';
    doc.body.appendChild(pane);

    const makeFilter = (titleText, selectedText, optionTexts) => {
      const filter = doc.createElement('div');
      filter.className = 'filter';
      const title = doc.createElement('div');
      title.className = 'filter-title';
      title.textContent = titleText;
      filter.appendChild(title);

      let single = null;
      if (selectedText !== null) {
        single = doc.createElement('span');
        single.className = 'multiselect__single';
        single.textContent = selectedText;
        filter.appendChild(single);
      }

      const options = optionTexts.map((text) => {
        const opt = doc.createElement('span');
        opt.className = 'multiselect__option';
        const div = doc.createElement('div');
        const span = doc.createElement('span');
        span.textContent = text;
        div.appendChild(span);
        opt.appendChild(div);
        filter.appendChild(opt);
        return { opt, div, span };
      });

      pane.appendChild(filter);
      return { filter, title, single, options };
    };

    return { makeFilter };
  };

  const poe2Doc = createMockDom();
  const { makeFilter } = buildFilterDom(poe2Doc);
  const category = makeFilter('Item Category', 'Body Armour', [
    'Body Armour',
    'Any',
    'No elements found. Consider changing the search query.'
  ]);
  const rarity = makeFilter('Item Rarity', 'Rare', ['Rare', 'Unique (Foil)']);
  const saleType = makeFilter('Sale Type', null, ['Buyout or Fixed Price']);

  patchUiLabels(poe2Doc, poe2Doc.body, dict, { displayMode: 'zh' });

  assert.equal(category.options[0].div.querySelector('.poe2zh-ui-zh')?.textContent, '胸甲 (Body Armour)');
  assert.equal(category.options[1].div.querySelector('.poe2zh-ui-zh')?.textContent, '任何 (Any)');
  assert.equal(
    category.options[2].div.querySelector('.poe2zh-ui-zh')?.textContent,
    dict.ui['No elements found. Consider changing the search query.']
  );
  assert.equal(category.single.querySelector('.poe2zh-ui-zh')?.textContent, '胸甲');

  assert.equal(rarity.options[0].div.querySelector('.poe2zh-ui-zh')?.textContent, '稀有 (Rare)');
  assert.equal(rarity.options[1].div.querySelector('.poe2zh-ui-zh')?.textContent, '傳奇 (貼模) (Unique (Foil))');
  assert.equal(rarity.single.querySelector('.poe2zh-ui-zh')?.textContent, '稀有');

  assert.equal(
    saleType.options[0].div.querySelector('.poe2zh-ui-zh')?.textContent,
    dict.ui['Buyout or Fixed Price']
  );

  const poe1Doc = createMockDom();
  const poe1Builder = buildFilterDom(poe1Doc);
  const poe1Category = poe1Builder.makeFilter('Item Category', 'Body Armour', ['Body Armour']);
  const poe1Rarity = poe1Builder.makeFilter('Item Rarity', 'Rare', ['Rare']);

  patchUiLabels(poe1Doc, poe1Doc.body, poe1Dict, { displayMode: 'zh' });

  assert.equal(poe1Category.options[0].div.querySelector('.poe2zh-ui-zh')?.textContent, '胸甲 (Body Armour)');
  assert.equal(poe1Rarity.options[0].div.querySelector('.poe2zh-ui-zh')?.textContent, '稀有 (Rare)');
});
