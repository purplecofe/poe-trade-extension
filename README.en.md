<img src="src/icons/icon-128.png" alt="" width="96">

# PoE Trade Traditional Chinese Localization & Trading Assistant

[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/cnaocfiohakacfpkfijffbfeolegdgej?logo=googlechrome&logoColor=white&label=Chrome%20Web%20Store)](https://chromewebstore.google.com/detail/cnaocfiohakacfpkfijffbfeolegdgej)
![Chrome 116+](https://img.shields.io/badge/Chrome-116%2B-4285F4?logo=googlechrome&logoColor=white)
![Manifest V3](https://img.shields.io/badge/Manifest-V3-34A853)
![Path of Exile 1 | 2](https://img.shields.io/badge/Path%20of%20Exile-1%20%7C%202-AF6025)

[繁體中文](README.md) | English

A Chrome extension (Manifest V3, Chrome 116+) that adds Traditional Chinese and trading tools to the official Path of Exile 1 and 2 trade sites. The extension's own interface is in Traditional Chinese.

![Bilingual mods on the trade site](store-assets/real-ui/screenshot-1-localization.png)

## Features

- **Localization**: Shows item names and the site interface in Traditional Chinese, with mods and search dropdowns in both languages. Switch back to English in one click.
- **Mod highlighting**: Marks the mods that match your current search.
- **Quick filters**: Click `+` next to a mod to add it to the search, or `−` to exclude it.
- **Tier selector**: Lists mod tiers for the item slot and fills in the values you pick.
- **Currency conversion**: Shows Exalted, Divine or Chaos Orb equivalents next to prices, using `poe.ninja` league rates.
- **PoB item comparison**: Import a Path of Building build and compare its stats before and after an item swap. All calculations run locally.
- **Copy item**: Copies an item in the in-game Ctrl+C format, ready to paste into PoB.
- **Bookmarks and history**: Save searches in folders and replay them. Bookmarks can be exported and imported as JSON.

PoE1 and PoE2 keep separate dictionaries, exchange rates, bookmarks and history.

| Quick filters and tier selector | PoB item comparison |
| --- | --- |
| ![Quick filters](store-assets/real-ui/screenshot-2-quick-filter.png) | ![PoB item comparison](store-assets/real-ui/screenshot-3-pob.png) |

## Supported sites

| Game | URL |
| --- | --- |
| PoE1 | `https://www.pathofexile.com/trade` |
| PoE2 | `https://www.pathofexile.com/trade2`, `https://pathofexile2.com/trade` |

## Install

Install it from the [Chrome Web Store](https://chromewebstore.google.com/detail/cnaocfiohakacfpkfijffbfeolegdgej), then open or refresh a trade site page.

## Install from source

Requires Node.js 22 or later.

```bash
npm ci
npm run build
```

The first build downloads the PoB1 and PoB2 sources from GitHub (about 1 GB in total) into `.cache/pob/`. Later builds reuse them.

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select the `dist/` folder.
3. Open or refresh a trade site page.

## Usage

- **Toolbar icon**: Switch languages, toggle highlighting and currency conversion, and update the dictionary.
- **Icon on the right edge of the page**: Open the sidebar, which has tabs for bookmarks (書籤), history (歷史), settings (設定) and PoB.
- **PoB comparison**:
  1. In Path of Building, click **Import/Export Build** → **Generate** and copy the code.
  2. Paste it into the sidebar's **PoB** tab and click **匯入** (Import).
  3. Click **比較** (Compare) on a search result.

The bundled engines are PoB1 2.69.1 and PoB2 0.28.0. The PoB1 engine leaves out the Timeless Jewel lookup tables, so passives changed by those jewels are not calculated. PoB1 builds must use the 3.30 passive tree; convert other versions in PoB before exporting.

## Development

| Command | Purpose |
| --- | --- |
| `npm run build` | Build into `dist/`, rebuilding the engines if they are out of date |
| `npm test` | Run unit tests; engine tests are skipped until the engines are built |
| `npm run e2e:pob` | Test PoB comparison in Chromium; build first |
| `npm run build:dict` | Regenerate the PoE2 dictionary |
| `npm run build:dict:poe1` | Regenerate the PoE1 dictionary |
| `npm run build:pob:all` | Regenerate both PoB engines |

Install the browser before running E2E tests:

```bash
npx playwright install chromium
```

```text
src/background/  Service worker: dictionary, exchange rates and PoB requests
src/content/     Trade page localization, sidebar and comparison window
src/core/        Shared logic: translation, filters, tiers, currency
src/data/        Bundled dictionaries
src/offscreen/   Offscreen document and worker that run the PoB engines
src/pob/         Lua driver and runtime for PoB
src/popup/       Toolbar popup
scripts/         Build, dictionary, E2E and store asset scripts
tests/           Unit tests and fixtures
```

## Privacy

Bookmarks, history, settings and build data stay in your browser. There is no analytics or tracking code. The extension only fetches dictionaries from the official trade APIs and exchange rates from `poe.ninja`. See the [privacy policy](PRIVACY.md).

## Disclaimer

This is a community-made third-party tool. It is not affiliated with or endorsed by Grinding Gear Games.

Item comparison uses [Path of Building](https://github.com/PathOfBuildingCommunity/PathOfBuilding) and [Path of Building 2](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2). Currency rates come from [poe.ninja](https://poe.ninja).

## License

The code in this project is released under the [MIT License](LICENSE).
