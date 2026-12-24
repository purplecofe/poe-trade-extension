import { formatEquivalentPrice } from '../core/currency.js';
import { normalizeDisplayMode } from '../core/protocol.js';
import { matchModToFilters } from '../core/highlighter.js';
import { formatPct, trend } from '../core/pob-delta.js';
import { QUICK_FILTER_MODES } from '../core/quick-filter.js';
import {
  formatCategoryGroupLabel,
  formatTierOptionLabel,
  getTierFilterUpdate,
  getTiersByStatId,
  lookupStatTierGroups,
  lookupStatTiers,
  resolveCategoryFilter,
  resolveCategoryId
} from '../core/tiers.js';
import {
  formatPlaceholder,
  formatSearchOptionLabel,
  normalizeMod,
  translateItemName,
  translateItemSearchLabel,
  translateListedTime,
  translateMod,
  translateStatSearchLabel,
  translateUiLabel
} from '../core/translator.js';

const BATCH_SIZE = 20;
const hiddenTextOriginals = new WeakMap();
const IGNORED_PURE_TAGS = new Set(['STRONG', 'B', 'MARK', 'EM']);
const MOD_SELECTORS = [
  ['implicit', '.implicitMod'],
  ['explicit', '.explicitMod'],
  ['enchant', '.enchantMod'],
  ['fractured', '.fracturedMod'],
  ['rune', '.runeMod'],
  ['desecrated', '.desecratedMod'],
  ['crafted', '.craftedMod'],
  ['pseudo', '.pseudoMod'],
  ['utility', '.utilityMod'],
  ['veiled', '.veiledMod'],
  ['scourge', '.scourgeMod'],
  ['crucible', '.crucibleMod'],
  ['mutated', '.mutatedMod'],
  ['imbued', '.imbuedMod']
];

// Nodes whose text is not part of the page's original label
const NON_SOURCE_CLASSES = [
  'poe2zh-ui-zh',
  'poe2zh-mod-zh',
  'poe2zh-item-zh',
  'poe2zh-add-zh',
  'poe2zh-req-zh',
  'poe2zh-tier-wrap',
  'poe2zh-tier-select',
  'poe2zh-qf-wrap',
  'poe2zh-qf-btn',
  'filter-tip'
];
const NON_PRICE_CLASSES = ['price-label', 'currency-text', 'poe2zh-price-eq', 'poe2zh-ui-zh'];
const BILINGUAL_FILTER_TITLES = new Set(['Item Category', 'Item Rarity']);
const NON_OPTION_MESSAGES = new Set([
  'no elements found. consider changing the search query.',
  'list is empty.'
]);

const UI_LABEL_SELECTORS = [
  'li[class^="menu-"] a > span',
  '.filter-title.filter-title-clickable > span',
  '.filter-title',
  '.filter-group-header .title',
  '.search-advanced-pane .title',
  '.filter-group-header button',
  '.mutate-type',
  '.multiselect__placeholder',
  '.multiselect__single',
  '.multiselect__option > span',
  '.multiselect__option',
  '.search-bar button > span',
  '.search-bar button',
  '.controls button > span',
  '.controls button',
  '.btn.live-btn > span',
  '.btn-group button',
  '.load-more-btn > span',
  '.load-more-btn',
  '.ignore-btn',
  '.btns button',
  '.nav-tabs a',
  '.tabs a',
  '.whisper-btn',
  '.direct-btn',
  '.item-popup__property .lc > span:first-child',
  '.item-popup__property--skill > span:not(.keyword)',
  '.item-popup__property--requirements span[data-field] > span:not([style])',
  '.price-label',
  '[data-field="price"] > span:first-child',
  '.currency-text > span',
  '.info > small',
  '.verifiedStatus',
  '.results h3',
  '#trade h3',
  'main.trade__main h3'
];

const RESULT_COUNT_RE = /^Showing\s+(\d+)\s+results?\s+\((\d+)\s+matched\)$/i;

export function applyDisplayClasses(doc, settings) {
  const root = doc?.documentElement;
  if (!root?.classList) return;

  root.classList.remove('poe2zh-mode-zh', 'poe2zh-mode-en');
  const mode = normalizeDisplayMode(settings?.displayMode);
  root.classList.add(`poe2zh-mode-${mode}`);

  if (settings?.highlightEnabled !== false) {
    root.classList.add('poe2zh-hl-on');
  } else {
    root.classList.remove('poe2zh-hl-on');
  }

  if (settings?.currencyEnabled !== false) {
    root.classList.add('poe2zh-fx-on');
  } else {
    root.classList.remove('poe2zh-fx-on');
  }
}

function nextFrame(win) {
  if (win && typeof win.requestAnimationFrame === 'function') {
    return new Promise((resolve) => win.requestAnimationFrame(resolve));
  }
  return Promise.resolve();
}

export async function runBatched(items, fn, win = typeof window !== 'undefined' ? window : null) {
  for (let i = 0; i < items.length; i += BATCH_SIZE) {
    const batch = items.slice(i, i + BATCH_SIZE);
    await nextFrame(win);
    for (const item of batch) {
      fn(item);
    }
    if (globalThis.scheduler?.yield) {
      await globalThis.scheduler.yield();
    }
  }
}

function hasAnyClass(node, classNames) {
  return classNames.some((name) => node.classList?.contains(name));
}

function isSourceSpan(node) {
  return node.tagName === 'SPAN' && !node.classList?.contains('poe2zh-ui-zh');
}

function ensureChildSpan(doc, parent, className, before = null) {
  const existing = parent.querySelector(`.${className}`);
  if (existing) return existing;
  const span = doc.createElement('span');
  span.className = className;
  parent.insertBefore(span, before);
  return span;
}

// Original text of a text node, even while it is blanked; keeps the stored original in sync.
function readTextNode(node) {
  if (node.nodeValue === '') return hiddenTextOriginals.get(node) || '';
  if (hiddenTextOriginals.has(node)) hiddenTextOriginals.set(node, node.nodeValue);
  return node.nodeValue || '';
}

function setTextNodeHidden(node, shouldHide) {
  if (shouldHide) {
    if (node.nodeValue !== '') {
      hiddenTextOriginals.set(node, node.nodeValue);
      node.nodeValue = '';
    }
  } else if (node.nodeValue === '' && hiddenTextOriginals.has(node)) {
    node.nodeValue = hiddenTextOriginals.get(node);
  }
}

function getLogicalDirectText(el) {
  if (!el) return '';
  if (el.childNodes && el.childNodes.length > 0) {
    let out = '';
    for (const node of el.childNodes) {
      if (node.nodeType === 3) out += readTextNode(node);
    }
    return out;
  }
  if (el._textContent) {
    if (el._hiddenOrigText !== undefined) {
      el._hiddenOrigText = el._textContent;
    }
    return el._textContent;
  }
  return el._hiddenOrigText || '';
}

function setDirectTextHidden(el, shouldHide) {
  if (!el) return;
  if (el.childNodes && el.childNodes.length > 0) {
    for (const node of el.childNodes) {
      if (node.nodeType === 3) setTextNodeHidden(node, shouldHide);
    }
    return;
  }
  if (shouldHide) {
    if (el._textContent) {
      el._hiddenOrigText = el._textContent;
      el._textContent = '';
    }
  } else if (!el._textContent && el._hiddenOrigText) {
    el._textContent = el._hiddenOrigText;
  }
}

export function syncDisplayModeText(rootEl, displayMode = 'zh') {
  if (!rootEl) return;
  const hideEn = displayMode !== 'en';

  for (const el of rootEl.querySelectorAll('[data-poe2zh-ui-pure="1"][data-poe2zh-ui-matched="1"]')) {
    setDirectTextHidden(el, hideEn);
  }
  for (const el of rootEl.querySelectorAll('.itemPopupAdditional')) {
    for (const child of Array.from(el.children || [])) {
      if (child.tagName === 'SPAN' && child.getAttribute?.('data-poe2zh-add-matched') === '1') {
        setDirectTextHidden(child, hideEn);
      }
    }
  }
  patchRequirementsPrefix(null, rootEl, { displayMode });
  for (const el of rootEl.querySelectorAll(
    '.item-popup__header-line[data-poe2zh-item-translated="1"], .itemName[data-poe2zh-item-translated="1"]'
  )) {
    if (el.classList?.contains('itemName') && el.getAttribute('data-poe2zh-has-lc') === '1') continue;
    setDirectTextHidden(el, hideEn);
  }
}

function extractOwnTextWithoutInjected(el) {
  if (!el) return '';
  if (el.childNodes && el.childNodes.length > 0) {
    let out = '';
    for (const node of el.childNodes) {
      if (node.nodeType === 3) {
        out += readTextNode(node);
      } else if (node.nodeType === 1 && !hasAnyClass(node, NON_SOURCE_CLASSES)) {
        out += extractOwnTextWithoutInjected(node);
      }
    }
    return out;
  }
  if (Array.isArray(el.children) && el.children.length > 0) {
    const childText = el.children
      .filter((c) => !hasAnyClass(c, NON_SOURCE_CLASSES))
      .map((c) => extractOwnTextWithoutInjected(c))
      .join('');
    return getLogicalDirectText(el) + childText;
  }
  return getLogicalDirectText(el);
}

function patchModQuickFilterButtons(doc, modEl, mod) {
  if (!doc || !modEl || !mod?.statId) {
    modEl?.querySelector?.('.poe2zh-qf-wrap')?.remove();
    modEl?.removeAttribute?.('data-poe2zh-qf');
    return;
  }

  const label = modEl.querySelector('.poe2zh-mod-zh')?.textContent?.trim() || mod.plainEn || mod.statId;
  if (modEl.getAttribute('data-poe2zh-qf') !== '1') {
    modEl.setAttribute('data-poe2zh-qf', '1');
  }

  let wrap = modEl.querySelector('.poe2zh-qf-wrap');
  if (!wrap) {
    wrap = doc.createElement('span');
    wrap.className = 'poe2zh-qf-wrap';
    wrap.setAttribute('data-poe2zh-stat-id', mod.statId);
    wrap.setAttribute('data-poe2zh-stat-label', label);

    for (const [mode, btnClass] of [
      ['and', 'poe2zh-qf-btn poe2zh-qf-add'],
      ['not', 'poe2zh-qf-btn poe2zh-qf-not']
    ]) {
      const cfg = QUICK_FILTER_MODES[mode];
      const btn = doc.createElement('button');
      btn.type = 'button';
      btn.setAttribute('type', 'button');
      btn.className = btnClass;
      btn.setAttribute('data-poe2zh-qf-mode', mode);
      btn.title = cfg.buttonLabel;
      btn.setAttribute('aria-label', `${cfg.buttonLabel}：${label}`);
      btn.textContent = cfg.symbol;
      wrap.appendChild(btn);
    }

    const weightBadge = modEl.querySelector('.poe2zh-weight-badge');
    if (weightBadge) {
      modEl.insertBefore(wrap, weightBadge);
    } else {
      modEl.appendChild(wrap);
    }
    return;
  }

  if (wrap.getAttribute('data-poe2zh-stat-id') !== mod.statId) {
    wrap.setAttribute('data-poe2zh-stat-id', mod.statId);
  }
  if (wrap.getAttribute('data-poe2zh-stat-label') !== label) {
    wrap.setAttribute('data-poe2zh-stat-label', label);
    for (const btn of wrap.querySelectorAll('.poe2zh-qf-btn')) {
      const cfg = QUICK_FILTER_MODES[btn.getAttribute('data-poe2zh-qf-mode')];
      if (cfg) {
        btn.setAttribute('aria-label', `${cfg.buttonLabel}：${label}`);
      }
    }
  }
}

function applyModHit(doc, modEl, hit) {
  if (!hit.matched) {
    modEl.removeAttribute('data-poe2zh-hit');
    modEl.querySelector('.poe2zh-weight-badge')?.remove();
    return;
  }
  modEl.setAttribute('data-poe2zh-hit', '1');
  if (hit.weight === undefined) return;
  const badge = ensureChildSpan(doc, modEl, 'poe2zh-weight-badge');
  const label = `W:${hit.weight}`;
  if (badge.textContent !== label) badge.textContent = label;
  // Re-appending an already-last badge would retrigger our own MutationObserver every frame.
  if (modEl.lastElementChild !== badge) modEl.appendChild(badge);
}

function patchRealPoe2Mods(doc, rowEl, normalizedItem, activeFilters, dict) {
  const modEls = Array.from(rowEl.querySelectorAll('.item-mod'));
  if (modEls.length === 0) return false;

  const modsByStatId = new Map();
  if (normalizedItem?.modsByDomain) {
    for (const list of Object.values(normalizedItem.modsByDomain)) {
      for (const m of list) {
        if (m.statId && !modsByStatId.has(m.statId)) {
          modsByStatId.set(m.statId, m);
        }
      }
    }
  }

  for (const modEl of modEls) {
    const fieldSpan =
      modEl.querySelector('[data-field^="stat."]') ||
      modEl.querySelector('.lc.s') ||
      modEl.querySelector('.lc');
    if (!fieldSpan) continue;

    const dataField = fieldSpan.getAttribute('data-field') || '';
    const statId = dataField.startsWith('stat.') ? dataField.slice(5) : '';
    const mod =
      (statId && modsByStatId.get(statId)) ||
      normalizeMod({
        description: extractOwnTextWithoutInjected(fieldSpan).trim(),
        hash: dataField
      });

    if (!modEl.hasAttribute('data-poe2zh-mod-done')) {
      const translated = translateMod(mod, dict);
      if (translated.matched) {
        modEl.setAttribute('data-poe2zh-translated', '1');
        modEl.setAttribute('data-poe2zh-has-s-lc', '1');
        const zhSpan = ensureChildSpan(doc, modEl, 'poe2zh-mod-zh');
        zhSpan.textContent = translated.tw;
      }
      modEl.setAttribute('data-poe2zh-mod-done', '1');
    }

    patchModQuickFilterButtons(doc, modEl, mod);
    applyModHit(doc, modEl, matchModToFilters(mod, activeFilters));
  }

  return true;
}

function getLegacyDomainMods(normalizedItem, domain) {
  const direct = normalizedItem.modsByDomain?.[domain];
  if (Array.isArray(direct) && direct.length > 0) return direct;
  // Trade1 fetch embeds crafted & fractured mods inside explicitMods via flags/domain.
  if (domain === 'crafted' || domain === 'fractured') {
    const exp = normalizedItem.modsByDomain?.explicit || [];
    return exp.filter((m) => m.domain === domain || Boolean(m.flags?.[domain]));
  }
  return [];
}

function patchLegacyMods(doc, rowEl, normalizedItem, activeFilters, dict) {
  if (!normalizedItem) return;

  for (const [domain, selector] of MOD_SELECTORS) {
    const modEls = Array.from(rowEl.querySelectorAll(selector));
    if (modEls.length === 0) continue;
    const domainMods = getLegacyDomainMods(normalizedItem, domain);

    for (let i = 0; i < modEls.length; i++) {
      const modEl = modEls[i];
      const mod = domainMods[i];

      if (!modEl.hasAttribute('data-poe2zh-mod-done')) {
        const translated = translateMod(
          mod || normalizeMod({ description: extractOwnTextWithoutInjected(modEl).trim() }),
          dict
        );
        if (translated.matched) {
          const hasLc = Boolean(modEl.querySelector('.lc'));
          modEl.setAttribute('data-poe2zh-translated', '1');
          modEl.setAttribute('data-poe2zh-has-lc', hasLc ? '1' : '0');
          const zhSpan = ensureChildSpan(doc, modEl, 'poe2zh-mod-zh');
          zhSpan.textContent = translated.tw;
        }
        modEl.setAttribute('data-poe2zh-mod-done', '1');
      }

      patchModQuickFilterButtons(doc, modEl, mod);
      applyModHit(doc, modEl, matchModToFilters(mod, activeFilters));
    }
  }
}

function patchItemHeader(doc, rowEl, normalizedItem, dict, settings) {
  const hideHeaderEn = (settings?.displayMode || 'zh') !== 'en';
  const headerLines = Array.from(rowEl.querySelectorAll('.item-popup__header-line'));
  if (headerLines.length > 0) {
    for (const lineEl of headerLines) {
      if (!lineEl.hasAttribute('data-poe2zh-name-done')) {
        const raw = extractOwnTextWithoutInjected(lineEl).trim();
        const tw = (raw && dict?.items?.[raw]) || translateUiLabel(raw, dict);
        if (tw) {
          lineEl.setAttribute('data-poe2zh-item-translated', '1');
          const nameSpan = ensureChildSpan(doc, lineEl, 'poe2zh-item-zh');
          nameSpan.textContent = tw;
        }
        lineEl.setAttribute('data-poe2zh-name-done', '1');
      }
      if (lineEl.getAttribute('data-poe2zh-item-translated') === '1') {
        setDirectTextHidden(lineEl, hideHeaderEn);
      }
    }
    return;
  }

  if (!normalizedItem) return;
  const headerEl = rowEl.querySelector('.itemHeader .itemName') || rowEl.querySelector('.itemName');
  if (headerEl) {
    if (!headerEl.hasAttribute('data-poe2zh-name-done')) {
      const { twName, twBase } = translateItemName(normalizedItem.name, normalizedItem.baseType, dict);
      const label = [twName, twBase].filter(Boolean).join(' · ');
      if (label) {
        const hasLc = Boolean(headerEl.querySelector('.lc'));
        headerEl.setAttribute('data-poe2zh-item-translated', '1');
        headerEl.setAttribute('data-poe2zh-has-lc', hasLc ? '1' : '0');
        const nameSpan = ensureChildSpan(doc, headerEl, 'poe2zh-item-zh');
        nameSpan.textContent = label;
      }
      headerEl.setAttribute('data-poe2zh-name-done', '1');
    }
    if (
      headerEl.getAttribute('data-poe2zh-item-translated') === '1' &&
      headerEl.getAttribute('data-poe2zh-has-lc') !== '1'
    ) {
      setDirectTextHidden(headerEl, hideHeaderEn);
    }
  }
}

function patchItemAdditional(doc, rootEl, dict, settings) {
  if (!doc || !rootEl || !dict) return;
  const hideUiEn = (settings?.displayMode || 'zh') !== 'en';
  const containers = rootEl.querySelectorAll('.itemPopupAdditional');
  for (const container of containers) {
    const spans = Array.from(container.children || []).filter(
      (c) => c.tagName === 'SPAN' && c.hasAttribute?.('data-field')
    );
    for (const span of spans) {
      const directLabel = getLogicalDirectText(span).trim();
      if (!directLabel) continue;
      if (span.getAttribute('data-poe2zh-add-src') !== directLabel) {
        span.setAttribute('data-poe2zh-add-src', directLabel);
        const tw = translateUiLabel(directLabel, dict);
        if (tw) {
          const firstValChild =
            Array.from(span.children || []).find((c) => !c.classList?.contains('poe2zh-add-zh')) ||
            null;
          ensureChildSpan(doc, span, 'poe2zh-add-zh', firstValChild).textContent = tw;
          span.setAttribute('data-poe2zh-add-matched', '1');
        } else {
          span.removeAttribute('data-poe2zh-add-matched');
          span.querySelector('.poe2zh-add-zh')?.remove();
        }
      }
      setDirectTextHidden(span, hideUiEn && span.getAttribute('data-poe2zh-add-matched') === '1');
    }
  }
}

function patchRequirementsPrefix(doc, rootEl, settings) {
  if (!rootEl) return;
  const hideUiEn = (settings?.displayMode || 'zh') !== 'en';
  const reqRows = rootEl.querySelectorAll('.item-popup__property--requirements');
  for (const row of reqRows) {
    const lcs = Array.from(row.children || []).filter((c) => c.classList?.contains('lc'));
    for (const lc of lcs) {
      if (lc.childNodes && lc.childNodes.length > 0) {
        const reqNode = Array.from(lc.childNodes).find((node) => {
          if (node.nodeType !== 3) return false;
          return /^\s*Requires:\s*$/i.test(readTextNode(node));
        });
        if (!reqNode) continue;
        if (doc && !lc.querySelector('.poe2zh-req-zh')) {
          ensureChildSpan(doc, lc, 'poe2zh-req-zh', reqNode).textContent = '需求：';
        }
        setTextNodeHidden(reqNode, hideUiEn);
      } else if (/^\s*Requires:\s*$/i.test(getLogicalDirectText(lc))) {
        if (doc && !lc.querySelector('.poe2zh-req-zh')) {
          ensureChildSpan(doc, lc, 'poe2zh-req-zh', lc.children?.[0] || null).textContent = '需求：';
        }
        setDirectTextHidden(lc, hideUiEn);
      }
    }
  }
}

function extractTextForPriceAmount(el) {
  if (!el) return '';
  if (el.childNodes && el.childNodes.length > 0) {
    let out = '';
    for (const node of el.childNodes) {
      if (node.nodeType === 3) {
        out += node.nodeValue || '';
      } else if (node.nodeType === 1 && !hasAnyClass(node, NON_PRICE_CLASSES)) {
        out += extractTextForPriceAmount(node);
      }
    }
    return out;
  }
  if (Array.isArray(el.children) && el.children.length > 0) {
    return (
      (el._textContent || '') +
      el.children
        .filter((c) => !hasAnyClass(c, NON_PRICE_CLASSES))
        .map((c) => extractTextForPriceAmount(c))
        .join('')
    );
  }
  return el.textContent || '';
}

export function extractDomPrice(priceEl, dict) {
  if (!priceEl) return null;
  const img = priceEl.querySelector('.currency-text img');
  let currencyId = (img?.getAttribute?.('alt') || img?.getAttribute?.('title') || '')
    .trim()
    .toLowerCase();

  if (!currencyId) {
    const curSpan = priceEl.querySelector('.currency-text > span') || priceEl.querySelector('.currency-text');
    const rawCur = extractOwnTextWithoutInjected(curSpan).trim().toLowerCase();
    if (rawCur) {
      if (dict?.static?.[rawCur]) {
        currencyId = rawCur;
      } else if (dict?.static) {
        for (const [id, entry] of Object.entries(dict.static)) {
          if (entry?.en && entry.en.toLowerCase() === rawCur) {
            currencyId = id;
            break;
          }
        }
      }
    }
  }

  if (!currencyId) return null;
  const amountScope = priceEl.querySelector('[data-field="price"]') || priceEl;
  const rawNumText = extractTextForPriceAmount(amountScope).replace(/,/g, '');
  const numMatch = /(\d+(?:\.\d+)?)/.exec(rawNumText);
  const amount = numMatch ? Number(numMatch[1]) : NaN;
  if (!Number.isFinite(amount) || amount <= 0) return null;

  return { amount, currency: currencyId };
}

// Label and tooltip of the PoB compare button in each state.
const POB_BUTTON_VIEWS = {
  'no-build': () => ({ parts: [['比較']], title: '請先在側欄 PoB 分頁匯入構築' }),
  idle: () => ({ parts: [['比較']], title: '用 PoB 計算換上這件物品後的 DPS 與 EHP 變化' }),
  pending: () => ({ parts: [['計算中…']], title: 'PoB 計算中' }),
  'no-slot': () => ({ parts: [['無可用槽位']], title: '目前武器組沒有可放這件物品的槽位（點擊查看）' }),
  error: ({ error, detail }) => ({ parts: [['無法比較']], title: `PoB 無法比較：${detail || error}（點擊重試）` }),
  ok: ({ best, unparsed }) => {
    const notes = [...best.warnings, unparsed.length ? `${unparsed.length} 行詞綴 PoB 無法解析` : ''].filter(Boolean);
    return {
      parts: [
        [`DPS ${formatPct(best.dps)}`, trend(best.dps)],
        [`EHP ${formatPct(best.ehp)}`, trend(best.ehp)],
        ...(notes.length ? [['⚠', 'warn']] : [])
      ],
      title: [`換上${best.slotLabel}`, ...notes, '（點擊查看完整比較）'].join('\n')
    };
  }
};

const COPY_BUTTON_VIEWS = {
  idle: { label: '複製', title: '複製裝備資訊（PoB 格式）' },
  copied: { label: '✓', title: '已複製裝備資訊' },
  error: { label: '!', title: '複製裝備資訊失敗' }
};

function createCopyButtonIcon(doc, state) {
  if (typeof doc.createElementNS !== 'function') {
    const span = doc.createElement('span');
    span.textContent = COPY_BUTTON_VIEWS[state].label;
    return span;
  }
  const NS = 'http://www.w3.org/2000/svg';
  const svg = doc.createElementNS(NS, 'svg');
  svg.setAttribute('width', '15');
  svg.setAttribute('height', '15');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.5');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  if (state === 'copied') {
    const path = doc.createElementNS(NS, 'path');
    path.setAttribute('d', 'M3.5 8.5l3 3 6-7');
    svg.appendChild(path);
    return svg;
  }
  if (state === 'error') {
    const line = doc.createElementNS(NS, 'path');
    line.setAttribute('d', 'M8 4v5M8 12h.01');
    svg.appendChild(line);
    return svg;
  }
  const rect = doc.createElementNS(NS, 'rect');
  rect.setAttribute('x', '5.5');
  rect.setAttribute('y', '4.5');
  rect.setAttribute('width', '7.5');
  rect.setAttribute('height', '9');
  rect.setAttribute('rx', '1.2');
  const back = doc.createElementNS(NS, 'path');
  back.setAttribute('d', 'M10.5 4.5V3.2A1.2 1.2 0 0 0 9.3 2H4.2A1.2 1.2 0 0 0 3 3.2v7.6A1.2 1.2 0 0 0 4.2 12h1.3');
  svg.appendChild(back);
  svg.appendChild(rect);
  return svg;
}

// Copy item (in-game Ctrl+C / PoB format) button, directly to the right of the site's .searchBy filter button.
export function patchCopyItemButton(doc, rowEl, { copyable, state = 'idle' }) {
  const existing = rowEl.querySelector('.poe2zh-copy-item');
  if (!copyable) {
    existing?.remove();
    return;
  }
  const key = COPY_BUTTON_VIEWS[state] ? state : 'idle';
  const view = COPY_BUTTON_VIEWS[key];

  let button = existing;
  if (!button) {
    button = doc.createElement('button');
    button.setAttribute('type', 'button');
    button.className = 'poe2zh-copy-item';
  }
  const searchBy = rowEl.querySelector('.searchBy');
  const pobBtn = rowEl.querySelector('.poe2zh-pob-compare');
  if (searchBy) {
    if (searchBy.nextSibling !== button) {
      searchBy.parentNode.insertBefore(button, searchBy.nextSibling);
    }
  } else if (pobBtn) {
    if (button.nextSibling !== pobBtn) {
      pobBtn.parentNode.insertBefore(button, pobBtn);
    }
  } else if (!button.parentNode) {
    const parent = rowEl.querySelector('.left') || rowEl;
    parent.appendChild(button);
  }

  if (button.getAttribute('data-state') === key && button.getAttribute('data-sig') === key) return;
  button.setAttribute('data-state', key);
  button.setAttribute('aria-label', view.title);
  button.title = view.title;
  button.textContent = '';
  button.appendChild(createCopyButtonIcon(doc, key));
  button.setAttribute('data-sig', key);
}

// PoB compare button, right after the site's own row buttons (.left > .refresh, .copy, .searchBy)
// and our copy button (.poe2zh-copy-item) when present.
// `pob` is { hasBuild, convertible, state }: state is undefined until the item is compared, then
// { status: 'pending' } or a summarizePobResult() result.
export function patchPobButton(doc, rowEl, { hasBuild, convertible, state }) {
  const existing = rowEl.querySelector('.poe2zh-pob-compare');
  if (!convertible || state?.status === 'unsupported') {
    existing?.remove();
    return;
  }
  const key = hasBuild ? state?.status || 'idle' : 'no-build';
  const view = { key, ...POB_BUTTON_VIEWS[key](state) };

  let button = existing;
  if (!button) {
    button = doc.createElement('button');
    button.setAttribute('type', 'button');
    button.className = 'poe2zh-pob-compare';
  }
  const anchor = rowEl.querySelector('.poe2zh-copy-item') || rowEl.querySelector('.searchBy');
  if (anchor ? anchor.nextSibling !== button : !button.parentNode) {
    const parent = anchor?.parentNode || rowEl.querySelector('.left') || rowEl;
    parent.insertBefore(button, anchor ? anchor.nextSibling : null);
  }

  const signature = JSON.stringify(view);
  if (button.getAttribute('data-sig') === signature) return;
  button.setAttribute('data-state', key);
  button.title = view.title;
  button.textContent = '';
  for (const [text, tone] of view.parts) {
    const span = doc.createElement('span');
    if (tone) span.className = `poe2zh-pob-${tone}`;
    span.textContent = text;
    button.appendChild(span);
  }
  button.setAttribute('data-sig', signature);
}

export function patchItemRow(doc, rowEl, normalizedItem, activeFilters, leagueRates, settings, dict, game = 'poe2') {
  if (!doc || !rowEl) return;

  const usedRealMods = patchRealPoe2Mods(doc, rowEl, normalizedItem, activeFilters, dict);
  if (!usedRealMods) {
    patchLegacyMods(doc, rowEl, normalizedItem, activeFilters, dict);
  }

  patchItemHeader(doc, rowEl, normalizedItem, dict, settings);
  patchItemAdditional(doc, rowEl, dict, settings);
  patchRequirementsPrefix(doc, rowEl, settings);

  // Currency equivalent badge (retain stale cached rates during 429 rate-limit backoff)
  const priceEl = rowEl.querySelector('.price');
  const effectivePrice = normalizedItem?.price || (priceEl ? extractDomPrice(priceEl, dict) : null);
  const eqText =
    priceEl &&
    formatEquivalentPrice(effectivePrice, leagueRates, settings?.currencyTarget || 'dual', game);
  if (eqText) {
    const badge = ensureChildSpan(doc, priceEl, 'poe2zh-price-eq');
    badge.textContent = eqText;
    badge.classList.toggle('poe2zh-price-stale', Boolean(leagueRates.stale));
    const updatedAt = leagueRates.fetchedAt
      ? new Date(leagueRates.fetchedAt).toLocaleTimeString('zh-TW', { hour12: false })
      : '';
    const staleReason =
      leagueRates.status === 'rate_limited'
        ? ' (限流中，顯示快取匯率)'
        : leagueRates.stale
          ? ' (已過期)'
          : '';
    badge.title = `${leagueRates.league} 匯率參考${staleReason} · 更新於 ${updatedAt}（點擊切換基準幣種）`;
  } else {
    priceEl?.querySelector('.poe2zh-price-eq')?.remove();
  }

  rowEl.setAttribute('data-poe2zh-patched', '1');
}

function ensureDirectSpan(doc, parent, className) {
  const existing = Array.from(parent.children || []).find((c) => c.classList?.contains(className));
  if (existing) return existing;
  const span = doc.createElement('span');
  span.className = className;
  parent.appendChild(span);
  return span;
}

function getSelectableDropdownOption(el) {
  if (!el || el.classList?.contains('mutate-type')) return null;
  const optEl = el.closest?.('.multiselect__option');
  if (!optEl) return null;
  if (
    optEl.classList?.contains('multiselect__option--group') ||
    optEl.classList?.contains('multiselect__option--disabled')
  ) {
    return null;
  }
  return optEl;
}

function isStatFilterDropdownOption(optEl) {
  return Boolean(optEl.closest?.('.filter-select-mutate') || optEl.querySelector?.('.mutate-type'));
}

function isBilingualFilterDropdownOption(optEl) {
  const filterEl = optEl.closest?.('.filter');
  if (!filterEl) return false;
  const title = readOriginalLabel(filterEl.querySelector?.('.filter-title'));
  return BILINGUAL_FILTER_TITLES.has(title);
}

function isItemSearchDropdownOption(optEl) {
  if (optEl.querySelector?.('.mutate-type')) return false;
  if (
    optEl.closest?.('.search-advanced-pane') ||
    optEl.closest?.('.filter-select-mutate') ||
    optEl.closest?.('.search-right')
  ) {
    return false;
  }
  return true;
}

function resolveDropdownOrUiLabel(el, rawText, dict) {
  const optEl = getSelectableDropdownOption(el);
  if (optEl) {
    if (isStatFilterDropdownOption(optEl)) {
      const statTw = translateStatSearchLabel(rawText, dict);
      if (statTw) return formatSearchOptionLabel(statTw, rawText);
    } else if (isBilingualFilterDropdownOption(optEl)) {
      const normRaw = rawText.replace(/\s+/g, ' ').trim().toLowerCase();
      if (!NON_OPTION_MESSAGES.has(normRaw)) {
        const uiTw = translateUiLabel(rawText, dict);
        if (uiTw) return formatSearchOptionLabel(uiTw, rawText);
      }
    } else if (isItemSearchDropdownOption(optEl)) {
      const itemTw = translateItemSearchLabel(rawText, dict);
      if (itemTw) return formatSearchOptionLabel(itemTw, rawText);
    }
  }
  return translateUiLabel(rawText, dict);
}

function patchMultiSpanContainer(doc, container, dict) {
  const spanChildren = Array.from(container.children || []).filter(isSourceSpan);
  if (spanChildren.length === 0) return;

  const joined = spanChildren
    .map((s) => extractOwnTextWithoutInjected(s).trim())
    .filter(Boolean)
    .join(' ');
  if (!joined) return;

  const hasDirectZh = Array.from(container.children || []).some((c) =>
    c.classList?.contains('poe2zh-ui-zh')
  );
  const needsPatch =
    container.getAttribute('data-poe2zh-optdiv-src') !== joined ||
    (container.getAttribute('data-poe2zh-optdiv-matched') === '1' && !hasDirectZh);
  if (!needsPatch) return;

  container.setAttribute('data-poe2zh-optdiv-src', joined);
  const tw = resolveDropdownOrUiLabel(container, joined, dict);
  if (tw) {
    container.setAttribute('data-poe2zh-optdiv-matched', '1');
    const span = ensureDirectSpan(doc, container, 'poe2zh-ui-zh');
    span.textContent = tw;
  } else {
    container.removeAttribute('data-poe2zh-optdiv-matched');
    const existing = Array.from(container.children || []).find((c) =>
      c.classList?.contains('poe2zh-ui-zh')
    );
    existing?.remove();
  }
}

function patchOptionDivs(doc, rootEl, dict) {
  if (!doc || !rootEl || !dict?.ui) return;
  for (const opt of rootEl.querySelectorAll('.multiselect__option')) {
    for (const child of Array.from(opt.children || [])) {
      if (child.tagName === 'DIV') {
        patchMultiSpanContainer(doc, child, dict);
      }
    }
  }
  for (const title of rootEl.querySelectorAll('.filter-title-clickable')) {
    if (Array.from(title.children || []).filter(isSourceSpan).length >= 2) {
      patchMultiSpanContainer(doc, title, dict);
    }
  }
}

export function patchUiLabels(doc, rootEl, dict, settings = null) {
  if (!doc || !rootEl || !dict?.ui) return;
  const hideUiEn = (settings?.displayMode || 'zh') !== 'en';
  const candidates = rootEl.querySelectorAll(UI_LABEL_SELECTORS.join(','));
  for (const el of candidates) {
    // Skip single-line span child when a multi-span .filter-title-clickable handles the combined stat
    if (
      el.tagName === 'SPAN' &&
      el.parentNode?.classList?.contains('filter-title-clickable') &&
      Array.from(el.parentNode.children || []).filter(isSourceSpan).length >= 2
    ) {
      continue;
    }

    // Skip outer container when an inner span (direct or inside <div>) handles the label
    if (
      (el.classList?.contains('multiselect__option') ||
        el.tagName === 'BUTTON' ||
        el.tagName === 'A' ||
        el.classList?.contains('filter-title-clickable')) &&
      Array.from(el.children || []).some(
        (c) =>
          isSourceSpan(c) ||
          (c.tagName === 'DIV' && Array.from(c.children || []).some(isSourceSpan))
      )
    ) {
      continue;
    }

    const cleanRaw = extractOwnTextWithoutInjected(el).trim();
    if (!cleanRaw) continue;
    const hasInjectedZh = Array.from(el.children || []).some((c) =>
      c.classList?.contains('poe2zh-ui-zh')
    );
    const needsPatch =
      el.getAttribute('data-poe2zh-ui-src') !== cleanRaw ||
      (el.getAttribute('data-poe2zh-ui-matched') === '1' && !hasInjectedZh);

    if (needsPatch) {
      el.setAttribute('data-poe2zh-ui-src', cleanRaw);

      let tw = resolveDropdownOrUiLabel(el, cleanRaw, dict);
      if (!tw && el.tagName === 'SMALL') {
        tw = translateListedTime(cleanRaw);
      }
      if (!tw && el.tagName === 'H3') {
        const m = RESULT_COUNT_RE.exec(cleanRaw);
        if (m) tw = `顯示 ${m[1]} 筆結果（共符合 ${m[2]} 筆）`;
      }

      if (tw) {
        const hasOtherElementChildren = Array.from(el.children || []).some(
          (c) =>
            !c.classList?.contains('poe2zh-ui-zh') &&
            !c.classList?.contains('filter-tip') &&
            !IGNORED_PURE_TAGS.has(c.tagName)
        );
        if (!hasOtherElementChildren) {
          el.setAttribute('data-poe2zh-ui-pure', '1');
        } else {
          el.removeAttribute('data-poe2zh-ui-pure');
        }
        el.setAttribute('data-poe2zh-ui-matched', '1');
        const span = ensureChildSpan(doc, el, 'poe2zh-ui-zh');
        span.textContent = tw;
      } else {
        el.removeAttribute('data-poe2zh-ui-matched');
        el.removeAttribute('data-poe2zh-ui-pure');
        el.querySelector('.poe2zh-ui-zh')?.remove();
      }
    }

    const shouldHide =
      hideUiEn &&
      el.getAttribute('data-poe2zh-ui-pure') === '1' &&
      el.getAttribute('data-poe2zh-ui-matched') === '1';
    setDirectTextHidden(el, shouldHide);
  }
  patchOptionDivs(doc, rootEl, dict);
  patchItemAdditional(doc, rootEl, dict, settings);
  patchRequirementsPrefix(doc, rootEl, settings);
}

export function patchInputPlaceholders(rootEl, dict, settings) {
  if (!rootEl || !dict) return;
  const inputs = rootEl.querySelectorAll('input[placeholder]');
  const displayMode = settings?.displayMode || 'zh';

  for (const input of inputs) {
    let orig = input.getAttribute('data-poe2zh-orig-ph');
    if (orig === null) {
      orig = input.getAttribute('placeholder') || '';
      if (!orig) continue;
      input.setAttribute('data-poe2zh-orig-ph', orig);
    }
    const tw = translateUiLabel(orig, dict);
    const nextPh = formatPlaceholder(orig, tw, displayMode);
    if (input.getAttribute('placeholder') !== nextPh) {
      input.setAttribute('placeholder', nextPh);
      input.placeholder = nextPh;
    }
  }
}

function readOriginalLabel(el) {
  if (!el) return '';
  return (el.getAttribute?.('data-poe2zh-ui-src') || extractOwnTextWithoutInjected(el)).trim();
}

function findRangeInputs(filterEl) {
  let minInput = null;
  let maxInput = null;
  for (const input of filterEl.querySelectorAll('input')) {
    const ph = (input.getAttribute?.('data-poe2zh-orig-ph') || input.getAttribute?.('placeholder') || input.placeholder || '')
      .trim()
      .toLowerCase();
    if (ph === 'min' && !minInput) minInput = input;
    else if (ph === 'max' && !maxInput) maxInput = input;
  }
  return { minInput, maxInput };
}

function extractStatFilterText(filterEl) {
  const titleEl = filterEl.querySelector('.filter-title');
  if (!titleEl) return null;

  const mutateEl = titleEl.querySelector('.mutate-type');
  if (mutateEl) {
    const mutateType = readOriginalLabel(mutateEl).toLowerCase();
    if (mutateType && mutateType !== 'explicit') return null;
  }

  const optDivSrc = titleEl.getAttribute?.('data-poe2zh-optdiv-src');
  if (optDivSrc) return optDivSrc.trim();

  const spanChildren = Array.from(titleEl.children || []).filter(isSourceSpan);
  if (spanChildren.length > 0) {
    return spanChildren.map(readOriginalLabel).filter(Boolean).join(' ');
  }

  if (!mutateEl) return readOriginalLabel(titleEl);
  // Title without <span> wrapper but containing <i class="mutate-type">: read non-mutate children/text.
  const direct = titleEl.getAttribute?.('data-poe2zh-ui-src');
  if (direct) return direct.trim();
  if (titleEl.childNodes?.length > 0) {
    let out = '';
    for (const node of titleEl.childNodes) {
      if (node.nodeType === 3) out += readTextNode(node);
      else if (node.nodeType === 1 && !node.classList?.contains('mutate-type') && !hasAnyClass(node, NON_SOURCE_CLASSES)) {
        out += extractOwnTextWithoutInjected(node);
      }
    }
    return out.trim();
  }
  return getLogicalDirectText(titleEl).trim();
}

export function detectSelectedCategory(rootEl, dict) {
  if (!rootEl || !dict?.tiers) return null;
  for (const filterEl of rootEl.querySelectorAll('.filter')) {
    const titleEl = filterEl.querySelector('.filter-title');
    if (readOriginalLabel(titleEl) !== 'Item Category') continue;
    const singleEl = filterEl.querySelector('.multiselect__single');
    if (!singleEl) return null;
    return resolveCategoryId(readOriginalLabel(singleEl), dict);
  }
  return null;
}

export function detectSelectedCategoryFilter(rootEl, dict) {
  if (!rootEl || !dict?.tiers) return null;
  for (const filterEl of rootEl.querySelectorAll('.filter')) {
    const titleEl = filterEl.querySelector('.filter-title');
    if (readOriginalLabel(titleEl) !== 'Item Category') continue;
    const singleEl = filterEl.querySelector('.multiselect__single');
    if (!singleEl) return null;
    return resolveCategoryFilter(readOriginalLabel(singleEl), dict);
  }
  return null;
}

function nodeContains(container, target) {
  if (!container || !target) return false;
  if (typeof container.contains === 'function') return container.contains(target);
  let cur = target;
  while (cur) {
    if (cur === container) return true;
    cur = cur.parentNode || null;
  }
  return false;
}

function findMinSlot(filterEl, minInput, maxInput) {
  let slot = minInput;
  while (
    slot?.parentNode &&
    slot.parentNode !== filterEl &&
    !(maxInput && nodeContains(slot.parentNode, maxInput)) &&
    !slot.parentNode.querySelector?.('.filter-title')
  ) {
    slot = slot.parentNode;
  }
  return slot;
}

function removeTierControl(filterEl) {
  for (const el of filterEl.querySelectorAll('.poe2zh-tier-wrap, .poe2zh-tier-select')) {
    el.remove();
  }
  for (const slot of filterEl.querySelectorAll('.poe2zh-tier-inline-slot')) {
    slot.classList?.remove('poe2zh-tier-inline-slot');
  }
}

function clearTierSelects(rootEl) {
  for (const el of rootEl.querySelectorAll('.poe2zh-tier-wrap, .poe2zh-tier-select')) {
    el.remove();
  }
  for (const slot of rootEl.querySelectorAll('.poe2zh-tier-inline-slot')) {
    slot.classList?.remove('poe2zh-tier-inline-slot');
  }
}

function appendTierOptions(doc, parent, tiers, valuePrefix = '') {
  const gens = new Set(tiers.map((t) => t.gen));
  const hasBothGen = gens.size > 1;
  for (let i = 0; i < tiers.length; i++) {
    const opt = doc.createElement('option');
    opt.value = valuePrefix ? `${valuePrefix}|${i}` : String(i);
    opt.textContent = formatTierOptionLabel(tiers[i], hasBothGen);
    parent.appendChild(opt);
  }
}

export function patchStatFilterTiers(doc, rootEl, dict, settings = null) {
  if (!doc || !rootEl) return;
  const categoryFilter = detectSelectedCategoryFilter(rootEl, dict);
  if (Array.isArray(categoryFilter) && categoryFilter.length === 0) {
    clearTierSelects(rootEl);
    return;
  }

  const displayMode = settings?.displayMode || 'zh';
  const langKey = displayMode === 'en' ? 'en' : 'zh';

  const getComputedDisplay = (el) => {
    try {
      return el ? doc.defaultView?.getComputedStyle?.(el)?.display || '' : '';
    } catch {
      return '';
    }
  };

  for (const filterEl of rootEl.querySelectorAll('.filter')) {
    const existingWrap = filterEl.querySelector('.poe2zh-tier-wrap');
    const existingSelect =
      existingWrap?.querySelector('.poe2zh-tier-select') ||
      filterEl.querySelector('.poe2zh-tier-select');
    const { minInput, maxInput } = findRangeInputs(filterEl);
    if (!minInput) {
      removeTierControl(filterEl);
      continue;
    }

    const statText = extractStatFilterText(filterEl);
    const match = statText ? lookupStatTierGroups(statText, categoryFilter, dict) : null;
    if (!match) {
      removeTierControl(filterEl);
      continue;
    }

    const primary = match.groups[0];
    const key =
      match.groups.map((g) => `${g.statId}@${g.categories.join(',')}`).join(';') + `|${langKey}`;
    const wrap = existingWrap || doc.createElement('span');
    if (!existingWrap) {
      wrap.className = 'poe2zh-tier-wrap';
    }
    const select = existingSelect || doc.createElement('select');
    if (!existingSelect) {
      select.className = 'poe2zh-tier-select';
      select.setAttribute('aria-label', '詞綴階級');
      select.title = '快速選擇詞綴階級並帶入最低數值';
    }
    if (select.parentNode !== wrap) {
      wrap.appendChild(select);
    }

    if (select.getAttribute('data-poe2zh-tier-key') !== key) {
      select.setAttribute('data-poe2zh-tier-key', key);
      select.setAttribute('data-poe2zh-tier-stat', primary.statId);
      select.setAttribute('data-poe2zh-tier-cat', primary.catId);
      select.textContent = '';

      const placeholderOpt = doc.createElement('option');
      placeholderOpt.value = '';
      placeholderOpt.textContent = '階級';
      select.appendChild(placeholderOpt);

      if (match.groups.length === 1) {
        appendTierOptions(doc, select, primary.tiers);
      } else {
        for (const group of match.groups) {
          const optgroup = doc.createElement('optgroup');
          optgroup.setAttribute('label', formatCategoryGroupLabel(group.categories, dict, displayMode));
          appendTierOptions(doc, optgroup, group.tiers, `${group.statId}|${group.catId}`);
          select.appendChild(optgroup);
        }
      }
      select.value = '';
    }

    const minSlot = findMinSlot(filterEl, minInput, maxInput);
    const parentDisplay = getComputedDisplay(minSlot?.parentNode);
    if (parentDisplay.includes('grid')) {
      minSlot.classList?.add('poe2zh-tier-inline-slot');
      wrap.classList?.remove('poe2zh-tier-cell');
      if (
        minInput.parentNode &&
        (wrap.parentNode !== minInput.parentNode || wrap.nextSibling !== minInput)
      ) {
        minInput.parentNode.insertBefore(wrap, minInput);
      }
    } else {
      minSlot?.classList?.remove('poe2zh-tier-inline-slot');
      if (parentDisplay.includes('table')) wrap.classList?.add('poe2zh-tier-cell');
      else wrap.classList?.remove('poe2zh-tier-cell');
      if (
        minSlot?.parentNode &&
        (wrap.parentNode !== minSlot.parentNode || wrap.nextSibling !== minSlot)
      ) {
        minSlot.parentNode.insertBefore(wrap, minSlot);
      }
    }
  }
}

export function applyTierSelectChange(selectEl, dict) {
  if (!selectEl || !dict?.tiers) return false;
  const filterEl = selectEl.closest?.('.filter');
  if (!filterEl) return false;

  const rawVal = selectEl.value;
  let statId;
  let catId;
  let rawIdx = rawVal;
  if (rawVal.includes('|')) {
    [statId, catId, rawIdx] = rawVal.split('|');
  } else {
    statId = selectEl.getAttribute('data-poe2zh-tier-stat');
    catId = selectEl.getAttribute('data-poe2zh-tier-cat');
  }

  const tiers = getTiersByStatId(statId, catId, dict);
  if (!tiers || tiers.length === 0) return false;

  const idx = rawIdx === '' ? -1 : Number(rawIdx);
  const chosenTier = idx >= 0 && idx < tiers.length ? tiers[idx] : null;
  const update = getTierFilterUpdate(chosenTier, tiers[0]);

  const { minInput, maxInput } = findRangeInputs(filterEl);
  const targetInput = update.field === 'max' ? maxInput : minInput;
  if (!targetInput) return false;

  const setter =
    typeof HTMLInputElement !== 'undefined'
      ? Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      : null;
  if (setter && typeof HTMLInputElement !== 'undefined' && targetInput instanceof HTMLInputElement) {
    setter.call(targetInput, update.value);
    targetInput.dispatchEvent(new InputEvent('input', { bubbles: true, data: update.value }));
    targetInput.dispatchEvent(new Event('change', { bubbles: true }));
  } else {
    targetInput.value = update.value;
    targetInput.dispatchEvent?.({ type: 'input', bubbles: true });
    targetInput.dispatchEvent?.({ type: 'change', bubbles: true });
  }
  return true;
}

export async function patchAllRows({
  doc,
  itemsById,
  activeFilters,
  leagueRates,
  settings,
  dict,
  win,
  game = 'poe2'
}) {
  const rows = Array.from(doc.querySelectorAll('.resultset > div.row[data-id]'));
  const targets = rows.map((row) => {
    const id = row.getAttribute('data-id');
    return {
      row,
      item: id && itemsById.has(id) ? itemsById.get(id) : null
    };
  });
  await runBatched(
    targets,
    ({ row, item }) => patchItemRow(doc, row, item, activeFilters, leagueRates, settings, dict, game),
    win
  );
}
