chrome.runtime.onInstalled.addListener(async () => {
  await chrome.storage.local.set({ status: 'creating' });
  await chrome.offscreen.createDocument({ url: 'offscreen.html', reasons: ['WORKERS'], justification: 'Run PoB calc engine (WASM Lua)' });
});
chrome.runtime.onMessage.addListener((msg) => { if (msg && msg.type === 'pob-result') chrome.storage.local.set({ status: 'done', result: msg.result }); if (msg && msg.type === 'pob-error') chrome.storage.local.set({ status: 'error', error: msg.error }); });
