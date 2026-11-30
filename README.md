🌐 **English** · [Français](README.fr.md) · [Español](README.es.md)

# Kyara Manager

**The open-source companion for [kyara.games](https://kyara.games)**: smart duplicate management, automated selling & recycling, realistic Flip & Renaissance market radar, live booster opening with a strict **0 ◆ spend guardrail**, automatic game room farming, multi-account silent control, and Discord drop sharing.

[![Chrome Web Store](https://img.shields.io/badge/Chrome_Extension-Chrome_Web_Store-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/search/Kyara%20Manager)
[![Extension ZIP Release](https://img.shields.io/badge/Extension_ZIP-Download_v2.8%2B-FF4D2E?style=for-the-badge&logo=github&logoColor=white)](https://github.com/H1B0B0/kyara-manager/releases/latest)
[![Desktop App macOS & Windows](https://img.shields.io/badge/Desktop_App-macOS_%26_Windows-7C3AED?style=for-the-badge&logo=electron&logoColor=white)](https://github.com/H1B0B0/kyara-manager/releases/tag/desktop-latest)

[![MIT License](https://img.shields.io/badge/License-MIT-22C55E?style=flat-square)](LICENSE)
[![Extension Release](https://img.shields.io/github/v/release/H1B0B0/kyara-manager?label=Extension&style=flat-square)](https://github.com/H1B0B0/kyara-manager/releases/latest)
[![Desktop Release](https://img.shields.io/github/v/release/H1B0B0/kyara-manager?filter=desktop-v*&label=Desktop%20App&style=flat-square)](https://github.com/H1B0B0/kyara-manager/releases/tag/desktop-latest)

---

## Two Editions, One Engine

**Kyara Manager started as a Chrome Extension (Manifest V3)** designed to sit right inside your browser with a native side panel, a full-screen cockpit, and an in-page HUD on `kyara.games`.

For players managing **multiple accounts**, running **overnight farming without Chrome tab throttling**, or wanting **cross-account synergy & Discord drop alerts**, the repository also includes **Kyara Manager Desktop** (a standalone macOS Apple Silicon / Intel & Windows app) powered by the exact same automation engine.

> **Which one should you pick?**
> - **1 account, instant 1-click setup inside your usual browser** → **Chrome Extension**
> - **2+ accounts, overnight anti-sleep farming, cross-account trade matching & Discord `#drop` webhooks** → **Desktop App**

---

## Comparison: Chrome Extension vs Desktop App

| Feature | Chrome Extension (MV3) | Desktop App (macOS & Windows) |
| :--- | :--- | :--- |
| **Install** | 1-click from the Chrome Web Store | `.dmg` (Mac) or `.exe` (Windows) installer |
| **Footprint** | Ultra-lightweight (~500 KB) | Standalone Electron app (~100 MB) |
| **Simultaneous accounts** | 1 account per Chrome profile | **Unlimited isolated accounts** in one window |
| **Overnight farming** | Chrome may sleep/discard idle tabs | **Built-in Night Anti-Sleep** (`powerSaveBlocker`) + `backgroundThrottling: false` |
| **Control modes** | Side panel + full cockpit + in-page HUD | **Silent** (headless dashboard), **Hybrid** (site + copilot), or **Manual** per account |
| **Multi-account synergy** | No (isolated browser profiles) | **Shared Market Cache**, **Anti-Self-Undercutting**, and **1-for-1 Cross-Account Trade Matcher** |
| **Discord drops** | Coming / desktop focus | **Auto Webhook / `#drop` Community Relay** with customizable template & card embeds |
| **Updates** | Automatic via Chrome Web Store | **Built-in animated auto-updater** with SHA-512 verification |
| **Menu Bar / Tray** | No | Native menu bar / tray (*Resume All*, *Pause All*, minimize to tray) |

### Honest Pros & Cons

<details open>
<summary><b>Chrome Extension — Pros &amp; Cons</b></summary>

**Pros**
- **Ready in 5 seconds**: 1-click install from the Chrome Web Store with no external app needed.
- **Featherweight**: runs directly inside Chrome, Brave, Edge, or Arc.
- **Seamless browser integration**: native side panel, full-screen cockpit, and floating HUD right on `kyara.games`.
- **Best fit for 1 main account** while browsing actively.

**Cons**
- **1 account per Chrome profile**: running 3 accounts requires 3 separate browser windows/profiles.
- **Browser tab throttling**: on overnight runs, Chrome can suspend background tabs to reclaim RAM.
- **No cross-account intelligence**: each profile scans the market separately and cannot match duplicates across accounts.

</details>

<details open>
<summary><b>Kyara Manager Desktop — Pros &amp; Cons</b></summary>

**Pros**
- **Native multi-account management**: create as many accounts as needed, each with completely isolated cookies, storage, and settings (`persist:kyara-acc-*`).
- **Built for 24/7 & overnight farming**: OS sleep prevention, zero background throttling, minimize to menu bar / tray.
- **3 modes per account**:
  - **Silent**: farms headlessly in the background from one unified multi-account dashboard.
  - **Hybrid**: shows live `kyara.games` with autopilot active (open boosters manually while auto-sell, games, and snipes run).
  - **Manual**: pauses autopilot on that account so you can play freely.
- **Exclusive multi-account synergy**:
  - **Shared Market Cache**: one scan feeds all accounts (cuts redundant API calls and prevents `429` rate limits).
  - **Anti-Self-Undercutting**: sister accounts never undercut each other or buy each other's listings as flips.
  - **Cross-Account Trade Matcher**: detects mutual **1-for-1 same-rarity swaps** and one-way collection needs across your accounts, with 1-click links to `/echanges`.
- **Discord Drops Integration (`#drop`)**: rich customizable card embeds via direct Discord Webhook or the included free Cloudflare Worker community relay ([`discord-relay/`](discord-relay/README.md)) so all server members can share drops without admin rights.
- **Unified Dashboard**: live **Mythic Pity** bar (`X / 250`) per account, free/golden booster counters, best pulls, unified live journal, and animated auto-updates.

**Cons**
- **Larger download** (~95–115 MB, since Electron bundles its own isolated Chromium runtime).
- **macOS first-launch prompt (Gatekeeper)**: as an open-source app without a paid Apple Developer notarization certificate, macOS may ask you to allow launch once via *System Settings → Privacy & Security → "Open Anyway"*.
- **Initial sign-in**: you sign into Kyara once per added account inside the app.

</details>

---

## Core Features (Shared Engine)

- **Automated Duplicate Selling**:
  - Per-rarity selection (**`C · U · R · E · L · M`** — keep Epics for trading, while `L` and `M` remain opt-in off by default).
  - 4 selling rhythms (*Adaptive*, *Fast*, *Normal*, *Patient*) + anti-crash protection (20-listing live median) + automatic stale listing repricing.
- **Smart Recycling & Turbo Liquidity**:
  - Always preserves your configured minimum copies (`keepCopies`), protects pinned favorites, and immediately recycles zero-margin backlog duplicates.
- **Market Radar, Conservative Flips & Renaissance**:
  - Conservative Flip resale estimates (anchored on the lowest of 7d/24h median, last sale, and live competition, with up to -15% bearish 48h trend haircut).
  - Configurable auto-buy for **Flips**, **Missing Cards**, **Wishlist (max budget)**, and **Renaissance Focus**, always respecting your minimum Chakra reserve.
- **Boosters & Pity Sniper (0 ◆ Guardrail)**:
  - Never spends Chakra on paid packs: only opens free packs and the Daily Pack (bonus packs and Awakening tickets stay untouched unless explicitly enabled).
  - Detects golden packs and imminent **Mythic Pity (≥ 240/250)** to prioritize the highest-value pack.
- **Auto Game Room & Missions**:
  - Claims completed missions and automatically farms daily mini-games within daily/weekly caps.
- **Persistent Journal & CSV Export**:
  - Keeps **500 activity events** plus a dedicated **500-item persistent Auto-Buy History** (never overwritten by noisy sales/booster logs) with 1-click **CSV** export.
- **Safety & Rate-Limit Protection**:
  - **Dry-Run Simulation** blocks all API writes for safe testing.
  - **Multi-Account / Anti Rate-Limit Mode** caps scan concurrency and automatically backs off on `HTTP 429`.

> *Disclaimer: profit and price estimates rely on historical/live market data and do not guarantee future sales. Test new settings in Simulation mode first.*

---

## Quick Installation

### Option A — Chrome Extension
- **Recommended**: install from the [Chrome Web Store](https://chromewebstore.google.com/search/Kyara%20Manager).
- **Or from GitHub Releases**: download `kyara-manager-cws.zip` from [the latest Extension release](https://github.com/H1B0B0/kyara-manager/releases/latest), unzip it, and load via `chrome://extensions` (*Developer mode → Load unpacked*).

### Option B — Desktop App (macOS & Windows)
1. Download the installer for your OS from [**Kyara Manager Desktop (Latest)**](https://github.com/H1B0B0/kyara-manager/releases/tag/desktop-latest):
   - **Mac Apple Silicon (M1/M2/M3/M4)**: `Kyara-Manager-Desktop-*-mac-arm64.dmg`
   - **Mac Intel**: `Kyara-Manager-Desktop-*-mac-x64.dmg`
   - **Windows (64-bit)**: `Kyara-Manager-Desktop-*-win-x64.exe`
2. On **macOS**, drag **Kyara Manager Desktop.app** into `/Applications`. On first launch, if macOS blocks it, allow it once in **System Settings → Privacy & Security → "Open Anyway"**.
3. Create your accounts in the left sidebar, switch each to **Hybrid** once to log in to Kyara, then switch back to **Silent** whenever you want headless farming!

---

## Development

Node 24 recommended (see `engines.node` in `package.json`).

```bash
# Chrome Extension
npm ci
npm run check
npm test
npm run build

# Desktop App (from repo root)
cd desktop
npm ci
npm run check
npm test
npm run build
```

For local extension development in Chrome 116+:

1. Open `chrome://extensions` and enable **Developer mode**.
2. Click **Load unpacked** and select `dist/`.
3. Open `kyara.games` and the Kyara Manager side panel (start with **Simulation** mode enabled).

For standalone UI preview without a Kyara session: `node scripts/build-preview.mjs` after `npm run build` generates `dist/sidepanel/preview.html` and `preview-standalone.html`.

## Releases & Auto-Updates

- **Extension (`npm run release` / `npm run release:minor`)**: tags `v*`, runs CI checks/tests, builds `dist/kyara-manager-cws.zip`, creates the GitHub Release, and uploads to the Chrome Web Store when CWS secrets are configured.
- **Desktop App (tag `desktop-v*`)**: builds macOS (`arm64` + `x64` with verified ad-hoc `codesign`) and Windows (`x64`) installers, publishes the versioned release, and updates the rolling `desktop-latest` feed used by the built-in auto-updater.
- Reliability & update notes (FR): [docs/RELIABILITY.md](docs/RELIABILITY.md).

## Architecture

- `src/background/`: service worker, routing, alarms, and CWS update lifecycle.
- `src/content/`: Kyara API client (with Desktop Shared Hub bridge), session/cache, inventory, and automation loops.
- `src/lib/analytics/`: duplicate valuation, conservative flip math, booster EV ranking, and game solver.
- `src/sidepanel/`: React UI (side panel, full cockpit, journal, settings).
- `desktop/src/main/`: Electron main process (isolated sessions, `ChromeBridge`, `SharedMarketHub`, `DiscordDropNotifier`, `DesktopUpdater`, sleep/tray manager).
- `desktop/src/preload/`: isolated Chrome shim & Shared Hub bridge.
- `desktop/src/renderer/`: Desktop React shell (Silent Dashboard, `SynergyPanel` trade matcher, `DiscordModal`, Hybrid viewport, animated update overlay).
- `discord-relay/`: optional zero-cost Cloudflare Worker relay for community `#drop` channels.
- `tests/` & `desktop/tests/`: Vitest unit test suites.

## Project

[Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [Privacy](PRIVACY.md) · [MIT License](LICENSE)
