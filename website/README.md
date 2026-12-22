# Chromora website

A static warm silver-metallic 2D graphic Y2K landing page combining a full-viewport Three.js voxel pixel-art Earth globe backdrop with five interactive, product-faithful Chromora live workspace simulators. No framework, bundler, analytics, CDN, or API key is required.

```sh
python -m http.server 4173 --directory website
```

The GitHub Pages workflow (`.github/workflows/pages.yml`) uploads this directory directly as its complete artifact.

## Structure & Assets

- `scene3d.js` runs a shared full-viewport Three.js `WebGLRenderer` with a balanced ambient particle field (210 floating 3D micro-voxels, 340 soft 4-point Y2K sparkle motes, 5 architectural CAD contour hairlines, 32-spark cursor trail) tuned for crisp text readability, paired with 7 intricate per-module 3D architectural sculptures that cross-fade automatically across `MOD.00`..`MOD.07`:
  - `MOD.00`: 640-voxel Pixel-Art Earth Globe + 72-tick CAD degree ring + dual precision gyro gimbals
  - `MOD.01`: 3D Cartographic Atlas Grid + 3 corner-bracketed blueprint layers + vertical laser beams & pulsing map ripples
  - `MOD.02`: 3D Optical Color Spectrometer (8 segmented Wplace color arcs + 72-tick caliper dial + crystal prism core)
  - `MOD.03`: 3D Optical Telemetry Reticle (60-tick compass dial + triple gimbal rings + sweeping radar beam)
  - `MOD.04`: 3D Isometric CAD Relief Table + corner-bracketed selection cage + animated laser scan bar
  - `MOD.05`: 3D Architectural 50 px Blueprint Studio + 4 miniature layered UI window slabs on snap guide rails
  - `MOD.06–07`: 3D Chromora Precision Armillary Astrolabe with geometric orbital beacons
- `demos.js` powers five interactive, product-faithful Chromora simulators rendered over live HTML5 `<canvas>` Wplace cartographic maps and pixel-art grids:
  1. **Multi-template Library & Main HUD** (`#templates`): live pan/zoom `Go to`, `Show on map`, coordinate click sampler, `Add template` wizard, and ticking charge HUD.
  2. **Color Filter & Fullscreen Analytics** (`#colors`): real-time pixel hiding/isolation across 8 Wplace colors, `Horizontal`/`Vertical`/`Fullscreen` layout morph, progress analytics, and live sorting.
  3. **Pixel Highlights & 3×3 Marker Editor** (`#highlights`): clickable zoomed pixel grid with animated multicolor wrong-pixel target rings, glowing cyan missing-area contours, and live-synced 3×3 custom marker sub-cells.
  4. **Playable Area Drafting** (`#draft`): click-and-drag map selection marquee, authentic right-side circular map buttons (`Left Alt` selected color vs `Left Ctrl` all template colors), live charge counter, and `Paint` dock with confetti celebration.
  5. **Real Themes & 50 px Arrange Grid** (`#themes`): three genuinely draggable Chromora windows (`SETTINGS`, `CHROMORA`, `COLOR FILTER`) over a live Wplace pixel-art map with instant `Glass` / `Light` / `Dark` / `Frutiger Aero` restyling and a 50 px magnetic snap grid.
- `vendor/` contains self-hosted Three.js ES modules (`three.module.min.js`, `three.core.min.js`, and `THREE-LICENSE.txt`).
- `assets/fonts/` contains self-hosted Latin WOFF2 fonts: `Racing Sans One` (Kabisat-style kinetic Y2K display — plus an optional `@font-face` drop-in slot in `styles.css` if you own a licensed `Kabisat.woff2`), `Kanit`, `Plus Jakarta Sans`, `Space Mono`, `Michroma`, `Exo 2`, and `PT Sans`.
- `assets/art/` contains transparent WebP illustrations of Chromora's 2D Y2K mascot series (`chromora-mascot-y2k.webp`, `chromora-mascot-templates.webp`, `chromora-mascot-filter.webp`, `chromora-mascot-highlights.webp`, `chromora-mascot-draft.webp`, `chromora-mascot-themes.webp`) and the social banner (`chromora-banner.webp`).

## Interaction and accessibility

- Motion effects include a kinetic preloader curtain, an offset hover telemetry badge that never obscures the native OS cursor, liquid metaball mascot hover reveal, rolling slot-machine button text, magnetic buttons, opposing parallax watermarks, scroll-velocity marquee skew, and a right-edge scroll telemetry rail.
- Under `prefers-reduced-motion: reduce`, CSS animations stop and Three.js renders static frames aligned on scroll. Without WebGL or JavaScript, all copy, links, and FAQ drawers remain readable and usable.
