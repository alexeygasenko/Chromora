import { initY2KScene } from './scene3d.js?v=2026y2k17';
import { initAllProductSimulators } from './demos.js?v=2026y2k17';

/**
 * Chromora 2D Graphic Y2K Controller
 * Connects:
 *   - Three.js Full-Viewport Voxel Pixel-Art Earth Globe & Floating Pixel Sprites
 *   - 5 Product-Faithful Live Chromora Simulators (Templates, Color Filter, Highlights, Drafting, Themes + 50px Grid)
 *   - Crisp Preloader Curtain, Offset Telemetry Cursor Tag, Magnetic Buttons, Liquid Mascot Reveal, Scroll Telemetry
 */

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = window.matchMedia('(pointer: fine)').matches;

// 1. Launch Three.js Background World & All 5 Product Simulators
const canvas = document.getElementById('y2k-canvas');
const engine = initY2KScene(canvas);
initAllProductSimulators();

// 2. Snappy 2D Metallic Shutter Preloader
const preloader = document.getElementById('y2k-preloader');
const loaderBar = document.querySelector('[data-loader-bar]');
const loaderPct = document.querySelector('[data-loader-pct]');

if (!reducedMotion && preloader) {
  document.documentElement.classList.add('js-loader', 'js-hero-wait', 'js-hero-ready');
  const startMs = performance.now();
  const DURATION = 600;
  const step = (now) => {
    const t = Math.min(1, (now - startMs) / DURATION);
    const pct = Math.round((1 - Math.pow(1 - t, 3)) * 100);
    if (loaderBar) loaderBar.style.width = `${pct}%`;
    if (loaderPct) loaderPct.textContent = `${String(pct).padStart(2, '0')}%`;
    if (t < 1) requestAnimationFrame(step);
    else {
      preloader.classList.add('is-done');
      document.documentElement.classList.remove('js-hero-wait');
      engine?.triggerPulse(1.0);
    }
  };
  requestAnimationFrame(step);
}

// 3. Clean Offset Telemetry Cursor Tag + Magnetic Buttons (ZERO native cursor overlap!)
if (finePointer && !reducedMotion) {
  const cursorEl = document.getElementById('y2k-cursor');
  const cursorLabel = document.querySelector('[data-cursor-label]');

  if (cursorEl) {
    let cx = window.innerWidth / 2, cy = window.innerHeight / 2;
    let tx = cx, ty = cy, shown = false;

    const syncLabel = () => {
      if (!shown) return;
      const under = document.elementFromPoint(tx, ty);
      const target = under?.closest?.('[data-cursor]');
      const text = target?.dataset.cursor || '';
      if (text) {
        cursorEl.classList.add('has-label');
        if (cursorLabel) cursorLabel.textContent = text;
      } else {
        cursorEl.classList.remove('has-label');
      }
    };

    window.addEventListener('pointermove', (e) => {
      tx = e.clientX; ty = e.clientY;
      if (!shown) { shown = true; cx = tx; cy = ty; cursorEl.classList.add('is-visible'); }
      syncLabel();
    }, { passive: true });
    window.addEventListener('scroll', syncLabel, { passive: true });
    document.addEventListener('pointerleave', () => { cursorEl.classList.remove('is-visible', 'has-label'); shown = false; });

    const anim = () => {
      cx += (tx - cx) * 0.3; cy += (ty - cy) * 0.3;
      cursorEl.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0)`;
      requestAnimationFrame(anim);
    };
    requestAnimationFrame(anim);
  }

  document.querySelectorAll('[data-magnetic]').forEach((el) => {
    const s = parseFloat(el.dataset.magnetic) || 0.16;
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      el.style.transform = `translate3d(${((e.clientX - (r.left + r.width / 2)) * s).toFixed(1)}px, ${((e.clientY - (r.top + r.height / 2)) * s).toFixed(1)}px, 0)`;
    });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  });
}

// 4. Hero Mascot Liquid Metaball Hover Reveal
const liquidStage = document.querySelector('[data-liquid-reveal]');
const blobGroup = document.getElementById('mascot-blob-group');

if (liquidStage && blobGroup && finePointer && !reducedMotion) {
  const circles = [...blobGroup.querySelectorAll('circle')];
  const mascotBox = liquidStage.querySelector('.hero-mascot');
  const drops = circles.map((_, i) => ({ x: -200, y: -200, r: [110, 88, 70, 56, 44, 34][i] || 34, ease: 0.28 - i * 0.034 }));
  let targetX = -200, targetY = -200, inside = false, blobScale = 0;

  liquidStage.addEventListener('pointerenter', () => { inside = true; liquidStage.classList.add('is-liquid-active'); });
  liquidStage.addEventListener('pointermove', (e) => {
    const rect = (mascotBox || liquidStage).getBoundingClientRect();
    targetX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 600;
    targetY = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 900;
  }, { passive: true });
  liquidStage.addEventListener('pointerleave', () => { inside = false; liquidStage.classList.remove('is-liquid-active'); });

  let wt = 0;
  const animLiquid = () => {
    wt += 0.06;
    blobScale += ((inside ? 1 : 0) - blobScale) * 0.14;
    if (blobScale > 0.01) {
      for (let i = 0; i < drops.length; i++) {
        const d = drops[i];
        const prev = i === 0 ? { x: targetX, y: targetY } : drops[i - 1];
        d.x += (prev.x - d.x) * d.ease;
        d.y += (prev.y - d.y) * d.ease;
        circles[i].setAttribute('cx', (d.x + Math.sin(wt + i * 1.4) * (5 + i * 2)).toFixed(1));
        circles[i].setAttribute('cy', (d.y + Math.cos(wt * 0.85 + i * 1.7) * (5 + i * 2)).toFixed(1));
        circles[i].setAttribute('r', (d.r * blobScale).toFixed(1));
      }
    }
    requestAnimationFrame(animLiquid);
  };
  requestAnimationFrame(animLiquid);
}

// 5. Scroll Telemetry Rail, Parallax Watermarks & Velocity Marquee Skew
const marqueeWrap = document.querySelector('[data-velocity-marquee]');
const parallaxLines = [...document.querySelectorAll('[data-parallax-x]')];
const railPct = document.querySelector('[data-scroll-pct]');
const railBar = document.querySelector('[data-scroll-bar]');
const railDots = [...document.querySelectorAll('[data-rail]')];
const tracked = railDots.map((dot) => ({ dot, el: document.getElementById(dot.dataset.rail) })).filter((s) => s.el);

let lastY = window.scrollY, smoothVel = 0;

function updateScroll() {
  const y = window.scrollY;
  const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const progress = Math.min(1, Math.max(0, y / maxScroll));

  if (railPct) railPct.textContent = `${String(Math.round(progress * 100)).padStart(2, '0')}%`;
  if (railBar) railBar.style.height = `${(progress * 100).toFixed(1)}%`;

  const midY = y + window.innerHeight * 0.35;
  let active = tracked[0];
  for (const s of tracked) if (s.el.offsetTop <= midY) active = s;
  if (active) railDots.forEach((d) => d.classList.toggle('is-active', d === active.dot));

  if (!reducedMotion) {
    for (const line of parallaxLines) {
      const span = parseFloat(line.dataset.parallaxX) || 120;
      line.style.transform = `translate3d(${((progress - 0.5) * span * 3.2).toFixed(1)}px, 0, 0)`;
    }
  }
}

window.addEventListener('scroll', updateScroll, { passive: true });
updateScroll();

if (!reducedMotion && marqueeWrap) {
  const animVel = () => {
    const raw = window.scrollY - lastY; lastY = window.scrollY;
    smoothVel += (raw - smoothVel) * 0.12;
    marqueeWrap.style.transform = `skewX(${Math.max(-6, Math.min(6, smoothVel * 0.12)).toFixed(2)}deg)`;
    requestAnimationFrame(animVel);
  };
  requestAnimationFrame(animVel);
}

// 6. Hero 3D Pixel Globe Burst + Gentle Mascot Parallax
document.querySelectorAll('[data-pulse-3d]').forEach((btn) => btn.addEventListener('click', () => engine?.triggerPulse(1.2)));
document.getElementById('top')?.addEventListener('dblclick', (e) => {
  if (!e.target.closest('a, button')) engine?.triggerPulse(1.2);
});

if (finePointer && !reducedMotion) {
  const stage = document.querySelector('[data-parallax-stage]');
  if (stage) {
    window.addEventListener('pointermove', (e) => {
      stage.style.setProperty('--px', `${((e.clientX / window.innerWidth - 0.5) * 14).toFixed(1)}px`);
      stage.style.setProperty('--py', `${((e.clientY / window.innerHeight - 0.5) * 10).toFixed(1)}px`);
    }, { passive: true });
  }
}

// 7. Safe Progressive Scroll Reveals
const revealNodes = [...document.querySelectorAll('.reveal')];
if (!reducedMotion && 'IntersectionObserver' in window && revealNodes.length) {
  document.documentElement.classList.add('js-anim');
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) { entry.target.classList.add('is-visible'); observer.unobserve(entry.target); }
      });
    },
    { threshold: 0.05, rootMargin: '0px 0px -24px 0px' },
  );
  revealNodes.forEach((el) => observer.observe(el));
} else {
  revealNodes.forEach((el) => el.classList.add('is-visible'));
}
