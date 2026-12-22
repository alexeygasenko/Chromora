/**
 * Chromora Product-Faithful Live Interactive Simulators (`demos.js`)
 * Renders crisp high-detail Wplace cartographic maps + real pixel-art canvases
 * underneath authentic interactive Chromora floating windows (Main Window,
 * Templates Library, Color Filter Horizontal/Vertical/Fullscreen + Sorting,
 * Pixel Highlight Wrong/Missing + live 3x3 custom pattern, playable Area
 * Drag Drafting with Paint & confetti, and Settings + 4 live themes + 50px
 * draggable Arrange Grid!).
 */

// Shared authentic Wplace palette (matching Chromora's actual screenshots!)
export const WPLACE_COLORS = [
  { id: 'darkblue', name: 'Dark Blue', hex: '#2850a8', text: '#fff', done: 182598, total: 182598 },
  { id: 'darkindigo', name: 'Dark Indigo', hex: '#5438c8', text: '#fff', done: 153182, total: 153182 },
  { id: 'indigo', name: 'Indigo', hex: '#6c5ce7', text: '#fff', done: 88905, total: 88905 },
  { id: 'blue', name: 'Blue', hex: '#3da0f5', text: '#061a2c', done: 109631, total: 109631 },
  { id: 'lightslate', name: 'Light Slate Blue', hex: '#9fb4ff', text: '#101b36', done: 24751, total: 65708 },
  { id: 'cyan', name: 'Cyan', hex: '#14e0f0', text: '#04262e', done: 41280, total: 56420 },
  { id: 'lime', name: 'Light Green', hex: '#7ce846', text: '#0f2b06', done: 38410, total: 49100 },
  { id: 'peach', name: 'Light Peach', hex: '#ff9668', text: '#2e1106', done: 19240, total: 34800 },
];

/**
 * Generates a rich, recognizable 56x36 scenic anime-horizon pixel-art canvas
 * (glowing night-to-cyan sky, stylized pixel Earth/moon, neon city skyline,
 * shimmering water reflections) mapped cleanly onto our 8 Wplace colors.
 */
function buildPixelArtGrid(W = 56, H = 36) {
  const grid = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let c = 0; // Dark Blue sky default
      const nx = (x - W * 0.56) / 11;
      const ny = (y - H * 0.42) / 11;
      const distGlobe = Math.hypot(nx, ny);

      // Gradient night-indigo sky bands with subtle Bayer dither
      const dither = ((x & 1) ^ (y & 1)) * 0.9;
      if (y + dither < 7) c = 0;
      else if (y + dither < 14) c = 1;
      else if (y + dither < 20) c = 2;
      else if (y + dither < 25) c = 3;
      else c = 4;

      // Glowing cyber-horizon beam
      if (y === 24 || (y === 25 && (x % 3 !== 0))) c = 5;

      // Distant city silhouette towers on left
      const towerH = [0, 0, 5, 8, 8, 4, 11, 11, 6, 3, 9, 9, 5, 4, 7, 7, 3, 0][Math.floor(x / 2)] || 0;
      if (x < 34 && y < 25 && y >= 25 - towerH) {
        c = ((x + y) % 4 === 0 && y < 23) ? 5 : 0;
      }

      // Lush pixel Earth/Marble rising right-of-center!
      if (distGlobe < 1.0) {
        const cont = Math.sin(nx * 3.1 + 0.5) * Math.cos(ny * 2.8 - 0.2) + Math.sin((nx - ny) * 2.4) * 0.45;
        if (distGlobe > 0.86 && nx < 0.2 && ny < 0.2) c = 5; // Bright cyan rim shine
        else if (cont > 0.35) c = 6; // Fresh lime continents!
        else if (distGlobe < 0.42 && nx < 0 && ny < 0) c = 5; // Specular highlight
        else c = 3; // Vivid ocean blue
      }

      // Playful floating pixel cloud/sparkle accents in upper left
      if ((x === 10 && y === 6) || (x === 11 && y === 6) || (x === 10 && y === 7)) c = 7;
      if ((x === 18 && y === 9) || (x === 45 && y === 6) || (x === 46 && y === 7)) c = 7;

      // Shimmering lake water below horizon (y >= 26)
      if (y >= 26) {
        const refl = Math.abs(x - W * 0.56) < (36 - y) * 1.15 && ((x + y) % 2 === 0);
        c = refl ? (y % 3 === 0 ? 5 : 4) : (y > 31 ? 0 : 1);
        if (y === 27 && Math.abs(x - W * 0.56) < 8) c = 7; // Warm peach reflection glint
      }

      grid[y * W + x] = c;
    }
  }
  return { W, H, grid };
}

/**
 * Draws a crisp, authentic Wplace-style cartographic map backdrop
 * (warm ivory terrain, pale periwinkle coastal sea, thin roads, rivers, city labels).
 */
function drawWplaceMap(ctx, w, h, panX = 0, panY = 0, zoom = 1) {
  // Base warm cream landmass (exact Wplace map feel)
  ctx.fillStyle = '#f4f0e6';
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.translate(w / 2 + panX, h / 2 + panY);
  ctx.scale(zoom, zoom);

  // Periwinkle-blue Wplace sea bay on right & top-left
  ctx.fillStyle = '#a3bef8';
  ctx.beginPath();
  ctx.moveTo(w * 0.26, -h);
  ctx.bezierCurveTo(w * 0.18, -h * 0.25, w * 0.32, h * 0.12, w * 0.2, h);
  ctx.lineTo(w, h);
  ctx.lineTo(w, -h);
  ctx.closePath();
  ctx.fill();

  // Secondary lake / river on left
  ctx.beginPath();
  ctx.ellipse(-w * 0.36, -h * 0.14, 48, 32, -0.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-w * 0.6, h * 0.34);
  ctx.quadraticCurveTo(-w * 0.2, h * 0.26, w * 0.28, h * 0.42);
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#a3bef8';
  ctx.stroke();

  // Soft green park zones
  ctx.fillStyle = '#d9ecc9';
  ctx.beginPath();
  ctx.roundRect(-w * 0.42, h * 0.08, 120, 74, 24);
  ctx.roundRect(w * 0.02, -h * 0.42, 130, 68, 22);
  ctx.fill();

  // Subtle cartographic roads & highways
  ctx.strokeStyle = '#e5dcc8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-w, -h * 0.2); ctx.bezierCurveTo(-w * 0.2, -h * 0.15, w * 0.05, h * 0.05, w * 0.25, h * 0.12);
  ctx.moveTo(-w * 0.18, -h); ctx.lineTo(-w * 0.12, h);
  ctx.stroke();

  ctx.strokeStyle = '#f2cf7e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-w, h * 0.06); ctx.quadraticCurveTo(-w * 0.05, -h * 0.06, w * 0.24, -h * 0.28);
  ctx.stroke();

  // Subtle map tile grid lines
  ctx.strokeStyle = 'rgba(40, 60, 100, 0.06)';
  ctx.lineWidth = 1;
  for (let gx = -w; gx < w; gx += 64) {
    ctx.beginPath(); ctx.moveTo(gx, -h); ctx.lineTo(gx, h); ctx.stroke();
  }
  for (let gy = -h; gy < h; gy += 64) {
    ctx.beginPath(); ctx.moveTo(-w, gy); ctx.lineTo(w, gy); ctx.stroke();
  }

  // Cartographic map place labels
  ctx.fillStyle = 'rgba(72, 92, 128, 0.65)';
  ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('SOLARIS BAY', w * 0.3, -h * 0.05);
  ctx.fillText('MIRAI DISTRICT', -w * 0.42, -h * 0.25);
  ctx.fillText('PIXEL HARBOR', -w * 0.34, h * 0.22);

  ctx.restore();
}

/* ==========================================================================
   SIMULATOR 01: MULTI-TEMPLATE WORLD MAP & LIVE CHROMORA WINDOWS
   ========================================================================== */
function initTemplatesSim(root) {
  const canvas = root.querySelector('[data-sim-canvas="templates"]');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const artA = buildPixelArtGrid(48, 32);

  // Secondary cute Y2K pixel crystal badge (24x24)
  const artB = (() => {
    const W = 24, H = 24, grid = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const d = Math.abs(x - 11.5) + Math.abs(y - 11.5);
        if (d < 4) grid[y * W + x] = 7;
        else if (d < 8) grid[y * W + x] = 5;
        else if (d < 11) grid[y * W + x] = 6;
        else grid[y * W + x] = 255; // transparent
      }
    }
    return { W, H, grid };
  })();

  const templates = [
    { id: 0, name: 'converted_12', coords: 'Tile 1469, 661 · Pixel 237, 581', px: '915,550 / 1,011,691 px', pct: '90.50%', x: -55, y: -12, scale: 5, visible: true, art: artA },
    { id: 1, name: 'crystal_emblem', coords: 'Tile 1512, 640 · Pixel 412, 198', px: '48,210 / 64,000 px', pct: '75.33%', x: 165, y: -58, scale: 5, visible: true, art: artB },
  ];

  let overlaysEnabled = true;
  let focusedId = 0;
  let panX = 35, panY = 12, targetPanX = 35, targetPanY = 12;
  let zoom = 1.0, targetZoom = 1.0;
  let lastClickCoord = '1469, 661, 237, 581';
  let pulseT = 0;

  const coordReadout = root.querySelector('[data-sim1-cursor]');
  const disableBtn = root.querySelector('[data-sim1-disable]');
  const minBtn = root.querySelector('[data-sim1-min]');
  const mainBody = root.querySelector('[data-sim1-mainbody]');
  const addBtn = root.querySelector('[data-sim1-add]');
  const addBar = root.querySelector('[data-sim1-addbar]');
  const coordInput = root.querySelector('[data-sim1-coordinput]');
  const createBtn = root.querySelector('[data-sim1-create]');
  const lastClickBtn = root.querySelector('[data-sim1-lastclick]');
  const listEl = root.querySelector('[data-sim1-list]');
  const chargeTimerEl = root.querySelector('[data-sim1-timer]');

  // Live ticking charge countdown (just like real Chromora!)
  let timerSec = 28 * 60 + 42;
  setInterval(() => {
    timerSec = timerSec > 0 ? timerSec - 1 : 30 * 60;
    if (chargeTimerEl) {
      const m = String(Math.floor(timerSec / 60)).padStart(2, '0');
      const s = String(timerSec % 60).padStart(2, '0');
      chargeTimerEl.textContent = `00:${m}:${s}`;
    }
  }, 1000);

  function renderCards() {
    if (!listEl) return;
    listEl.innerHTML = templates.map((t) => `
      <div class="ch-tpl-card ${t.id === focusedId ? 'is-focused' : ''}">
        <div class="ch-tpl-thumb" style="--thumb-bg:${t.id === 0 ? 'linear-gradient(135deg,#2850a8,#5438c8 45%,#14e0f0 80%,#7ce846)' : t.id === 1 ? 'linear-gradient(135deg,#14e0f0,#7ce846,#ff9668)' : 'linear-gradient(135deg,#6c5ce7,#ff9668,#ffd166)'}"></div>
        <div class="ch-tpl-info">
          <div class="ch-tpl-top">
            <strong>${t.name}</strong>
            <button type="button" class="ch-mini-btn" data-goto="${t.id}">Go to</button>
          </div>
          <div class="ch-tpl-meta">${t.coords}</div>
          <div class="ch-tpl-actions">
            <button type="button" class="ch-toggle-pill ${t.visible ? 'is-on' : ''}" data-vis="${t.id}">
              <i></i>${t.visible ? 'Show on map' : 'Paused'}
            </button>
            <span class="ch-pct">${t.pct}</span>
          </div>
          <div class="ch-prog"><i style="width:${t.pct}"></i></div>
        </div>
      </div>
    `).join('');

    listEl.querySelectorAll('[data-goto]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = Number(b.dataset.goto);
        const tpl = templates.find((x) => x.id === id);
        if (!tpl) return;
        focusedId = id;
        targetPanX = -tpl.x * 0.9 + 50;
        targetPanY = -tpl.y * 0.9 + 10;
        targetZoom = 1.15;
        pulseT = 1.0;
        renderCards();
      });
    });

    listEl.querySelectorAll('[data-vis]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = Number(b.dataset.vis);
        const tpl = templates.find((x) => x.id === id);
        if (!tpl) return;
        tpl.visible = !tpl.visible;
        renderCards();
      });
    });
  }

  disableBtn?.addEventListener('click', () => {
    overlaysEnabled = !overlaysEnabled;
    disableBtn.textContent = overlaysEnabled ? 'Disable' : 'Enable';
    disableBtn.classList.toggle('is-muted', !overlaysEnabled);
  });

  minBtn?.addEventListener('click', () => {
    const collapsed = mainBody?.toggleAttribute('hidden');
    minBtn.classList.toggle('is-collapsed', Boolean(collapsed));
    minBtn.setAttribute('aria-expanded', String(!collapsed));
  });

  addBtn?.addEventListener('click', () => {
    addBar?.toggleAttribute('hidden');
    if (coordInput && !coordInput.value) coordInput.value = lastClickCoord;
  });

  lastClickBtn?.addEventListener('click', () => {
    if (coordInput) coordInput.value = lastClickCoord;
  });

  createBtn?.addEventListener('click', () => {
    if (templates.length >= 3) {
      addBar?.setAttribute('hidden', '');
      return;
    }
    const newId = templates.length;
    const raw = (coordInput?.value || lastClickCoord).split(/[\s,]+/).filter(Boolean);
    const label = raw.length >= 4 ? `Tile ${raw[0]}, ${raw[1]} · Pixel ${raw[2]}, ${raw[3]}` : 'Tile 1482, 675 · Pixel 118, 404';
    templates.push({
      id: newId,
      name: 'new_patch_03',
      coords: label,
      px: '12,400 / 42,000 px',
      pct: '29.52%',
      x: 45,
      y: 78,
      scale: 4,
      visible: true,
      art: artB,
    });
    focusedId = newId;
    targetPanX = -20; targetPanY = -45; targetZoom = 1.18; pulseT = 1.0;
    addBar?.setAttribute('hidden', '');
    renderCards();
  });

  canvas.addEventListener('click', (e) => {
    const r = canvas.getBoundingClientRect();
    const tx = 1460 + Math.round(((e.clientX - r.left) / r.width) * 60);
    const ty = 640 + Math.round(((e.clientY - r.top) / r.height) * 40);
    const px = Math.round(((e.clientX - r.left) / r.width) * 999);
    const py = Math.round(((e.clientY - r.top) / r.height) * 999);
    lastClickCoord = `${tx}, ${ty}, ${px}, ${py}`;
    if (coordReadout) coordReadout.textContent = `MAP CLICK · TILE ${tx}, ${ty} · PX ${px}, ${py}`;
    if (coordInput && !addBar?.hidden) coordInput.value = lastClickCoord;
  });

  renderCards();

  function draw() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      const cw = Math.round(rect.width * dpr), ch = Math.round(rect.height * dpr);
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      panX += (targetPanX - panX) * 0.1;
      panY += (targetPanY - panY) * 0.1;
      zoom += (targetZoom - zoom) * 0.08;
      pulseT = Math.max(0, pulseT - 0.02);

      drawWplaceMap(ctx, rect.width, rect.height, panX, panY, zoom);

      if (overlaysEnabled) {
        ctx.save();
        ctx.translate(rect.width / 2 + panX, rect.height / 2 + panY);
        ctx.scale(zoom, zoom);

        for (const tpl of templates) {
          if (!tpl.visible) continue;
          const { W, H, grid } = tpl.art;
          const ox = tpl.x - (W * tpl.scale) / 2;
          const oy = tpl.y - (H * tpl.scale) / 2;

          for (let y = 0; y < H; y++) {
            for (let x = 0; x < W; x++) {
              const ci = grid[y * W + x];
              if (ci === 255) continue;
              ctx.fillStyle = WPLACE_COLORS[ci].hex;
              ctx.fillRect(ox + x * tpl.scale, oy + y * tpl.scale, tpl.scale - 0.35, tpl.scale - 0.35);
            }
          }

          // Focus outline & top-left anchor crosshair
          const isFocus = tpl.id === focusedId;
          ctx.strokeStyle = isFocus ? '#00d8f0' : 'rgba(20, 40, 80, 0.35)';
          ctx.lineWidth = isFocus ? 2 : 1;
          ctx.strokeRect(ox - 2, oy - 2, W * tpl.scale + 4, H * tpl.scale + 4);

          if (isFocus && pulseT > 0.01) {
            ctx.strokeStyle = `rgba(196, 255, 26, ${pulseT.toFixed(2)})`;
            ctx.lineWidth = 3;
            const pad = (1 - pulseT) * 26;
            ctx.strokeRect(ox - pad, oy - pad, W * tpl.scale + pad * 2, H * tpl.scale + pad * 2);
          }

          // Top-left pixel pin
          ctx.fillStyle = '#c4ff1a';
          ctx.fillRect(ox - 4, oy - 4, 8, 8);
          ctx.strokeStyle = '#18181c';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(ox - 4, oy - 4, 8, 8);
        }
        ctx.restore();
      }
    }
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
}

/* ==========================================================================
   SIMULATOR 02: REAL CHROMORA COLOR FILTER (HORIZONTAL / VERTICAL / FULLSCREEN + SORT!)
   ========================================================================== */
function initColorFilterSim(root) {
  const canvas = root.querySelector('[data-sim-canvas="filter"]');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const { W, H, grid } = buildPixelArtGrid(56, 36);

  const visible = new Set(WPLACE_COLORS.map((_, i) => i));
  let layout = 'horizontal'; // horizontal | vertical | fullscreen
  let sortMetric = 'default'; // default | remaining | pct
  let sortDir = 'desc'; // desc | asc

  const winEl = root.querySelector('[data-cf-window]');
  const listEl = root.querySelector('[data-cf-list]');
  const statsEl = root.querySelector('[data-cf-stats]');
  const bulkTopEl = root.querySelector('[data-cf-fs-bulk]');
  const bulkSideEl = root.querySelector('[data-cf-side-bulk]');
  const layoutBtns = [...root.querySelectorAll('[data-cf-mode]')];
  const sortSelect = root.querySelector('[data-cf-sort]');
  const sortDirSelect = root.querySelector('[data-cf-dir]');
  const noneBtns = [...root.querySelectorAll('[data-cf-none]')];
  const allBtns = [...root.querySelectorAll('[data-cf-all]')];

  function getOrderedIndices() {
    const idxs = WPLACE_COLORS.map((_, i) => i);
    const mult = sortDir === 'asc' ? 1 : -1;
    if (sortMetric === 'default') {
      idxs.sort((a, b) => (WPLACE_COLORS[a].total - WPLACE_COLORS[b].total) * mult);
    } else if (sortMetric === 'remaining') {
      idxs.sort((a, b) => ((WPLACE_COLORS[a].total - WPLACE_COLORS[a].done) - (WPLACE_COLORS[b].total - WPLACE_COLORS[b].done)) * mult);
    } else if (sortMetric === 'pct') {
      idxs.sort((a, b) => ((WPLACE_COLORS[a].done / WPLACE_COLORS[a].total) - (WPLACE_COLORS[b].done / WPLACE_COLORS[b].total)) * mult);
    }
    return idxs;
  }

  const EYE_ON_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.8-7 10-7 10 7 10 7-3.8 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>';
  const EYE_OFF_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18"/><path d="M10.6 10.6a2 2 0 0 0 2.8 2.8"/><path d="M9.4 5.2A10.7 10.7 0 0 1 12 5c6.2 0 10 7 10 7a16.8 16.8 0 0 1-3.2 4.1"/><path d="M6.6 6.6C4 8.3 2 12 2 12s3.8 7 10 7c1.6 0 3.1-.4 4.4-1"/></svg>';
  const RETICLE_SVG = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg>';

  function renderFilterUI() {
    if (!winEl || !listEl) return;
    winEl.dataset.cfLayout = layout;
    const isFs = layout === 'fullscreen';
    if (statsEl) statsEl.hidden = !isFs;
    if (bulkTopEl) bulkTopEl.hidden = !isFs;
    if (bulkSideEl) bulkSideEl.hidden = isFs;

    layoutBtns.forEach((b) => {
      const sel = b.dataset.cfMode === layout;
      b.setAttribute('aria-selected', String(sel));
      b.classList.toggle('is-active', sel);
    });

    const idxs = getOrderedIndices();
    listEl.innerHTML = idxs.map((i) => {
      const c = WPLACE_COLORS[i];
      const on = visible.has(i);
      const pct = ((c.done / c.total) * 100).toFixed(isFs ? 2 : 0);
      const rem = c.total - c.done;
      if (isFs) {
        return `
          <button type="button" class="ch-swatch ch-swatch-fs ${on ? 'is-on' : 'is-off'}" data-sw-idx="${i}" style="--sw:${c.hex};--sw-ink:${c.text}">
            <div class="ch-sw-fs-left">
              <span class="ch-sw-name">${c.name}</span>
              <span class="ch-sw-fs-icons" aria-hidden="true">${on ? EYE_ON_SVG : EYE_OFF_SVG}${RETICLE_SVG}</span>
            </div>
            <div class="ch-sw-counts ch-sw-fs-right">
              <strong>${c.done.toLocaleString()}</strong>
              <strong class="ch-sw-outof">out of ${c.total.toLocaleString()}</strong>
              <span>${pct}% done</span>
              <span>${rem.toLocaleString()} off</span>
            </div>
          </button>
        `;
      }
      return `
        <button type="button" class="ch-swatch ${on ? 'is-on' : 'is-off'}" data-sw-idx="${i}" style="--sw:${c.hex};--sw-ink:${c.text}">
          <span class="ch-sw-eye" aria-hidden="true">${on ? EYE_ON_SVG : EYE_OFF_SVG}</span>
          <span class="ch-sw-name">${c.name}</span>
          <span class="ch-sw-counts"><strong>${c.done.toLocaleString()}</strong><span>${layout === 'vertical' ? `/ ${c.total.toLocaleString()}` : `out of ${c.total.toLocaleString()} (${pct}%)`}</span></span>
        </button>
      `;
    }).join('');

    listEl.querySelectorAll('[data-sw-idx]').forEach((b) => {
      b.addEventListener('click', () => {
        const idx = Number(b.dataset.swIdx);
        if (visible.has(idx)) visible.delete(idx); else visible.add(idx);
        renderFilterUI();
        drawCanvas();
      });
    });
  }

  layoutBtns.forEach((b) => {
    b.addEventListener('click', () => {
      layout = b.dataset.cfMode || 'horizontal';
      renderFilterUI();
      drawCanvas();
    });
  });

  sortSelect?.addEventListener('change', () => {
    sortMetric = sortSelect.value;
    renderFilterUI();
  });

  sortDirSelect?.addEventListener('change', () => {
    sortDir = sortDirSelect.value;
    renderFilterUI();
  });

  noneBtns.forEach((btn) => btn.addEventListener('click', () => { visible.clear(); renderFilterUI(); drawCanvas(); }));
  allBtns.forEach((btn) => btn.addEventListener('click', () => { WPLACE_COLORS.forEach((_, i) => visible.add(i)); renderFilterUI(); drawCanvas(); }));

  function drawCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    drawWplaceMap(ctx, rect.width, rect.height, 0, 20, 1.0);

    // Center the 56x36 pixel-art canvas cleanly relative to Horizontal vs Vertical panel!
    const availW = layout === 'vertical' ? rect.width - 330 : rect.width - 70;
    const availH = layout === 'horizontal' ? rect.height - 140 : rect.height - 48;
    const cell = Math.max(4, Math.min(Math.floor(availW / W), Math.floor(availH / H)));
    const ox = layout === 'vertical'
      ? Math.round(310 + (rect.width - 310 - W * cell) / 2)
      : Math.round((rect.width - W * cell) / 2);
    const oy = Math.round((rect.height - H * cell) / 2) + (layout === 'horizontal' ? 44 : 0);

    // Soft map frame backing
    ctx.fillStyle = 'rgba(244, 240, 230, 0.72)';
    ctx.fillRect(ox - 4, oy - 4, W * cell + 8, H * cell + 8);

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const ci = grid[y * W + x];
        if (visible.has(ci)) {
          ctx.fillStyle = WPLACE_COLORS[ci].hex;
          ctx.fillRect(ox + x * cell, oy + y * cell, cell - 0.4, cell - 0.4);
        } else {
          // Subtle ghosted checker showing filtered-out pixels safely hidden
          ctx.fillStyle = (x + y) % 2 === 0 ? 'rgba(130, 145, 175, 0.14)' : 'rgba(255, 255, 255, 0.18)';
          ctx.fillRect(ox + x * cell, oy + y * cell, cell - 0.4, cell - 0.4);
        }
      }
    }
    ctx.strokeStyle = 'rgba(24, 28, 42, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(ox - 1, oy - 1, W * cell + 2, H * cell + 2);
  }

  renderFilterUI();
  drawCanvas();
  window.addEventListener('resize', drawCanvas, { passive: true });
}

/* ==========================================================================
   SIMULATOR 03: LIVE ZOOMED PIXEL HIGHLIGHT SCANNER + REAL 3x3 MARKER PATTERN
   ========================================================================== */
function initHighlightSim(root) {
  const canvas = root.querySelector('[data-sim-canvas="highlights"]');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  // 22x14 zoomed-in pixel art patch (like chromora-highlight-incorrect.webp & missing.webp!)
  const W = 22, H = 14;
  // Status: 0 = correct painted, 1 = WRONG pixel, 2 = MISSING unpainted template pixel
  const stateGrid = new Uint8Array(W * H);
  const targetColor = new Uint8Array(W * H);
  const wrongColor = new Uint8Array(W * H);

  function resetPatch() {
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const d = Math.hypot((x - 10.5) / 7.2, (y - 6.8) / 5.2);
        targetColor[i] = d < 0.72 ? 4 : d < 1.05 ? 3 : 5;
        stateGrid[i] = 0;
        wrongColor[i] = 7;
      }
    }
    // Place 3 unmistakable wrong pixels
    for (const [wx, wy] of [[7, 5], [14, 8], [10, 10]]) {
      stateGrid[wy * W + wx] = 1;
      wrongColor[wy * W + wx] = 7;
    }
    // Carve an organic unpainted missing cluster (matching real Wplace missing-area contours!)
    const missingCoords = [
      [10, 3], [11, 3], [12, 3],
      [9, 4], [10, 4], [11, 4], [12, 4], [13, 4],
      [10, 5], [11, 5], [12, 5],
      [11, 6], [12, 6], [13, 6],
      [12, 7], [13, 7],
    ];
    for (const [mx, my] of missingCoords) stateGrid[my * W + mx] = 2;
  }
  resetPatch();

  let mode = 'wrong'; // wrong | missing | off
  let pattern = [0, 1, 0, 1, 1, 1, 0, 1, 0]; // Cross default
  let animT = 0;

  const modeBtns = [...root.querySelectorAll('[data-hl-mode]')];
  const fixBtn = root.querySelector('[data-hl-fix]');
  const readout = root.querySelector('[data-hl-readout]');
  const presetBtns = [...root.querySelectorAll('[data-preset]')];
  const matrixCells = [...root.querySelectorAll('[data-cell]')];

  function updateReadout() {
    let wrongCount = 0, missCount = 0;
    for (let i = 0; i < stateGrid.length; i++) {
      if (stateGrid[i] === 1) wrongCount++;
      else if (stateGrid[i] === 2) missCount++;
    }
    if (!readout) return;
    if (wrongCount === 0 && missCount === 0) readout.textContent = '100% CLEAN · ZERO MISMATCHES OR GAPS LEFT';
    else if (mode === 'wrong') readout.textContent = `HIGHLIGHT: WRONG PIXELS (${wrongCount} FOUND) · CLICK RING TO FIX`;
    else if (mode === 'missing') readout.textContent = `HIGHLIGHT: MISSING AREAS (${missCount} GAPS) · CLICK CELLS TO FILL`;
    else readout.textContent = `HIGHLIGHT: OFF · ${wrongCount} WRONG · ${missCount} MISSING`;
  }

  function setMode(m) {
    mode = m;
    modeBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.hlMode === m));
    updateReadout();
  }

  modeBtns.forEach((b) => b.addEventListener('click', () => setMode(b.dataset.hlMode)));

  fixBtn?.addEventListener('click', () => {
    const anyBroken = stateGrid.some((v) => v !== 0);
    if (anyBroken) {
      stateGrid.fill(0);
      fixBtn.textContent = 'Reset patch ↻';
    } else {
      resetPatch();
      fixBtn.textContent = 'Fix all ✦';
    }
    updateReadout();
  });

  // Click directly on pixels inside the zoomed canvas to fix wrong or paint missing pixels!
  canvas.addEventListener('click', (e) => {
    const r = canvas.getBoundingClientRect();
    const cell = Math.min((r.width - 28) / W, (r.height - 64) / H);
    const ox = (r.width - W * cell) / 2;
    const oy = (r.height - H * cell) / 2 + 24;
    const gx = Math.floor((e.clientX - r.left - ox) / cell);
    const gy = Math.floor((e.clientY - r.top - oy) / cell);
    if (gx >= 0 && gx < W && gy >= 0 && gy < H) {
      const idx = gy * W + gx;
      if (stateGrid[idx] !== 0) {
        stateGrid[idx] = 0;
        updateReadout();
      }
    }
  });

  const PRESETS = {
    cross: [0, 1, 0, 1, 1, 1, 0, 1, 0],
    x: [1, 0, 1, 0, 1, 0, 1, 0, 1],
    full: [1, 1, 1, 1, 1, 1, 1, 1, 1],
    dot: [0, 0, 0, 0, 1, 0, 0, 0, 0],
  };

  function syncMatrixUI() {
    let matched = null;
    for (const [k, p] of Object.entries(PRESETS)) {
      if (p.every((v, i) => v === pattern[i])) { matched = k; break; }
    }
    presetBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.preset === matched));
  }

  presetBtns.forEach((b) => {
    b.addEventListener('click', () => {
      const p = PRESETS[b.dataset.preset];
      if (!p) return;
      pattern = p.slice();
      matrixCells.forEach((c, i) => {
        if (i === 4) return;
        c.classList.toggle('is-on', p[i] === 1);
        c.setAttribute('aria-pressed', String(p[i] === 1));
      });
      setMode('missing');
      syncMatrixUI();
    });
  });

  matrixCells.forEach((c, i) => {
    if (i === 4) return;
    c.addEventListener('click', () => {
      const next = !c.classList.contains('is-on');
      c.classList.toggle('is-on', next);
      c.setAttribute('aria-pressed', String(next));
      pattern[i] = next ? 1 : 0;
      setMode('missing');
      syncMatrixUI();
    });
  });

  updateReadout();

  function draw() {
    animT += 0.04;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    if (rect.width > 10 && rect.height > 10) {
      const cw = Math.round(rect.width * dpr), ch = Math.round(rect.height * dpr);
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Clean bright Wplace zoomed pixel-grid paper background
      ctx.fillStyle = '#f3f1ec';
      ctx.fillRect(0, 0, rect.width, rect.height);

      const cell = Math.min((rect.width - 28) / W, (rect.height - 64) / H);
      const ox = (rect.width - W * cell) / 2;
      const oy = (rect.height - H * cell) / 2 + 24;

      // Draw each zoomed Wplace pixel
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const i = y * W + x;
          const px = ox + x * cell;
          const py = oy + y * cell;
          const st = stateGrid[i];

          if (st === 0) {
            ctx.fillStyle = WPLACE_COLORS[targetColor[i]].hex;
            ctx.fillRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
          } else if (st === 1) {
            // Wrong painted color + tiny center template hint dot
            ctx.fillStyle = WPLACE_COLORS[wrongColor[i]].hex;
            ctx.fillRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
            ctx.fillStyle = WPLACE_COLORS[targetColor[i]].hex;
            ctx.fillRect(px + cell * 0.36, py + cell * 0.36, cell * 0.28, cell * 0.28);
          } else {
            // Unpainted map tile with subtle Wplace template center dot
            ctx.fillStyle = (x + y) % 2 === 0 ? '#ebe7de' : '#f7f4ee';
            ctx.fillRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
            // Draw Chromora's live 3x3 custom highlight sub-pattern inside unpainted cells!
            const sub = cell / 3;
            if (mode === 'missing') {
              for (let k = 0; k < 9; k++) {
                if (k !== 4 && pattern[k] !== 1) continue;
                const sr = Math.floor(k / 3), sc = k % 3;
                ctx.fillStyle = k === 4 ? WPLACE_COLORS[targetColor[i]].hex : '#00d8f0';
                ctx.fillRect(px + sc * sub + 1, py + sr * sub + 1, sub - 2, sub - 2);
              }
            } else {
              ctx.fillStyle = WPLACE_COLORS[targetColor[i]].hex;
              ctx.fillRect(px + sub + 1, py + sub + 1, sub - 2, sub - 2);
            }
          }
        }
      }

      // Mode 1: Authentic Chromora Concentric Multicolor Target Rings on wrong pixels!
      if (mode === 'wrong') {
        for (let y = 0; y < H; y++) {
          for (let x = 0; x < W; x++) {
            if (stateGrid[y * W + x] !== 1) continue;
            const cx = ox + (x + 0.5) * cell;
            const cy = oy + (y + 0.5) * cell;
            const pulse = 1 + Math.sin(animT * 2 + x) * 0.06;

            ctx.save();
            ctx.translate(cx, cy);
            ctx.scale(pulse, pulse);

            // Outer dashed cyan ring
            ctx.beginPath();
            ctx.setLineDash([7, 5]);
            ctx.strokeStyle = '#00e8ff';
            ctx.lineWidth = 3.2;
            ctx.arc(0, 0, cell * 1.45, animT * 0.5, animT * 0.5 + Math.PI * 2);
            ctx.stroke();

            // Middle solid yellow ring
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.strokeStyle = '#ffe600';
            ctx.lineWidth = 3.2;
            ctx.arc(0, 0, cell * 1.12, 0, Math.PI * 2);
            ctx.stroke();

            // Inner crimson target ring
            ctx.beginPath();
            ctx.strokeStyle = '#ff3848';
            ctx.lineWidth = 3.2;
            ctx.arc(0, 0, cell * 0.78, 0, Math.PI * 2);
            ctx.stroke();

            // Crisp crosshair ticks
            ctx.strokeStyle = '#ffe600';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(-cell * 0.65, 0); ctx.lineTo(-cell * 0.25, 0);
            ctx.moveTo(cell * 0.25, 0); ctx.lineTo(cell * 0.65, 0);
            ctx.moveTo(0, -cell * 0.65); ctx.lineTo(0, -cell * 0.25);
            ctx.moveTo(0, cell * 0.25); ctx.lineTo(0, cell * 0.65);
            ctx.stroke();

            ctx.restore();
          }
        }
      }

      // Mode 2: Razor-sharp Glowing Cyan Perimeter Outlines around unpainted missing areas!
      if (mode === 'missing') {
        ctx.strokeStyle = '#00e5ff';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        for (let y = 0; y < H; y++) {
          for (let x = 0; x < W; x++) {
            if (stateGrid[y * W + x] !== 2) continue;
            const px = ox + x * cell, py = oy + y * cell;
            if (y === 0 || stateGrid[(y - 1) * W + x] !== 2) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
            if (y === H - 1 || stateGrid[(y + 1) * W + x] !== 2) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
            if (x === 0 || stateGrid[y * W + (x - 1)] !== 2) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
            if (x === W - 1 || stateGrid[y * W + (x + 1)] !== 2) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
          }
        }
        ctx.stroke();
      }
    }
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
}

/* ==========================================================================
   SIMULATOR 04: PLAYABLE AREA-DRAG DRAFTING ON LIVE WPLACE MAP + PAINT CONFETTI
   ========================================================================== */
function initDraftingSim(root) {
  const canvas = root.querySelector('[data-sim-canvas="drafting"]');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  const W = 24, H = 15;
  const templateCol = new Uint8Array(W * H);
  // 0 = empty, 1 = drafted, 2 = painted permanently
  const cellState = new Uint8Array(W * H);

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const symX = Math.abs(x - 11.5);
      const d = Math.hypot(symX / 8.5, (y - 7) / 5.5);
      let c = 3; // Blue
      if (d < 0.42) c = 5; // Cyan core (active Wplace selected color!)
      else if (d < 0.72) c = (x + y) % 2 === 0 ? 5 : 6; // Cyan + Lime
      else if (d < 1.02) c = 7; // Warm Peach ring
      else c = 2; // Indigo outer
      templateCol[y * W + x] = c;
    }
  }

  const MAX_CHARGES = 48;
  let charges = MAX_CHARGES;
  let draftMode = 'selected'; // 'selected' (only Cyan #5) | 'template' (all colors)
  let userHasInteracted = false;
  let autoCycle = 0;

  let dragging = false;
  let dragStart = null;
  let dragEnd = null;
  const confetti = [];

  const modeBtns = [...root.querySelectorAll('[data-draft-mode]')];
  const paintBtn = root.querySelector('[data-draft-paint]');
  const clearBtn = root.querySelector('[data-draft-clear]');
  const resetBtn = root.querySelector('[data-draft-replay]');
  const chargeEl = root.querySelector('[data-draft-charges]');
  const readoutEl = root.querySelector('[data-draft-readout]');

  function countDrafted() {
    let n = 0;
    for (let i = 0; i < cellState.length; i++) if (cellState[i] === 1) n++;
    return n;
  }

  function syncUI() {
    const dCount = countDrafted();
    const avail = Math.max(0, charges - dCount);
    if (chargeEl) chargeEl.textContent = `${avail} / ${MAX_CHARGES}`;
    if (paintBtn) {
      paintBtn.textContent = dCount > 0 ? `Paint (${dCount})` : 'Paint';
      paintBtn.disabled = dCount === 0;
    }
    if (readoutEl) {
      readoutEl.textContent =
        draftMode === 'selected'
          ? `TOP BUTTON (LEFT ALT + DRAG) · SELECTED CYAN · ${dCount} DRAFTED`
          : `BOTTOM BUTTON (LEFT CTRL + DRAG) · ALL TEMPLATE COLORS · ${dCount} DRAFTED`;
    }
  }

  function applyRectDraft(x0, y0, x1, y1) {
    const minX = Math.max(0, Math.min(x0, x1));
    const maxX = Math.min(W - 1, Math.max(x0, x1));
    const minY = Math.max(0, Math.min(y0, y1));
    const maxY = Math.min(H - 1, Math.max(y0, y1));

    let dCount = countDrafted();
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (dCount >= charges) break;
        const i = y * W + x;
        if (cellState[i] !== 0) continue;
        if (draftMode === 'selected' && templateCol[i] !== 5) continue;
        cellState[i] = 1;
        dCount++;
      }
    }
    syncUI();
  }

  function getGridMetrics(rect) {
    const cell = Math.min((rect.width - 96) / W, (rect.height - 90) / H);
    const ox = (rect.width - W * cell) / 2 - 14;
    const oy = (rect.height - H * cell) / 2 - 10;
    return { cell, ox, oy };
  }

  canvas.addEventListener('pointerdown', (e) => {
    userHasInteracted = true;
    dragging = true;
    canvas.setPointerCapture?.(e.pointerId);
    const r = canvas.getBoundingClientRect();
    dragStart = { x: e.clientX - r.left, y: e.clientY - r.top };
    dragEnd = { ...dragStart };
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const r = canvas.getBoundingClientRect();
    dragEnd = { x: e.clientX - r.left, y: e.clientY - r.top };
  });

  const finishDrag = () => {
    if (!dragging || !dragStart || !dragEnd) return;
    dragging = false;
    const r = canvas.getBoundingClientRect();
    const { cell, ox, oy } = getGridMetrics(r);
    const gx0 = Math.floor((dragStart.x - ox) / cell);
    const gy0 = Math.floor((dragStart.y - oy) / cell);
    const gx1 = Math.floor((dragEnd.x - ox) / cell);
    const gy1 = Math.floor((dragEnd.y - oy) / cell);
    applyRectDraft(gx0, gy0, gx1, gy1);
    dragStart = dragEnd = null;
  };
  canvas.addEventListener('pointerup', finishDrag);
  canvas.addEventListener('pointercancel', finishDrag);

  modeBtns.forEach((b) => {
    b.addEventListener('click', () => {
      draftMode = b.dataset.draftMode || 'selected';
      modeBtns.forEach((m) => m.classList.toggle('is-active', m.dataset.draftMode === draftMode));
      // Clear undrafted preview so user sees the new mode immediately
      for (let i = 0; i < cellState.length; i++) if (cellState[i] === 1) cellState[i] = 0;
      userHasInteracted = false;
      autoCycle = 0;
      syncUI();
    });
  });

  paintBtn?.addEventListener('click', () => {
    userHasInteracted = true;
    let paintedNow = 0;
    for (let i = 0; i < cellState.length; i++) {
      if (cellState[i] === 1) { cellState[i] = 2; paintedNow++; }
    }
    charges = Math.max(8, charges - paintedNow);
    const r = canvas.getBoundingClientRect();
    for (let k = 0; k < 28; k++) {
      confetti.push({
        x: r.width * 0.45 + (Math.random() - 0.5) * 180,
        y: r.height * 0.48 + (Math.random() - 0.5) * 90,
        vx: (Math.random() - 0.5) * 6,
        vy: -3 - Math.random() * 4.5,
        color: WPLACE_COLORS[k % WPLACE_COLORS.length].hex,
        life: 1.0,
      });
    }
    syncUI();
  });

  clearBtn?.addEventListener('click', () => {
    for (let i = 0; i < cellState.length; i++) if (cellState[i] === 1) cellState[i] = 0;
    syncUI();
  });

  resetBtn?.addEventListener('click', () => {
    cellState.fill(0);
    charges = MAX_CHARGES;
    userHasInteracted = false;
    autoCycle = 0;
    syncUI();
  });

  syncUI();

  function draw() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    if (rect.width > 10 && rect.height > 10) {
      const cw = Math.round(rect.width * dpr), ch = Math.round(rect.height * dpr);
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      drawWplaceMap(ctx, rect.width, rect.height, -20, 0, 1.0);
      const { cell, ox, oy } = getGridMetrics(rect);

      // Smooth auto-demo marquee drag until the user draws their own!
      let autoRect = null;
      if (!userHasInteracted) {
        autoCycle = (autoCycle + 0.014) % 4.6;
        if (autoCycle < 1.8) {
          const p = 1 - Math.pow(1 - Math.min(1, autoCycle / 1.6), 3);
          const gx1 = Math.floor(4 + p * 15);
          const gy1 = Math.floor(2 + p * 10);
          for (let i = 0; i < cellState.length; i++) if (cellState[i] === 1) cellState[i] = 0;
          applyRectDraft(4, 2, gx1, gy1);
          autoRect = { x: ox + 4 * cell, y: oy + 2 * cell, w: (gx1 - 3) * cell, h: (gy1 - 1) * cell };
        } else if (autoCycle < 3.7) {
          autoRect = { x: ox + 4 * cell, y: oy + 2 * cell, w: 16 * cell, h: 11 * cell };
        } else {
          for (let i = 0; i < cellState.length; i++) if (cellState[i] === 1) cellState[i] = 0;
          syncUI();
        }
      }

      // Draw pixel template ghosts, active drafts, and permanently painted pixels
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const i = y * W + x;
          const px = ox + x * cell, py = oy + y * cell;
          const col = WPLACE_COLORS[templateCol[i]].hex;
          const st = cellState[i];

          if (st === 2) {
            ctx.fillStyle = col;
            ctx.fillRect(px + 0.4, py + 0.4, cell - 0.8, cell - 0.8);
          } else if (st === 1) {
            ctx.fillStyle = col;
            ctx.fillRect(px + 1, py + 1, cell - 2, cell - 2);
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.4;
            ctx.strokeRect(px + 1.5, py + 1.5, cell - 3, cell - 3);
          } else {
            ctx.fillStyle = 'rgba(255,255,255,0.45)';
            ctx.fillRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
            ctx.fillStyle = col;
            ctx.globalAlpha = 0.65;
            ctx.fillRect(px + cell * 0.32, py + cell * 0.32, cell * 0.36, cell * 0.36);
            ctx.globalAlpha = 1;
          }
        }
      }

      // Draw active drag marquee rectangle (user drag OR auto-demo)
      const box = dragging && dragStart && dragEnd
        ? { x: Math.min(dragStart.x, dragEnd.x), y: Math.min(dragStart.y, dragEnd.y), w: Math.abs(dragEnd.x - dragStart.x), h: Math.abs(dragEnd.y - dragStart.y) }
        : autoRect;

      if (box && box.w > 4 && box.h > 4) {
        const strokeCol = draftMode === 'selected' ? '#00c4d4' : '#74d618';
        ctx.fillStyle = draftMode === 'selected' ? 'rgba(0, 196, 212, 0.14)' : 'rgba(130, 230, 30, 0.16)';
        ctx.fillRect(box.x, box.y, box.w, box.h);
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(box.x, box.y, box.w, box.h);
        ctx.setLineDash([]);
      }

      // Confetti burst particles when Paint is clicked
      for (let i = confetti.length - 1; i >= 0; i--) {
        const p = confetti[i];
        p.x += p.vx; p.y += p.vy; p.vy += 0.22; p.life -= 0.02;
        if (p.life <= 0) { confetti.splice(i, 1); continue; }
        ctx.globalAlpha = p.life;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, 7, 7);
        ctx.globalAlpha = 1;
      }
    }
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
}

/* ==========================================================================
   SIMULATOR 05: REAL CHROMORA SETTINGS, 4 LIVE THEMES & DRAGGABLE 50px GRID
   ========================================================================== */
function initThemesSim(root) {
  const stage = root.querySelector('[data-theme-stage]');
  const canvas = root.querySelector('[data-sim-canvas="themes"]');
  if (!stage || !canvas) return;
  const ctx = canvas.getContext('2d');

  const themeBtns = [...root.querySelectorAll('[data-theme-choice]')];
  const arrangeBtn = root.querySelector('[data-arrange-toggle]');
  const arrangeBadge = root.querySelector('[data-arrange-readout]');
  const spotlightTitle = root.querySelector('[data-spotlight-title]');
  const spotlightDesc = root.querySelector('[data-spotlight-desc]');
  const themeTag = root.querySelector('[data-theme-tag]');

  const THEME_INFO = {
    glass: {
      tag: 'THEME: GLASS',
      title: 'Frosted Glass (Default)',
      desc: 'Translucent blurred surfaces with Michroma headings that let the live Wplace map shine softly behind every window.',
    },
    light: {
      tag: 'THEME: LIGHT',
      title: 'Solid Light Clarity',
      desc: 'Crisp high-contrast pale surfaces designed for bright daytime sessions with zero backdrop blur distractions.',
    },
    dark: {
      tag: 'THEME: DARK',
      title: 'Low-Glare Dark Mode',
      desc: 'Deep navy-slate panels with luminous cyan controls built for comfortable late-night collaborative pixel painting.',
    },
    aero: {
      tag: 'THEME: FRUTIGER AERO',
      title: 'Frutiger Aero Built-In',
      desc: 'Sky-blue glossy panels, fresh green accents, and bundled Exo 2 + PT Sans fonts — early-2000s optimism right on Wplace.',
    },
  };

  function setTheme(key) {
    stage.dataset.simTheme = key;
    document.documentElement.dataset.previewTheme = key;
    themeBtns.forEach((b) => {
      const on = b.dataset.themeChoice === key;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    const info = THEME_INFO[key] || THEME_INFO.glass;
    if (spotlightTitle) spotlightTitle.textContent = info.title;
    if (spotlightDesc) spotlightDesc.textContent = info.desc;
    if (themeTag) themeTag.textContent = info.tag;
  }

  themeBtns.forEach((b) => b.addEventListener('click', () => setTheme(b.dataset.themeChoice)));

  let arrangeOn = false;
  const draggables = [...stage.querySelectorAll('[data-sim-win]')];

  arrangeBtn?.addEventListener('click', () => {
    arrangeOn = !arrangeOn;
    stage.classList.toggle('is-arrange-grid', arrangeOn);
    arrangeBtn.classList.toggle('is-active', arrangeOn);
    arrangeBtn.setAttribute('aria-pressed', String(arrangeOn));
    if (arrangeBadge) arrangeBadge.textContent = arrangeOn ? '50PX SNAP GRID ON · DRAG WINDOWS BY TITLE BAR' : 'CLICK ARRANGE TO SNAP ON 50PX GRID';
    // Snap windows cleanly to 50px increments when toggled on!
    if (arrangeOn) {
      draggables.forEach((w) => {
        const l = Math.round((parseFloat(w.style.left) || w.offsetLeft) / 50) * 50;
        const t = Math.round((parseFloat(w.style.top) || w.offsetTop) / 50) * 50;
        w.style.left = `${Math.max(10, l)}px`;
        w.style.top = `${Math.max(10, t)}px`;
      });
    }
  });

  // Make the simulated Chromora windows genuinely draggable (with 50px snap when Arrange Grid is active!)
  draggables.forEach((win) => {
    const bar = win.querySelector('.ch-win-bar');
    if (!bar) return;
    let startX = 0, startY = 0, origL = 0, origT = 0, active = false;

    bar.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      active = true;
      bar.setPointerCapture?.(e.pointerId);
      startX = e.clientX; startY = e.clientY;
      origL = win.offsetLeft; origT = win.offsetTop;
      draggables.forEach((o) => { o.style.zIndex = o === win ? '8' : '4'; });
    });

    bar.addEventListener('pointermove', (e) => {
      if (!active) return;
      const sr = stage.getBoundingClientRect();
      let nl = origL + (e.clientX - startX);
      let nt = origT + (e.clientY - startY);
      if (arrangeOn) {
        nl = Math.round(nl / 50) * 50;
        nt = Math.round(nt / 50) * 50;
      }
      nl = Math.max(8, Math.min(sr.width - win.offsetWidth - 8, nl));
      nt = Math.max(8, Math.min(sr.height - win.offsetHeight - 8, nt));
      win.style.left = `${nl}px`;
      win.style.top = `${nt}px`;
    });

    const stop = () => { active = false; };
    bar.addEventListener('pointerup', stop);
    bar.addEventListener('pointercancel', stop);
  });

  const mapArt = buildPixelArtGrid(56, 36);

  function drawMapBg() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawWplaceMap(ctx, rect.width, rect.height, 25, -10, 1.05);

    // Paint an active Wplace pixel-art template on the right side of the map
    // so Glass/Light/Dark/Aero window dragging & backdrop blur look alive!
    const px = Math.max(4, Math.min(7.5, Math.floor(rect.width / 165)));
    const aw = mapArt.W * px;
    const ah = mapArt.H * px;
    const ax = Math.max(rect.width * 0.56, rect.width - aw - 44);
    const ay = Math.round((rect.height - ah) * 0.36);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
    ctx.fillRect(ax - 3, ay - 3, aw + 6, ah + 6);
    for (let y = 0; y < mapArt.H; y++) {
      for (let x = 0; x < mapArt.W; x++) {
        ctx.fillStyle = WPLACE_COLORS[mapArt.grid[y * mapArt.W + x]].hex;
        ctx.fillRect(ax + x * px, ay + y * px, px - 0.5, px - 0.5);
      }
    }
    ctx.strokeStyle = '#00d8f0';
    ctx.lineWidth = 2;
    ctx.strokeRect(ax - 2, ay - 2, aw + 4, ah + 4);
    ctx.fillStyle = '#c6ff1a';
    ctx.fillRect(ax - 5, ay - 5, 8, 8);
    ctx.strokeStyle = '#1a191f';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(ax - 5, ay - 5, 8, 8);

    // Subtle map coordinate chip beneath the live template
    ctx.fillStyle = 'rgba(26, 25, 31, 0.84)';
    ctx.fillRect(ax, ay + ah + 8, 178, 22);
    ctx.fillStyle = '#c6ff1a';
    ctx.font = '700 10px "Space Mono", monospace';
    ctx.fillText('ACTIVE · TILE 1469, 661', ax + 8, ay + ah + 22);
  }
  drawMapBg();
  window.addEventListener('resize', drawMapBg, { passive: true });
}

export function initAllProductSimulators() {
  const s1 = document.getElementById('templates');
  const s2 = document.getElementById('colors');
  const s3 = document.getElementById('highlights');
  const s4 = document.getElementById('draft');
  const s5 = document.getElementById('themes');

  if (s1) initTemplatesSim(s1);
  if (s2) initColorFilterSim(s2);
  if (s3) initHighlightSim(s3);
  if (s4) initDraftingSim(s4);
  if (s5) initThemesSim(s5);
}
