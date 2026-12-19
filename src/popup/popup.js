import { RUNTIME_TYPES, normalizeDisplayMode } from '../core/protocol.js';
import { getDualCurrencyLabel } from '../core/currency.js';
import { resolveTradeGame } from '../core/trade-site.js';

async function detectActiveGame() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return resolveTradeGame(tab?.url);
  } catch {
    return 'poe2';
  }
}

function updateDualLabel(game) {
  const dualOpt = document.querySelector('#currency-target option[value="dual"]');
  if (dualOpt) dualOpt.textContent = getDualCurrencyLabel(game);
}

function renderSettings(settings) {
  const activeMode = normalizeDisplayMode(settings?.displayMode);
  const modeButtons = document.querySelectorAll('#mode-group button');
  for (const btn of modeButtons) {
    const isActive = btn.dataset.mode === activeMode;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-pressed', String(isActive));
  }
  document.getElementById('toggle-hl').checked = settings.highlightEnabled !== false;
  document.getElementById('toggle-fx').checked = settings.currencyEnabled !== false;
  document.getElementById('currency-target').value = settings.currencyTarget || 'dual';
}

async function savePatch(patch) {
  const res = await chrome.runtime.sendMessage({
    type: RUNTIME_TYPES.SAVE_SETTINGS,
    settings: patch
  });
  if (res?.ok && res.settings) {
    renderSettings(res.settings);
  }
}

async function main() {
  const statusEl = document.getElementById('status');
  const versionEl = document.getElementById('dict-version');
  const activeGame = await detectActiveGame();
  const gameLabel = activeGame === 'poe1' ? 'PoE1' : 'PoE2';
  updateDualLabel(activeGame);

  const initRes = await chrome.runtime.sendMessage({
    type: RUNTIME_TYPES.GET_POPUP_STATE,
    game: activeGame
  });
  if (initRes?.ok) {
    renderSettings(initRes.settings);
    versionEl.textContent = `${gameLabel} 詞庫 ${initRes.dictVersion || '-'}`;
  } else {
    statusEl.textContent = '無法讀取擴充設定';
  }

  document.getElementById('mode-group').addEventListener('click', async (e) => {
    const mode = e.target?.dataset?.mode;
    if (!mode) return;
    await savePatch({ displayMode: mode });
  });

  document.getElementById('toggle-hl').addEventListener('change', async (e) => {
    await savePatch({ highlightEnabled: e.target.checked });
  });

  document.getElementById('toggle-fx').addEventListener('change', async (e) => {
    await savePatch({ currencyEnabled: e.target.checked });
  });

  document.getElementById('currency-target').addEventListener('change', async (e) => {
    await savePatch({ currencyTarget: e.target.value });
  });

  document.getElementById('btn-refresh-dict').addEventListener('click', async () => {
    statusEl.textContent = `正在更新 ${gameLabel} 官方詞庫...`;
    const res = await chrome.runtime.sendMessage({
      type: RUNTIME_TYPES.REFRESH_DICTIONARY,
      game: activeGame
    });
    if (res?.ok) {
      versionEl.textContent = `${gameLabel} 詞庫 ${res.info.version}`;
      statusEl.textContent = `詞庫已更新（${res.info.statsCount} 條詞綴）`;
    } else {
      statusEl.textContent = res?.error || '更新失敗';
    }
  });
}

main();
