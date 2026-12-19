// Shared by build-dict.mjs (PoE2) and build-dict-poe1.mjs (PoE1).
const USER_AGENT = 'poe-trade-zh-builder/0.2';

// Trade-site labels that read the same in both games; each script adds its own on top.
export const COMMON_UI_DICTIONARY = {
  // Navigation & Top Tabs
  'Search Listed Items': '搜尋市集物品',
  'Bulk Item Exchange': '以物易物市集',
  'About': '關於',
  'Settings': '設定',
  'Clear': '清除',
  'Search': '搜尋',
  'Show Filters': '顯示篩選',
  'Hide Filters': '隱藏篩選',
  'Stat Filters': '詞綴篩選',
  'Type Filters': '物品類型篩選',
  'Weapon Filters': '武器篩選',
  'Armour Filters': '防具篩選',
  'Socket Filters': '插槽篩選',
  'Requirements': '裝備需求',
  'Miscellaneous': '其他篩選',
  'Trade Filters': '交易篩選',
  // Group Combinators
  'And': '全部符合 (And)',
  'Count': '計數 (Count)',
  'Weighted Sum': '加權總和 (Weight)',
  'If': '條件 (If)',
  'Not': '排除 (Not)',
  // Status / Sale Types
  'Online Only': '僅顯示在線',
  'Online in League': '賽季內在線',
  'Instant Buyout Only': '僅限直購',
  'Instant Buyout and In Person': '直購與當面交易',
  'In Person Only': '僅限當面交易',
  'Any': '不限',
  'Buyout or Fixed Price': '直購或固定價格',
  'Exact Price': '固定價格',
  'Negotiable Price': '可議價',
  'No Price Listed': '未標價',
  // Common Item Attributes & Card Labels
  'Item Level': '物品等級',
  'Quality': '品質',
  'Armour': '護甲',
  'Evasion Rating': '閃避值',
  'Evasion': '閃避值',
  'Energy Shield': '能量護盾',
  'Ward': '結界',
  'Physical Damage': '物理傷害',
  'Elemental Damage': '元素傷害',
  'Critical Hit Chance': '暴擊率',
  'Attacks per Second': '每秒攻擊次數',
  'Requires': '需求',
  'Requires:': '需求：',
  'Level': '等級',
  'Str': '力量',
  'Dex': '敏捷',
  'Int': '智慧',
  'Corrupted': '已汙染',
  'Mirrored': '已複製',
  'Unidentified': '未鑑定',
  // Listing Actions & Sorts
  'Direct Whisper': '直接密語',
  'Whisper': '密語',
  'Copied!': '已複製!',
  'Price': '價格',
  'Listed': '上架時間',
  'Online': '在線',
  'Offline': '離線',
  'AFK': '暫離',
  'Search Controls': '搜尋控制',
  'Add Stat Filter': '新增詞綴條件',
  '+ Add Stat Filter': '+ 新增詞綴條件',
  'Add Stat Group': '新增篩選群組',
  '+ Add Stat Group': '+ 新增篩選群組',
  'Add Filter Group': '新增條件群組',
  '+ Add Filter Group': '+ 新增條件群組',
  'Rarity': '稀有度',
  'Item Category': '物品分類',
  'Minimum': '最小值',
  'Maximum': '最大值',
  'min': '最小',
  'max': '最大',
  'weight': '權重',
  'Weight': '權重',
  'Search Items...': '搜尋物品名稱或關鍵字...',
  'Filter by Item Stats': '依物品詞綴篩選',
  'Yes': '是',
  'No': '否',
  'History': '歷史紀錄',
  'Activate Live Search': '開啟即時監控',
  'Deactivate Live Search': '停止即時監控',
  'Travel to Hideout': '前往藏身處',
  'Ignore Player': '封鎖玩家',
  'Copy Item': '複製物品',
  'Refresh': '重新整理',
  'Asking Price:': '直購價：',
  'Exact Price:': '定價：',
  'Price with Note:': '標價：',
  'No Price Set': '無定價',
  'Negotiable Price:': '可議價：',
  'Fee:': '手續費：',
  'Verified': '已驗證',
  'Load More': '載入更多',
  'Live Search': '即時監控搜尋',
  'Seller Account': '賣家帳號',
  'Sale Type': '販售型式',
  'Buyout Price': '直購價格',
  'Exact Currency': '指定通貨',
  'Collapse Listings by Account': '依帳號折疊商品',
  'Base Percentile': '基礎百分位',
  'DPS': '每秒傷害',
  'Physical DPS': '物理秒傷',
  'Elemental DPS': '元素秒傷',
  'Chaos DPS': '混沌秒傷',
  'pDPS': '物理秒傷',
  'eDPS': '元素秒傷',
  'APS': '攻速',
  'Crit': '暴擊',
  'Block': '格擋',
  // Mod domains
  'pseudo': '偽屬性',
  'explicit': '外顯',
  'implicit': '固定',
  'fractured': '破裂',
  'enchant': '附魔',
  'crafted': '工藝',
  // Categories
  'Gloves': '手套',
  'Boots': '鞋子',
  'Helmet': '頭部',
  'Body Armour': '胸甲',
  'Ring': '戒指',
  'Amulet': '項鍊',
  'Belt': '腰帶',
  'Shield': '盾牌',
  'Quiver': '箭袋',
  'Bow': '弓',
  'Staff': '長杖',
  'Wand': '法杖',
  'Sceptre': '權杖',
  'Jewel': '珠寶',
  'Flask': '藥劑',
  'Maps': '地圖',
  'Accessories': '飾品',
  'Weapons': '武器',
  'Gems': '技能寶石',
  'Jewels': '珠寶',
  'Flasks': '藥劑',
  // Rarities
  'Normal': '普通',
  'Magic': '魔法',
  'Rare': '稀有',
  'Unique': '傳奇',
  'Unique (Foil)': '傳奇 (閃耀)',
  'Currency': '通貨',
  'Gem': '技能寶石',
  // Misc
  'No elements found. Consider changing the search query.': '找不到符合項目，請嘗試其他關鍵字。',
  'List is empty.': '清單為空。'
};

export async function fetchJson(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      'User-Agent': USER_AGENT,
      ...(options.headers || {})
    }
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  return res.json();
}

export async function fetchText(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT }
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  return res.text();
}

export async function tryFetchJson(url) {
  try {
    return await fetchJson(url);
  } catch {
    return null;
  }
}

export async function tryFetchText(url) {
  try {
    return await fetchText(url);
  } catch {
    return null;
  }
}

// statsText: Exiled Exchange 2 / Awakened PoE Trade stats.ndjson; ggpk: poe-market-zh's extracted stat maps.
export function buildCommunityFallbackMap(statsText, ggpk) {
  const byId = new Map();
  const bySuffix = new Map();
  const byEn = new Map();

  if (typeof statsText === 'string' && statsText) {
    for (const line of statsText.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const obj = JSON.parse(trimmed);
        const twStr = obj.matchers?.[0]?.string;
        if (!twStr) continue;
        if (obj.ref && !byEn.has(obj.ref.toLowerCase())) {
          byEn.set(obj.ref.toLowerCase(), twStr);
        }
        for (const ids of Object.values(obj.trade?.ids || {})) {
          for (const id of ids || []) {
            if (!byId.has(id)) byId.set(id, twStr);
            const dot = id.indexOf('.');
            if (dot > 0 && !bySuffix.has(id.slice(dot + 1))) {
              bySuffix.set(id.slice(dot + 1), twStr);
            }
          }
        }
      } catch {
        // Ignore malformed ndjson line
      }
    }
  }

  if (ggpk && typeof ggpk === 'object') {
    for (const [id, entry] of Object.entries(ggpk.statById || {})) {
      const twStr = typeof entry === 'string' ? entry : entry?.zh;
      if (!twStr) continue;
      if (!byId.has(id)) byId.set(id, twStr);
      const dot = id.indexOf('.');
      const suf = dot > 0 ? id.slice(dot + 1) : id;
      if (suf && !bySuffix.has(suf)) bySuffix.set(suf, twStr);
    }
    for (const [en, entry] of Object.entries(ggpk.statMap || {})) {
      const twStr = typeof entry === 'string' ? entry : entry?.zh;
      if (twStr && !byEn.has(en.toLowerCase())) {
        byEn.set(en.toLowerCase(), twStr);
      }
    }
  }

  return { byId, bySuffix, byEn };
}
