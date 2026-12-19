// PoB export code: zlib-deflated build XML, base64 with the URL-safe alphabet (- and _).
export class PobCodeError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

const MAX_XML_BYTES = 8 * 1024 * 1024;

function base64ToBytes(text) {
  const b64 = text.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  if (!b64 || !/^[A-Za-z0-9+/]+=*$/.test(b64)) {
    throw new PobCodeError('NOT_BASE64', '這不是 PoB 匯出碼');
  }
  const bin = atob(b64.padEnd(Math.ceil(b64.length / 4) * 4, '='));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function inflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
  const reader = stream.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > MAX_XML_BYTES) {
      await reader.cancel();
      throw new PobCodeError('TOO_LARGE', '匯出碼解開後過大');
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(await new Blob(chunks).arrayBuffer());
}

export async function decodePobCode(code, game = 'poe2') {
  if (typeof code !== 'string' || !code.trim()) {
    throw new PobCodeError('EMPTY', '請貼上 PoB 匯出碼');
  }
  if (/^https?:\/\//i.test(code.trim())) {
    throw new PobCodeError('IS_LINK', '請貼上匯出碼本身，不是連結（在 PoB 按「Export」→「Generate」）');
  }
  const bytes = base64ToBytes(code);
  let xml;
  try {
    xml = await inflate(bytes);
  } catch (err) {
    if (err instanceof PobCodeError) throw err;
    throw new PobCodeError('NOT_DEFLATE', '匯出碼損毀或不完整');
  }
  const root = xml.match(/<(PathOfBuilding2?)[\s>]/)?.[1];
  if (game === 'poe1') {
    if (root === 'PathOfBuilding2') {
      throw new PobCodeError('POE2_BUILD', '這是流亡黯道 2 的構築，請使用 PoB1 的匯出碼');
    }
    if (root !== 'PathOfBuilding') {
      throw new PobCodeError('NOT_POB_XML', '匯出碼內容不是 PoB1 構築');
    }
    return xml;
  }
  if (root === 'PathOfBuilding') {
    throw new PobCodeError('POE1_BUILD', '這是流亡黯道 1 的構築，請使用 PoB2 的匯出碼');
  }
  if (root !== 'PathOfBuilding2') {
    throw new PobCodeError('NOT_POB_XML', '匯出碼內容不是 PoB2 構築');
  }
  return xml;
}

// Stable short id for a build, so the engine can skip reloading an unchanged build.
export async function pobBuildId(xml) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(xml));
  return Array.from(new Uint8Array(digest).slice(0, 8), (b) => b.toString(16).padStart(2, '0')).join('');
}
