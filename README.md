<div align="center">

<a href="https://alexeygasenko.github.io/Chromora/">
  <img src="./docs/assets/chromora-header.png" alt="Chromora 1.6.0 — 2D Graphic Y2K Wplace workspace banner with Chromora's Y2K anime mascot, 50 px snap grid, and pixel Earth globe" width="1280">
</a>

<br>

[![Version 1.6.0](https://img.shields.io/badge/VERSION-1.6.0-c6ff1a?style=for-the-badge&labelColor=1a191f)](https://github.com/alexeygasenko/Chromora/releases/latest)
[![Interactive Website](https://img.shields.io/badge/LIVE_DEMO-CHROMORA_SITE-00b0c8?style=for-the-badge&labelColor=1a191f)](https://alexeygasenko.github.io/Chromora/)
[![50px Snap Grid](https://img.shields.io/badge/WORKSPACE-50PX_SNAP_GRID-f6f3ed?style=for-the-badge&labelColor=1a191f)](./docs/FEATURES.md#make-it-your-space)
[![License MPL-2.0](https://img.shields.io/badge/LICENSE-MPL--2.0-ff6b42?style=for-the-badge&labelColor=1a191f)](./LICENSE.txt)

<h3><code>YOUR PIXEL WORLD, ORGANIZED</code></h3>

**Multi-template overlays, sortable color analytics, 3×3 pixel highlights, drag-to-draft patches, and a 50 px window snap grid for [Wplace](https://wplace.live/) — 100% inside your browser.**

[**Get Chromora 1.6.0 →**](#install--01--02--03) · [**Try 5 Interactive Demos ↗**](https://alexeygasenko.github.io/Chromora/) · [**Illustrated Guide**](./docs/FEATURES.md) · [**Releases**](https://github.com/alexeygasenko/Chromora/releases)

</div>

---

## `INSTALL // 01 → 02 → 03`

| `01` Userscript Manager | `02` Install Chromora `1.6.0` | `03` Meet on Wplace |
| :--- | :--- | :--- |
| Install **[Tampermonkey](https://www.tampermonkey.net/)** for Chrome, Firefox, Edge, or Brave. | Open the **[latest release](https://github.com/alexeygasenko/Chromora/releases/latest)**, pick `Chromora.user.js`, and confirm install. | Refresh **[wplace.live](https://wplace.live/)**, click **Templates** in Chromora's title bar, and pin your first pixel artwork. |

> Working directly from this repository? Open [`dist/Chromora.user.js`](./dist/Chromora.user.js), copy or install its raw contents in Tampermonkey, and refresh Wplace.

---

## `SYSTEM MODULES // 01 → 05`

<div align="center">
  <a href="https://alexeygasenko.github.io/Chromora/#templates">
    <img src="./docs/assets/chromora-modules-strip.png" alt="Chromora's five interactive modules: MOD.01 Templates, MOD.02 Color Filter, MOD.03 Pixel Highlights, MOD.04 Area Drafting, MOD.05 50px Grid & Themes" width="1280">
  </a>
</div>

<br>

| Module | System | Highlights |
| :--- | :--- | :--- |
| **`MOD.01`** | **Multi-Template Library** | Pin multiple overlays simultaneously, jump with **Go to**, pause with **Show on map**, sample coordinates with **Use last map click**, or paste all 4 numbers at once. |
| **`MOD.02`** | **Color Filter & Analytics** | Hide/isolate exact Wplace colors across **Horizontal**, **Vertical**, and **Fullscreen** views with loaded tiles, remaining pixels, rough finish ETA, and persistent sorting. |
| **`MOD.03`** | **Pixel Highlight Scanner** | Cycle **Wrong pixels → Missing areas → Off** with animated multicolor target rings, cyan gap contours, and a live-customizable **3 × 3 marker pattern**. |
| **`MOD.04`** | **Playable Area Drafting** | Drag a patch for the selected color (`Left Alt`) or all template colors (`Left Ctrl`) inside your live charge pool — Chromora stages the draft and you press **Paint**. |
| **`MOD.05`** | **Always-On 50 px Grid & Native Wplace UI** | Drag any title bar or corner grip to snap windows directly on a **50 px grid** with viewport auto-fit & exact restore, styled natively in **Wplace Pixel / Legacy UI** with live Light & Dark sync. |

---

## `MOD.01` // ONE GLOBE. ROOM FOR EVERY IDEA.

Open **Templates** to manage multiple pixel-art overlays without overwriting active projects. Each card displays a thumbnail, coordinates, live completion %, and a **Go to** jump shortcut. Toggle **Show on map** off to pause an overlay cleanly without deleting it.

<div align="center">
  <img src="./docs/assets/chromora-workspace-glass.png" alt="Real Wplace workspace with Chromora's Glass interface over the live map" width="1100">
</div>

<br>

<div align="center">
  <img src="./docs/assets/chromora-templates-glass.png" alt="Chromora template library card showing preview, coordinates, progress bar, and Go to control" width="560">
</div>

Click your artwork's **top-left pixel** on the map to fill `Tile X, Tile Y, Pixel X, Pixel Y` automatically, recall it anytime with **Use last map click**, or paste all four numbers into any single coordinate field.

---

## `MOD.02` & `MOD.03` // FILTER COLORS. SPOT EVERY GAP.

**Color Filter** tracks painted vs. remaining pixels per color. Toggle eye buttons to isolate single hues, use **None / All**, and expand to **Fullscreen** for tile counts, completion percentages, rough finish ETA, and persistent multi-mode sorting.

<div align="center">
  <img src="./docs/assets/chromora-filter-horizontal-glass.png" alt="Glass Color Filter in Horizontal mode over Wplace" width="1100">
</div>

Click any color's highlight reticle to cycle **Wrong pixels → Missing areas → Off**. Misplaced colors get concentric target rings; unpainted patches receive glowing cyan contours shaped by your custom **3 × 3 highlight marker**.

<div align="center">
  <img src="./docs/assets/chromora-highlight-missing.png" alt="Cyan missing-area outlines highlighting unpainted pixels on a real Wplace artwork" width="1000">
</div>

[`FILTER & HIGHLIGHT DOCS →`](./docs/FEATURES.md#find-your-next-pixels)

---

## `MOD.04` // CHOOSE A PATCH. DRAFT SAFELY.

| Map Button / Draft Scope | Default Shortcut | Behavior |
| :--- | :--- | :--- |
| **Top circular map button** — Selected Wplace color only | `Left Alt` + drag | Stages only missing pixels matching your currently active Wplace palette color. |
| **Bottom circular map button** — All template colors | `Left Ctrl` + drag | Stages missing pixels across every visible color in your template. |

<div align="center">
  <img src="./docs/assets/chromora-paint-template.png" alt="Active lower all-colors area drafting button on the right side of the Wplace map" width="150">
</div>

Chromora strictly respects your live **charge** limit and never auto-paints — review, clear, or tweak your draft, then click Wplace's **Paint** button yourself. Both shortcuts can be rebound in **Settings → Hotkeys**. [`DRAFTING DOCS →`](./docs/FEATURES.md#prepare-a-paint-draft)

---

## `MOD.05` // ALWAYS-ON 50 PX GRID & NATIVE WPLACE UI.

- **Always-on `50 px` snap grid**: Drag any window's title bar or bottom-right corner grip (or use arrow keys while focused) to move and resize directly in crisp 50 px steps — no separate edit mode needed. Vertical, Horizontal, and Fullscreen Color Filter keep separate saved rectangles; **Templates** and **Settings** (as well as **Settings** and **Color Filter**) may overlap freely while **Main** stays clear. Narrower browser viewports temporarily group and fit your windows without overwriting your saved layout, restoring exact coordinates once enlarged.
- **Native Wplace Pixel & Legacy UI sync**: Chromora mirrors Wplace's native 3D pixel-bevel buttons, crisp 0 px corners, slim 10 px pixel scrollbars, and typography — automatically switching between **Light** and **Dark** (and **Legacy UI** when enabled in Wplace) in real time with zero external font CDNs.

<div align="center">
  <img src="./docs/assets/chromora-settings-glass.png" alt="Chromora Settings window on Wplace showing Glass, Light, Dark, and Frutiger Aero themes" width="800">
</div>

[`THEMES & GRID DOCS →`](./docs/FEATURES.md#make-it-your-space)

---

## `MOD.06` // TECHNICAL SPECS & RESOURCES

| Area | Details |
| :--- | :--- |
| **Storage & Privacy** | 100% local inside your userscript manager storage; zero analytics, tracking, or external font requests. |
| **Performance** | Automatic transparent tile skipping on large sprite imports, bounded concurrent rendering, and zero stale overlay overwrites. |
| **Migration & Safety** | Built-in **Template Wizard** upgrades legacy storage cleanly; strict origin/path validation across page bridges. |
| **Documentation** | [Live Interactive Website](https://alexeygasenko.github.io/Chromora/) · [Illustrated Guide](./docs/FEATURES.md) · [Docs Index](./docs/README.md) · [Contributing](./docs/CONTRIBUTING.md) · [Security](./docs/SECURITY.md) · [Issues](https://github.com/alexeygasenko/Chromora/issues) |

---

## `CREDITS & LICENSE`

Chromora is an independent open-source fork of **[Blue Marble by SwingTheVine](https://github.com/SwingTheVine/Wplace-BlueMarble)**. Original architecture, license notices, and [contributor credits](./docs/CREDITS.md) are preserved.

Chromora is independent from Wplace and not affiliated with any userscript manager. Distributed under the **Mozilla Public License 2.0** — see [LICENSE.txt](./LICENSE.txt).
