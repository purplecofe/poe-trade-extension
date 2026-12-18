import { POB_ENGINE_TARGET } from '../core/protocol.js';

// The offscreen document only hosts the worker that runs PoB, and relays messages to it.
const worker = new Worker(chrome.runtime.getURL('offscreen/pob-worker.js'));
const pending = new Map();
let nextId = 1;

worker.addEventListener('message', (event) => {
  const { reqId, result } = event.data;
  pending.get(reqId)?.(result);
  pending.delete(reqId);
});
worker.addEventListener('error', (event) => {
  for (const resolve of pending.values()) resolve({ ok: false, error: `PoB worker error: ${event.message}` });
  pending.clear();
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.target !== POB_ENGINE_TARGET) return false;
  const reqId = nextId++;
  pending.set(reqId, sendResponse);
  worker.postMessage({ reqId, op: message.op, args: message.args });
  return true;
});

worker.postMessage({ reqId: 0, op: 'warm' });
