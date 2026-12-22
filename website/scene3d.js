import * as THREE from './vendor/three.module.min.js';

/**
 * Chromora Refined Multi-Module Three.js Architectural Engine
 * Designed for crystal-clear typography readability (zero confetti clutter over text!)
 * while delivering intricate, high-craft per-module 3D background sculptures:
 *   - MOD.00 (Hero):       Detailed Pixel-Art Earth Globe + 72-Tick CAD Degree Ring + Dual Precision Gyro Gimbals
 *   - MOD.01 (Templates):  3D Cartographic Atlas Grid + 3 Bracketed Blueprint Layers + Vertical Laser Beacons + Pulsing Ripples
 *   - MOD.02 (Filter):     3D Optical Color Spectrometer (8 Segmented Wplace Color Arcs + Precision Caliper Rings + Prism Core)
 *   - MOD.03 (Highlights): 3D Optical Telemetry Reticle (36-Tick Graduation Ring + Triple Gimbal + Sweeping Scan Line)
 *   - MOD.04 (Drafting):   3D Isometric CAD Relief Table + Corner-Bracketed Selection Cage + Sweeping Laser Scan Bar
 *   - MOD.05 (Themes):     3D Architectural 50px Blueprint Cube + 4 Miniature Layered UI Window Slabs on Snap Guide Rails
 *   - MOD.06-07 (Tools/Install/CTA): 3D Chromora Armillary Astrolabe + Geometric Faceted Orbital Arcs
 * Accompanied by delicate far-edge micro-particles (72 edge voxels + 160 soft shimmer motes) and fine CAD contour hairlines.
 */

const PAL = {
  aqua: 0x00b0c8,
  aquaLight: 0x62e6fa,
  lime: 0x5dc412,
  acidLime: 0xc6ff1a,
  mint: 0x26d496,
  peach: 0xff6b42,
  coral: 0xff3b64,
  sky: 0x3b82f6,
  indigo: 0x6c5ce7,
  gold: 0xf4b91a,
  ink: 0x1a191f,
  slate: 0x6e6a78,
  silver: 0xc8c3ba,
  pearl: 0xfffaf2,
};

const WPLACE_HEX = [
  0x2850a8, // Dark Blue
  0x5438c8, // Dark Indigo
  0x6c5ce7, // Indigo
  0x3da0f5, // Blue
  0x9fb4ff, // Light Slate Blue
  0x14e0f0, // Cyan
  0x7ce846, // Light Green
  0xff9668, // Light Peach
];

function buildWarmStudioEnvMap(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0xeae5de);

  const panels = [
    { pos: [0, 10, 0], rot: [Math.PI / 2, 0, 0], scale: [24, 12, 1], color: 0xfffaf0, mult: 2.15 },
    { pos: [10, 2.5, 4], rot: [0, -Math.PI / 2.3, 0], scale: [14, 5, 1], color: 0xffcfb0, mult: 1.8 },
    { pos: [-10, 3, 4], rot: [0, Math.PI / 2.2, 0], scale: [14, 4.5, 1], color: 0x90f2ff, mult: 1.85 },
    { pos: [-3, -6, 8], rot: [-Math.PI / 3.2, 0, 0], scale: [14, 3.6, 1], color: 0xd4ff66, mult: 1.55 },
    { pos: [0, -1.2, 9], rot: [0, Math.PI, 0], scale: [20, 1.4, 1], color: 0x2d2a34, mult: 1.0 },
  ];

  const geo = new THREE.PlaneGeometry(1, 1);
  for (const p of panels) {
    const m = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({ color: new THREE.Color(p.color).multiplyScalar(p.mult), side: THREE.DoubleSide }),
    );
    m.position.set(...p.pos);
    m.rotation.set(...p.rot);
    m.scale.set(...p.scale);
    envScene.add(m);
  }

  const rt = pmrem.fromScene(envScene, 0.04);
  geo.dispose();
  pmrem.dispose();
  return rt;
}

/** Helper: Precision radial CAD graduation tick ring (high architectural detail, 1 draw call!) */
function createTickRing(radius, count, tickLen, color, opacity = 0.52) {
  const pts = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const major = i % 6 === 0;
    const r0 = radius - (major ? tickLen * 1.45 : tickLen * 0.7);
    const r1 = radius + (major ? tickLen * 0.9 : tickLen * 0.35);
    pts.push(Math.cos(a) * r0, Math.sin(a) * r0, 0, Math.cos(a) * r1, Math.sin(a) * r1, 0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity }));
}

/** Helper: Crisp 3D corner-bracket frame (engineered Y2K HUD look!) */
function createCornerBrackets(w, h, len, color, opacity = 0.78) {
  const hw = w / 2, hh = h / 2;
  const pts = [
    -hw, hh, 0, -hw + len, hh, 0,  -hw, hh, 0, -hw, hh - len, 0,
     hw, hh, 0,  hw - len, hh, 0,   hw, hh, 0,  hw, hh - len, 0,
    -hw,-hh, 0, -hw + len,-hh, 0,  -hw,-hh, 0, -hw,-hh + len, 0,
     hw,-hh, 0,  hw - len,-hh, 0,   hw,-hh, 0,  hw,-hh + len, 0,
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity }));
}

function makeSoftDotTexture() {
  const c = document.createElement('canvas');
  c.width = 48; c.height = 48;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(24, 24, 1, 24, 24, 22);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.32, 'rgba(255,255,255,0.75)');
  g.addColorStop(0.68, 'rgba(255,255,255,0.2)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 48, 48);
  // Subtle crisp 4-point Y2K star glint
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillRect(22.5, 7, 3, 34);
  ctx.fillRect(7, 22.5, 34, 3);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/* ==========================================================================
   BALANCED AMBIENT 3D PARTICLE FIELD (LIVELY DEPTH + CLEAN TEXT READABILITY)
   ========================================================================== */
function createEdgeMicroVoxels() {
  // Golden balance: 210 crisp floating 3D pixel cubes across the whole viewport
  // (smaller & airier in the center text lane, richer along flanks & depth!)
  const COUNT = 210;
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.095, 0.095, 0.095),
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.22, metalness: 0.2, clearcoat: 0.85, transparent: true, opacity: 0.72 }),
    COUNT,
  );
  // Harmonious Y2K studio palette (soft metallic silver + brand aqua/lime/peach/sky accents)
  const pal = [PAL.aqua, PAL.acidLime, PAL.silver, PAL.aquaLight, PAL.peach, PAL.sky, PAL.silver, PAL.lime, PAL.indigo, PAL.gold];
  const tc = new THREE.Color();
  const items = [];
  for (let i = 0; i < COUNT; i++) {
    tc.setHex(pal[i % pal.length]);
    mesh.setColorAt(i, tc);
    // 60% framing outer flanks, 40% gracefully distributed across full width
    const isFlank = i % 5 !== 0 && i % 5 !== 2;
    const x = isFlank
      ? (i % 2 === 0 ? -1 : 1) * (3.6 + Math.random() * 6.4)
      : (Math.random() - 0.5) * 14.5;
    const inCenterLane = Math.abs(x) < 3.4;
    items.push({
      x,
      y: (Math.random() - 0.5) * 12,
      z: (inCenterLane ? -4.8 : -2.2) - Math.random() * 6.8,
      scale: (inCenterLane ? 0.52 : 0.68) + Math.random() * (inCenterLane ? 0.42 : 0.72),
      speed: 0.3 + Math.random() * 0.65,
      phase: i * 1.27,
      rot: (Math.random() - 0.5) * 1.4,
    });
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  const d = new THREE.Object3D();

  function update(t, p, pointer, pulse) {
    for (let i = 0; i < COUNT; i++) {
      const it = items[i];
      const yWrap = ((it.y + p * 7.2 * (0.5 + it.scale * 0.35) + Math.sin(t * it.speed + it.phase) * 0.38 + 6.0) % 12) - 6.0;
      d.position.set(it.x + Math.cos(t * 0.36 + it.phase) * 0.28 + pointer.x * 0.34, yWrap, it.z + pulse * 0.65);
      d.rotation.set(t * it.rot + it.phase, t * it.rot * 0.75, it.phase * 0.4);
      d.scale.setScalar(it.scale * (0.88 + Math.sin(t * 1.8 + it.phase) * 0.16 + pulse * 0.18));
      d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  return { mesh, update };
}

function createSubtleShimmerDust(dotTex) {
  // Balanced 340 delicate 4-point Y2K sparkle motes floating across the scene
  const COUNT = 340;
  const pos = new Float32Array(COUNT * 3);
  const col = new Float32Array(COUNT * 3);
  const bx = new Float32Array(COUNT), by = new Float32Array(COUNT), bz = new Float32Array(COUNT), ph = new Float32Array(COUNT);
  const pal = [PAL.aqua, PAL.acidLime, PAL.silver, PAL.peach, PAL.sky, PAL.gold, PAL.slate];
  const tc = new THREE.Color();
  for (let i = 0; i < COUNT; i++) {
    bx[i] = (Math.random() - 0.5) * 21;
    by[i] = (Math.random() - 0.5) * 13;
    bz[i] = -2.2 - Math.random() * 9.0;
    ph[i] = Math.random() * Math.PI * 2;
    pos[i * 3] = bx[i]; pos[i * 3 + 1] = by[i]; pos[i * 3 + 2] = bz[i];
    tc.setHex(pal[i % pal.length]);
    col[i * 3] = tc.r; col[i * 3 + 1] = tc.g; col[i * 3 + 2] = tc.b;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({ size: 0.21, map: dotTex, vertexColors: true, transparent: true, opacity: 0.48, depthWrite: false });
  const points = new THREE.Points(geo, mat);

  function update(t, p, pointer) {
    const arr = geo.attributes.position.array;
    for (let i = 0; i < COUNT; i++) {
      arr[i * 3] = bx[i] + Math.sin(t * 0.3 + ph[i]) * 0.32 + pointer.x * 0.3;
      arr[i * 3 + 1] = ((by[i] + p * 5.2 + Math.cos(t * 0.36 + ph[i]) * 0.24 + 6.5) % 13) - 6.5;
      arr[i * 3 + 2] = bz[i] + Math.sin(t * 0.24 + ph[i]) * 0.25;
    }
    geo.attributes.position.needsUpdate = true;
  }
  return { points, update };
}

function createContourRibbons() {
  const group = new THREE.Group();
  // Clean architectural topographic hairlines (like precision CAD contour drafting!)
  const specs = [
    { yBase: 2.55, zBase: -4.2, amp: 0.55, freq: 0.28, color: 0x45414c, opacity: 0.16 },
    { yBase: 1.2, zBase: -4.5, amp: 0.72, freq: 0.24, color: PAL.aqua, opacity: 0.22 },
    { yBase: -0.15, zBase: -4.4, amp: 0.65, freq: 0.27, color: PAL.lime, opacity: 0.22 },
    { yBase: -1.5, zBase: -4.1, amp: 0.7, freq: 0.23, color: 0x45414c, opacity: 0.15 },
    { yBase: -2.65, zBase: -3.9, amp: 0.52, freq: 0.3, color: PAL.peach, opacity: 0.18 },
  ];
  const POINTS = 80;
  const ribbons = specs.map((spec, idx) => {
    const positions = new Float32Array(POINTS * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    group.add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color: spec.color, transparent: true, opacity: spec.opacity })));
    return { geo, positions, spec, phase: idx * 1.1 };
  });

  function update(t, scrollP, scrollVel, pointer, activeMod) {
    const vb = Math.min(1.4, Math.abs(scrollVel) * 0.02);
    const fMod = 1 + (activeMod % 3) * 0.08;
    for (const r of ribbons) {
      const arr = r.positions, s = r.spec;
      for (let i = 0; i < POINTS; i++) {
        const u = i / (POINTS - 1);
        const x = (u - 0.5) * 28;
        const w1 = Math.sin(x * s.freq * fMod + t * 0.55 + r.phase + scrollP * 5.8) * s.amp;
        const w2 = Math.cos(x * s.freq * 0.48 - t * 0.4 + r.phase) * (s.amp * 0.38);
        const dx = x - pointer.x * 7.2;
        const pull = Math.exp(-(dx * dx) / 16) * (pointer.y * 0.6 + vb * 0.42);
        arr[i * 3] = x;
        arr[i * 3 + 1] = s.yBase + w1 + w2 + pull;
        arr[i * 3 + 2] = s.zBase + Math.sin(u * Math.PI * 2 + t * 0.35 + r.phase) * 0.45;
      }
      r.geo.attributes.position.needsUpdate = true;
    }
  }
  return { group, update };
}

function createCursorTrail() {
  const COUNT = 32;
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.095, 0.095, 0.095),
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.25, roughness: 0.16, clearcoat: 0.9 }),
    COUNT,
  );
  const cols = [PAL.acidLime, PAL.aqua, PAL.peach, PAL.sky, PAL.gold];
  const tc = new THREE.Color();
  const pts = [];
  for (let i = 0; i < COUNT; i++) {
    tc.setHex(cols[i % cols.length]);
    mesh.setColorAt(i, tc);
    pts.push({ pos: new THREE.Vector3(99, 99, 0), vel: new THREE.Vector3(), rot: new THREE.Euler(i, i, 0), life: 0 });
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  let idx = 0, lx = 0, ly = 0;
  const d = new THREE.Object3D();

  return {
    mesh,
    spawn(wx, wy) {
      if (Math.hypot(wx - lx, wy - ly) < 0.25) return;
      lx = wx; ly = wy;
      const p = pts[idx]; idx = (idx + 1) % COUNT;
      p.pos.set(wx, wy, 2.0);
      p.vel.set((Math.random() - 0.5) * 0.75, 0.35 + Math.random() * 0.55, (Math.random() - 0.5) * 0.4);
      p.life = 0.65;
    },
    update(dt) {
      for (let i = 0; i < COUNT; i++) {
        const p = pts[i];
        if (p.life > 0) {
          p.life = Math.max(0, p.life - dt);
          p.pos.addScaledVector(p.vel, dt);
          p.vel.multiplyScalar(0.95);
          p.rot.x += dt * 3.5; p.rot.y += dt * 3;
          d.position.copy(p.pos); d.rotation.copy(p.rot);
          d.scale.setScalar(Math.max(0.001, Math.sin((p.life / 0.65) * Math.PI)));
        } else {
          d.position.set(99, 99, -20); d.scale.setScalar(0.001);
        }
        d.updateMatrix();
        mesh.setMatrixAt(i, d.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

/* ==========================================================================
   MOD.00 (HERO): ULTRA-DETAILED PIXEL-ART EARTH GLOBE + 72-TICK CAD GIMBALS
   ========================================================================== */
function createMod0HeroGlobe() {
  const group = new THREE.Group();
  const globeRig = new THREE.Group();
  group.add(globeRig);

  const R = 1.82;
  const oceanCore = new THREE.Mesh(
    new THREE.SphereGeometry(R * 0.92, 56, 40),
    new THREE.MeshPhysicalMaterial({
      color: 0x62e0f6,
      metalness: 0.24,
      roughness: 0.09,
      transmission: 0.38,
      thickness: 1.35,
      iridescence: 0.9,
      clearcoat: 1.0,
      envMapIntensity: 1.35,
    }),
  );
  globeRig.add(oceanCore);

  // Fine architectural latitude & longitude wire cage
  const wireMat = new THREE.MeshStandardMaterial({ color: 0x24222b, metalness: 0.72, roughness: 0.24, transparent: true, opacity: 0.32 });
  for (let i = 0; i < 10; i++) {
    const mer = new THREE.Mesh(new THREE.TorusGeometry(R * 0.995, 0.007, 8, 96), wireMat);
    mer.rotation.y = (i * Math.PI) / 10;
    globeRig.add(mer);
  }
  for (const latY of [-1.35, -0.9, -0.45, 0, 0.45, 0.9, 1.35]) {
    const r = Math.sqrt(Math.max(0.1, R * R - latY * latY)) * 0.995;
    const eq = new THREE.Mesh(new THREE.TorusGeometry(r, latY === 0 ? 0.011 : 0.007, 8, 96), wireMat);
    eq.rotation.x = Math.PI / 2;
    eq.position.y = latY;
    globeRig.add(eq);
  }

  // Tightly sculpted high-resolution 640-voxel continent & coastal shelf relief
  const voxelSpecs = [];
  const latBands = 25;
  for (let b = 1; b < latBands; b++) {
    const phi = (b / latBands) * Math.PI;
    const y = Math.cos(phi), ringR = Math.sin(phi);
    const cols = Math.max(10, Math.round(ringR * 44));
    for (let c = 0; c < cols; c++) {
      const theta = (c / cols) * Math.PI * 2;
      const nx = ringR * Math.cos(theta), ny = y, nz = ringR * Math.sin(theta);
      const land =
        Math.sin(nx * 2.65 + 0.5) * Math.cos(ny * 2.25 - 0.3) +
        Math.sin(nz * 2.9 - nx * 1.45) * 0.68 +
        Math.cos(ny * 4.1 + theta * 2.0) * 0.24;

      let hex = null, elev = 1.0;
      if (Math.abs(ny) > 0.88) { hex = PAL.pearl; elev = 1.015; }
      else if (land > 0.32) {
        const h = Math.abs(Math.sin(b * 12.9898 + c * 78.233) * 43758.5453) % 1;
        if (land > 0.88 && h > 0.52) { hex = h > 0.8 ? PAL.coral : h > 0.66 ? PAL.gold : PAL.peach; elev = 1.11; }
        else if (h > 0.84) { hex = h > 0.92 ? PAL.acidLime : PAL.sky; elev = 1.07; }
        else { hex = land > 0.64 ? PAL.lime : PAL.mint; elev = 1.036; }
      } else if (land > 0.14 && (b + c) % 2 === 0) {
        hex = PAL.aquaLight; elev = 0.996;
      }
      if (hex !== null) voxelSpecs.push({ dir: new THREE.Vector3(nx, ny, nz).normalize(), hex, elev, phase: b * 0.38 + c * 0.26 });
    }
  }

  const instanced = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.128, 0.128, 0.105),
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.16, metalness: 0.14, clearcoat: 0.95, envMapIntensity: 0.82 }),
    voxelSpecs.length,
  );
  const tc = new THREE.Color();
  voxelSpecs.forEach((v, i) => { tc.setHex(v.hex); instanced.setColorAt(i, tc); });
  if (instanced.instanceColor) instanced.instanceColor.needsUpdate = true;
  globeRig.add(instanced);

  // Precision CAD gyro gimbals + 72-tick degree graduation ring + orbital node markers
  const ringA = new THREE.Group();
  ringA.add(new THREE.Mesh(
    new THREE.TorusGeometry(2.68, 0.028, 16, 144),
    new THREE.MeshStandardMaterial({ color: PAL.ink, metalness: 0.85, roughness: 0.18 }),
  ));
  ringA.add(createTickRing(2.86, 72, 0.085, PAL.ink, 0.42));
  // 4 precision metallic node beacons seated on ringA
  const nodeGeo = new THREE.OctahedronGeometry(0.085, 0);
  const nodeMat = new THREE.MeshStandardMaterial({ color: PAL.acidLime, metalness: 0.4, roughness: 0.2 });
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const nd = new THREE.Mesh(nodeGeo, nodeMat);
    nd.position.set(Math.cos(a) * 2.68, Math.sin(a) * 2.68, 0);
    ringA.add(nd);
  }
  ringA.rotation.set(Math.PI * 0.37, 0.24, 0.14);
  globeRig.add(ringA);

  const ringB = new THREE.Group();
  ringB.add(new THREE.Mesh(
    new THREE.TorusGeometry(3.08, 0.018, 12, 144),
    new THREE.MeshStandardMaterial({ color: PAL.aqua, metalness: 0.45, roughness: 0.2 }),
  ));
  ringB.add(createTickRing(3.18, 48, 0.06, PAL.aqua, 0.45));
  ringB.rotation.set(-Math.PI * 0.34, 0.42, -0.26);
  globeRig.add(ringB);

  const dummy = new THREE.Object3D();
  const origin = new THREE.Vector3(0, 0, 0);

  function update(t, w, explodeAmt, pointer, isNarrow) {
    group.visible = w > 0.01;
    if (!group.visible) return;
    const easeS = 0.25 + w * 0.75;
    globeRig.position.set((isNarrow ? 0.55 : 2.55) + pointer.x * 0.35, (isNarrow ? -1.45 : 0.08) + Math.sin(t * 0.8) * 0.09 + pointer.y * 0.18, (1 - w) * -7.5);
    globeRig.scale.setScalar((isNarrow ? 0.64 : 1.0) * easeS);
    globeRig.rotation.y = t * 0.22 + pointer.x * 0.4;
    globeRig.rotation.x = 0.22 + Math.sin(t * 0.32) * 0.08 - pointer.y * 0.18;

    for (let i = 0; i < voxelSpecs.length; i++) {
      const v = voxelSpecs[i];
      const breathe = Math.sin(t * 1.6 + v.phase) * 0.022;
      const rad = R * v.elev + breathe + explodeAmt * (0.95 + (i % 5) * 0.2);
      const twist = explodeAmt * (1.1 + (i % 4) * 0.3);
      const ct = Math.cos(twist), st = Math.sin(twist);
      const rx = v.dir.x * ct - v.dir.z * st;
      const rz = v.dir.x * st + v.dir.z * ct;
      const ry = v.dir.y * (1 - explodeAmt * 0.35);
      dummy.position.set(rx * rad, ry * rad, rz * rad);
      dummy.lookAt(origin);
      if (explodeAmt > 0.02) dummy.rotateZ(t * 1.4 + v.phase);
      dummy.scale.setScalar(1.0 + explodeAmt * 0.18);
      dummy.updateMatrix();
      instanced.setMatrixAt(i, dummy.matrix);
    }
    instanced.instanceMatrix.needsUpdate = true;
    oceanCore.rotation.y = t * 0.18;
    ringA.rotation.z = t * 0.28;
    ringB.rotation.z = -t * 0.38;
  }

  return { group, update };
}

/* ==========================================================================
   MOD.01 (TEMPLATES): 3D ARCHITECTURAL CARTOGRAPHIC ATLAS + LASER BEACONS
   ========================================================================== */
function createMod1TemplatesWorld() {
  const group = new THREE.Group();
  const rig = new THREE.Group();
  group.add(rig);

  // Fine high-density 24x24 cartographic drafting plate + compass rose ring
  const grid = new THREE.GridHelper(11.5, 24, PAL.aqua, 0x9c968c);
  grid.material.transparent = true;
  grid.material.opacity = 0.34;
  grid.position.y = -1.75;
  rig.add(grid);

  const compassRing = createTickRing(3.9, 60, 0.12, PAL.ink, 0.28);
  compassRing.rotation.x = Math.PI / 2;
  compassRing.position.y = -1.72;
  rig.add(compassRing);

  // 3 stacked architectural pixel-art blueprint layers with corner brackets, vertical projection rails & animated map ripples
  const layers = [];
  const ripples = [];
  const layerConfigs = [
    { ox: -1.7, oz: -0.9, y: -0.75, col: PAL.aqua, w: 2.35 },
    { ox: 0.1, oz: 0.25, y: 0.25, col: PAL.acidLime, w: 2.65 },
    { ox: 1.75, oz: 1.1, y: 1.25, col: PAL.peach, w: 2.2 },
  ];

  const tileTotal = 192;
  const tileMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.21, 0.045, 0.21),
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.2, metalness: 0.15, clearcoat: 0.9 }),
    tileTotal,
  );
  const tc = new THREE.Color();
  const tileSpecs = [];
  let ti = 0;

  layerConfigs.forEach((cfg, L) => {
    const lg = new THREE.Group();
    lg.position.set(cfg.ox, cfg.y, cfg.oz);

    // Translucent frosted blueprint plane + crisp wireframe + corner brackets
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(cfg.w, cfg.w),
      new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.24, roughness: 0.2, side: THREE.DoubleSide }),
    );
    plate.rotation.x = -Math.PI / 2;
    lg.add(plate);

    const brackets = createCornerBrackets(cfg.w + 0.18, cfg.w + 0.18, 0.36, cfg.col, 0.85);
    brackets.rotation.x = -Math.PI / 2;
    lg.add(brackets);

    const border = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(cfg.w, 0.04, cfg.w)),
      new THREE.LineBasicMaterial({ color: cfg.col, transparent: true, opacity: 0.6 }),
    );
    lg.add(border);
    rig.add(lg);
    layers.push({ lg, baseY: cfg.y, L });

    // Vertical laser projection anchor line dropping from layer corner down to map grid
    const dropH = cfg.y + 1.75;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, dropH, 8),
      new THREE.MeshBasicMaterial({ color: cfg.col, transparent: true, opacity: 0.6 }),
    );
    beam.position.set(cfg.ox - cfg.w / 2, -1.75 + dropH / 2, cfg.oz - cfg.w / 2);
    rig.add(beam);

    // Expanding circular coordinate pin ripple on the map floor
    const ripple = new THREE.Mesh(
      new THREE.RingGeometry(0.2, 0.26, 36),
      new THREE.MeshBasicMaterial({ color: cfg.col, transparent: true, opacity: 0.65, side: THREE.DoubleSide }),
    );
    ripple.rotation.x = -Math.PI / 2;
    ripple.position.set(cfg.ox - cfg.w / 2, -1.72, cfg.oz - cfg.w / 2);
    rig.add(ripple);
    ripples.push({ mesh: ripple, phase: L * 2.1 });

    // Clean inner mosaic pixels
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const active = Math.hypot(r - 3.5, c - 3.5) < (L === 1 ? 3.1 : 3.4) && ((r * 3 + c + L) % 4 !== 0);
        tc.setHex(WPLACE_HEX[(r + c + L * 2) % WPLACE_HEX.length]);
        tileMesh.setColorAt(ti, tc);
        tileSpecs.push({ cfg, r, c, active, L, phase: r * 0.3 + c * 0.25 + L });
        ti++;
      }
    }
  });
  if (tileMesh.instanceColor) tileMesh.instanceColor.needsUpdate = true;
  rig.add(tileMesh);

  const dummy = new THREE.Object3D();

  function update(t, w, pulse, pointer, isNarrow) {
    group.visible = w > 0.01;
    if (!group.visible) return;
    rig.position.set((isNarrow ? 0 : 2.3) + pointer.x * 0.4, -0.1 + pointer.y * 0.2, -3.2 - (1 - w) * 6.5);
    rig.rotation.set(0.56 + pointer.y * 0.07, -0.44 + Math.sin(t * 0.22) * 0.18 + pointer.x * 0.16, 0.04);
    rig.scale.setScalar((isNarrow ? 0.56 : 0.92) * (0.35 + w * 0.65));

    compassRing.rotation.z = t * 0.14;
    layers.forEach((l) => {
      l.lg.position.y = l.baseY + Math.sin(t * 1.15 + l.L * 1.4) * 0.1 + pulse * (l.L + 1) * 0.24;
    });
    ripples.forEach((rp) => {
      const cyc = (t * 0.75 + rp.phase) % 1;
      rp.mesh.scale.setScalar(0.5 + cyc * 2.4);
      rp.mesh.material.opacity = (1 - cyc) * 0.65;
    });

    for (let i = 0; i < tileSpecs.length; i++) {
      const it = tileSpecs[i];
      if (!it.active) {
        dummy.scale.setScalar(0.001); dummy.position.set(0, -99, 0);
      } else {
        const ly = layers[it.L].lg.position.y;
        const step = (it.cfg.w - 0.35) / 8;
        dummy.position.set(it.cfg.ox + (it.c - 3.5) * step, ly + 0.055, it.cfg.oz + (it.r - 3.5) * step);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(1.0);
      }
      dummy.updateMatrix();
      tileMesh.setMatrixAt(i, dummy.matrix);
    }
    tileMesh.instanceMatrix.needsUpdate = true;
  }

  return { group, update };
}

/* ==========================================================================
   MOD.02 (COLOR FILTER): 3D OPTICAL COLOR SPECTROMETER (8 PRECISION ARCS)
   ========================================================================== */
function createMod2ChromaticWorld() {
  const group = new THREE.Group();
  const rig = new THREE.Group();
  group.add(rig);

  // Faceted crystal optical prism core
  const prism = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.88, 0),
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.06, metalness: 0.32, transmission: 0.48, iridescence: 1.0, clearcoat: 1.0 }),
  );
  const prismWire = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.OctahedronGeometry(1.04, 0)),
    new THREE.LineBasicMaterial({ color: PAL.ink, transparent: true, opacity: 0.4 }),
  );
  rig.add(prism, prismWire);

  // Precision brushed-gunmetal outer caliper dial + 72 radial graduation ticks
  const outerDial = new THREE.Mesh(
    new THREE.TorusGeometry(3.45, 0.022, 12, 144),
    new THREE.MeshStandardMaterial({ color: PAL.ink, metalness: 0.82, roughness: 0.2 }),
  );
  const tickDial = createTickRing(3.62, 72, 0.09, PAL.ink, 0.36);
  const innerTrack = new THREE.Mesh(
    new THREE.TorusGeometry(1.52, 0.015, 10, 96),
    new THREE.MeshStandardMaterial({ color: PAL.aqua, metalness: 0.5, roughness: 0.25 }),
  );
  rig.add(outerDial, tickDial, innerTrack);

  // 8 precision segmented color arcs (one per Wplace color — engineered optical dial!)
  const arcs = WPLACE_HEX.map((hex, i) => {
    const segGroup = new THREE.Group();
    const arcLen = (Math.PI * 2) / 8 - 0.14;
    const radius = 1.95 + (i % 3) * 0.42;
    const arcMesh = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.095, 14, 42, arcLen),
      new THREE.MeshPhysicalMaterial({ color: hex, roughness: 0.16, metalness: 0.14, clearcoat: 0.95 }),
    );
    arcMesh.rotation.z = (i * Math.PI * 2) / 8;
    // Delicate outer bracket wire paired with each color arc
    const arcRim = new THREE.Mesh(
      new THREE.TorusGeometry(radius + 0.16, 0.012, 8, 36, arcLen),
      new THREE.MeshBasicMaterial({ color: PAL.ink, transparent: true, opacity: 0.35 }),
    );
    arcRim.rotation.z = (i * Math.PI * 2) / 8;
    segGroup.add(arcMesh, arcRim);
    rig.add(segGroup);
    return { g: segGroup, i, baseZ: (i - 3.5) * 0.14, speed: (i % 2 === 0 ? 1 : -1) * (0.18 + (i % 3) * 0.07) };
  });

  function update(t, w, pulse, pointer, isNarrow) {
    group.visible = w > 0.01;
    if (!group.visible) return;
    rig.position.set((isNarrow ? 0 : 2.9) + pointer.x * 0.4, 0.35 + pointer.y * 0.22, -3.1 - (1 - w) * 6.5);
    rig.rotation.set(0.35 + pointer.y * 0.12, -0.32 + pointer.x * 0.22, Math.sin(t * 0.28) * 0.08);
    rig.scale.setScalar((isNarrow ? 0.56 : 0.92) * (0.35 + w * 0.65));

    prism.rotation.set(t * 0.5, t * 0.72, 0);
    prismWire.rotation.set(-t * 0.3, -t * 0.45, 0);
    tickDial.rotation.z = -t * 0.12;

    for (const a of arcs) {
      a.g.rotation.z = t * a.speed;
      a.g.position.z = a.baseZ * (1 + Math.sin(t * 1.1 + a.i) * 0.4 + pulse * 1.8);
      const radialS = 1 + Math.sin(t * 1.3 + a.i * 0.8) * 0.04 + pulse * 0.16;
      a.g.scale.setScalar(radialS);
    }
  }

  return { group, update };
}

/* ==========================================================================
   MOD.03 (PIXEL HIGHLIGHTS): 3D OPTICAL TELEMETRY RETICLE & LASER SCANNER
   ========================================================================== */
function createMod3HighlightRadar() {
  const group = new THREE.Group();
  const rig = new THREE.Group();
  group.add(rig);

  // Outer 60-tick precision telemetry dial + corner brackets
  const outerTicks = createTickRing(3.15, 60, 0.11, PAL.ink, 0.38);
  const hudBrackets = createCornerBrackets(5.6, 5.6, 0.65, PAL.aqua, 0.55);
  rig.add(outerTicks, hudBrackets);

  // Triple beveled gimbal target rings (Cyan -> Gold -> Coral, matching real Chromora!)
  const ringCyan = new THREE.Mesh(
    new THREE.TorusGeometry(2.65, 0.036, 12, 120),
    new THREE.MeshStandardMaterial({ color: PAL.aqua, metalness: 0.45, roughness: 0.2 }),
  );
  const ringGold = new THREE.Mesh(
    new THREE.TorusGeometry(2.05, 0.04, 12, 120),
    new THREE.MeshStandardMaterial({ color: PAL.gold, metalness: 0.5, roughness: 0.2 }),
  );
  const ringCoral = new THREE.Mesh(
    new THREE.TorusGeometry(1.42, 0.04, 12, 120),
    new THREE.MeshStandardMaterial({ color: PAL.coral, metalness: 0.45, roughness: 0.2 }),
  );
  rig.add(ringCyan, ringGold, ringCoral);

  // Sweeping holographic radar beam wedge + fine crosshair axis
  const sweepGroup = new THREE.Group();
  const wedge = new THREE.Mesh(
    new THREE.RingGeometry(0.35, 2.6, 32, 1, 0, Math.PI * 0.28),
    new THREE.MeshBasicMaterial({ color: PAL.aquaLight, transparent: true, opacity: 0.2, side: THREE.DoubleSide }),
  );
  const beamNeedle = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.02, 0.02),
    new THREE.MeshBasicMaterial({ color: PAL.acidLime }),
  );
  beamNeedle.position.x = 1.3;
  sweepGroup.add(wedge, beamNeedle);
  rig.add(sweepGroup);

  const axisMat = new THREE.MeshBasicMaterial({ color: PAL.ink, transparent: true, opacity: 0.28 });
  rig.add(new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.016, 0.016), axisMat));
  rig.add(new THREE.Mesh(new THREE.BoxGeometry(0.016, 6.4, 0.016), axisMat));

  // 4 tidy orbital 3x3 cross markers seated at the cardinal gimbal quadrants (zero random clutter!)
  const markers = [];
  const subOff = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
  const cGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
  for (let i = 0; i < 4; i++) {
    const mg = new THREE.Group();
    subOff.forEach(([sx, sy], k) => {
      const m = new THREE.Mesh(cGeo, new THREE.MeshPhysicalMaterial({ color: k === 0 ? PAL.acidLime : PAL.aqua, roughness: 0.18, clearcoat: 0.9 }));
      m.position.set(sx * 0.17, sy * 0.17, 0);
      mg.add(m);
    });
    rig.add(mg);
    markers.push({ mg, baseAngle: (i * Math.PI) / 2 + Math.PI / 4 });
  }

  function update(t, w, pulse, pointer, isNarrow) {
    group.visible = w > 0.01;
    if (!group.visible) return;
    // Frame cleanly on right side so left text column stays 100% razor-sharp!
    rig.position.set((isNarrow ? 0 : 3.4) + pointer.x * 0.35, 0.15 + pointer.y * 0.2, -3.5 - (1 - w) * 6.5);
    rig.scale.setScalar((isNarrow ? 0.52 : 0.88) * (0.35 + w * 0.65));

    outerTicks.rotation.z = -t * 0.1;
    sweepGroup.rotation.z = -t * 1.1;
    ringCyan.rotation.set(Math.sin(t * 0.4) * 0.42, t * 0.28 + pointer.x * 0.3, 0);
    ringGold.rotation.set(t * 0.34, Math.cos(t * 0.45) * 0.48, -t * 0.22);
    ringCoral.rotation.set(-t * 0.42, t * 0.24, Math.sin(t * 0.55) * 0.4);

    markers.forEach((mk, idx) => {
      const a = mk.baseAngle + t * 0.25;
      const rad = 2.92 + pulse * 0.55;
      mk.mg.position.set(Math.cos(a) * rad, Math.sin(a) * rad, Math.sin(t + idx) * 0.35);
      mk.mg.rotation.set(t * 0.4, t * 0.6, 0);
    });
  }

  return { group, update };
}

/* ==========================================================================
   MOD.04 (AREA DRAFTING): 3D ISOMETRIC CAD RELIEF TABLE + LASER SELECTION CAGE
   ========================================================================== */
function createMod4DraftWave() {
  const group = new THREE.Group();
  const rig = new THREE.Group();
  group.add(rig);

  // Precision CAD base drafting table frame with ticks
  const basePlate = new THREE.GridHelper(6.6, 16, PAL.ink, 0xa8a298);
  basePlate.material.transparent = true;
  basePlate.material.opacity = 0.34;
  basePlate.position.y = -0.25;
  rig.add(basePlate);

  const outerBrackets = createCornerBrackets(6.9, 6.9, 0.65, PAL.ink, 0.45);
  outerBrackets.rotation.x = Math.PI / 2;
  outerBrackets.position.y = -0.24;
  rig.add(outerBrackets);

  // 14x14 refined isometric pixel columns (smooth architectural palette!)
  const N = 14;
  const TOTAL = N * N;
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.28, 0.24, 0.28),
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.22, metalness: 0.14, clearcoat: 0.85 }),
    TOTAL,
  );
  const tc = new THREE.Color();
  const tablePal = [0xd4cfc6, 0x9fd9eb, 0x70c7e8, 0x8de058, 0xb2b8d8];
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      tc.setHex(tablePal[(r + c) % tablePal.length]);
      mesh.setColorAt(r * N + c, tc);
    }
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  rig.add(mesh);

  // Precision 3D glowing CAD selection marquee cage (corner brackets + sweeping scan line!)
  const cageGroup = new THREE.Group();
  const cageEdges = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(2.3, 0.55, 2.3)),
    new THREE.LineBasicMaterial({ color: PAL.aqua }),
  );
  const cageTop = createCornerBrackets(2.45, 2.45, 0.45, PAL.acidLime, 0.95);
  cageTop.rotation.x = Math.PI / 2;
  cageTop.position.y = 0.32;
  const scanBar = new THREE.Mesh(
    new THREE.BoxGeometry(2.26, 0.03, 0.05),
    new THREE.MeshBasicMaterial({ color: PAL.acidLime }),
  );
  scanBar.position.y = 0.3;
  cageGroup.add(cageEdges, cageTop, scanBar);
  rig.add(cageGroup);

  const dummy = new THREE.Object3D();

  function update(t, w, pulse, pointer, isNarrow) {
    group.visible = w > 0.01;
    if (!group.visible) return;
    // Frame neatly on the left/lower side behind SIM.04 so right-column text stays super clean!
    rig.position.set((isNarrow ? 0 : -2.6) + pointer.x * 0.38, -0.35 + pointer.y * 0.2, -3.4 - (1 - w) * 6.5);
    rig.rotation.set(0.65, 0.6 + Math.sin(t * 0.22) * 0.14 + pointer.x * 0.15, -0.05);
    rig.scale.setScalar((isNarrow ? 0.52 : 0.9) * (0.35 + w * 0.65));

    const sweepX = Math.sin(t * 0.72) * 1.25;
    const sweepZ = Math.cos(t * 0.58) * 1.25;
    cageGroup.position.set(sweepX, 0.65 + pulse * 0.35, sweepZ);
    scanBar.position.z = Math.sin(t * 3.0) * 1.05;

    let idx = 0;
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const x = (c - (N - 1) / 2) * 0.38;
        const z = (r - (N - 1) / 2) * 0.38;
        const inBox = Math.abs(x - sweepX) < 1.15 && Math.abs(z - sweepZ) < 1.15;
        const wave = Math.sin(x * 0.95 + t * 1.8) * Math.cos(z * 0.95 - t * 1.3) * 0.18;
        const boost = inBox ? 0.52 + pulse * 0.5 : 0;
        const hScale = Math.max(0.4, 1 + wave * 1.2 + boost * 2.0);
        dummy.position.set(x, wave + boost * 0.4, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, hScale, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(idx++, dummy.matrix);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  return { group, update };
}

/* ==========================================================================
   MOD.05 (THEMES & 50PX GRID): 3D ARCHITECTURAL WINDOW STUDIO & SNAP RAILS
   ========================================================================== */
function createMod5ThemeLattice() {
  const group = new THREE.Group();
  const rig = new THREE.Group();
  group.add(rig);

  // Multi-plane 3D 50px CAD snap studio cube (floor + back wall + crisp corner brackets)
  const floorGrid = new THREE.GridHelper(6.6, 14, PAL.aqua, PAL.aqua);
  floorGrid.material.transparent = true; floorGrid.material.opacity = 0.28;
  floorGrid.position.y = -2.1;
  rig.add(floorGrid);

  const backGrid = new THREE.GridHelper(6.6, 14, PAL.aqua, PAL.silver);
  backGrid.material.transparent = true; backGrid.material.opacity = 0.22;
  backGrid.rotation.x = Math.PI / 2;
  backGrid.position.z = -1.6;
  rig.add(backGrid);

  const cubeFrame = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(6.2, 4.2, 3.2)),
    new THREE.LineBasicMaterial({ color: PAL.ink, transparent: true, opacity: 0.25 }),
  );
  rig.add(cubeFrame);

  // 4 detailed 3D UI Window Slabs (each with miniature title bar strip + header accent + frosted border!)
  const themeCards = [
    { pos: [-1.55, 0.95, 0.45], size: [2.05, 1.35, 0.06], body: 0xcbeeff, bar: 0x8ed4fa, edge: PAL.aqua, opacity: 0.72 },
    { pos: [1.35, 0.85, -0.25], size: [1.85, 1.25, 0.06], body: 0xf8f6f2, bar: 0xe3dfd8, edge: PAL.ink, opacity: 0.92 },
    { pos: [-1.2, -0.85, -0.45], size: [1.85, 1.2, 0.06], body: 0x162235, bar: 0x243652, edge: PAL.aquaLight, opacity: 0.92 },
    { pos: [1.4, -0.78, 0.65], size: [2.0, 1.3, 0.06], body: 0x82e4fc, bar: 0xa4ec58, edge: PAL.acidLime, opacity: 0.82 },
  ].map((spec, idx) => {
    const g = new THREE.Group();
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(...spec.size),
      new THREE.MeshPhysicalMaterial({ color: spec.body, roughness: 0.16, metalness: 0.18, clearcoat: 1.0, transparent: true, opacity: spec.opacity }),
    );
    const titleBar = new THREE.Mesh(
      new THREE.BoxGeometry(spec.size[0] - 0.12, 0.22, 0.08),
      new THREE.MeshStandardMaterial({ color: spec.bar, roughness: 0.25, metalness: 0.2 }),
    );
    titleBar.position.set(0, spec.size[1] / 2 - 0.17, 0.01);

    const border = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(...spec.size)),
      new THREE.LineBasicMaterial({ color: spec.edge }),
    );
    const brackets = createCornerBrackets(spec.size[0] + 0.16, spec.size[1] + 0.16, 0.22, spec.edge, 0.75);
    g.add(slab, titleBar, border, brackets);
    g.position.set(...spec.pos);
    rig.add(g);
    return { g, base: spec.pos, phase: idx * 1.55 };
  });

  function update(t, w, pulse, pointer, isNarrow) {
    group.visible = w > 0.01;
    if (!group.visible) return;
    rig.position.set((isNarrow ? 0 : 2.9) + pointer.x * 0.35, 0.2 + pointer.y * 0.2, -3.4 - (1 - w) * 6.5);
    rig.rotation.set(0.22 + pointer.y * 0.08, -0.36 + Math.sin(t * 0.24) * 0.16 + pointer.x * 0.16, 0);
    rig.scale.setScalar((isNarrow ? 0.56 : 0.92) * (0.35 + w * 0.65));

    for (const c of themeCards) {
      // Smooth eased 50px grid step snapping!
      const raw = Math.sin(t * 1.05 + c.phase);
      const stepped = Math.round(raw * 3) / 3;
      const smoothSnap = raw * 0.25 + stepped * 0.75;
      c.g.position.x = c.base[0] + smoothSnap * 0.26 * (1 + pulse * 0.8);
      c.g.position.y = c.base[1] + Math.cos(t * 0.8 + c.phase) * 0.14;
      c.g.rotation.y = Math.sin(t * 0.5 + c.phase) * 0.1;
    }
  }

  return { group, update };
}

/* ==========================================================================
   MOD.06-07 (TOOLS / INSTALL / CLOSING): CHROMORA PRECISION ASTROLABE
   ========================================================================== */
function createMod6Astrolabe() {
  const group = new THREE.Group();
  const rig = new THREE.Group();
  group.add(rig);

  // Central luminous iridescent orb + wireframe geodesics
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.92, 42, 32),
    new THREE.MeshPhysicalMaterial({ color: 0x62e2f8, metalness: 0.3, roughness: 0.1, transmission: 0.35, iridescence: 0.95, clearcoat: 1.0 }),
  );
  const geoCage = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1.16, 1)),
    new THREE.LineBasicMaterial({ color: PAL.ink, transparent: true, opacity: 0.32 }),
  );
  rig.add(core, geoCage);

  // Three interlocking architectural armillary rings with radial degree ticks
  const arm1 = new THREE.Group();
  arm1.add(new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.024, 12, 128), new THREE.MeshStandardMaterial({ color: PAL.ink, metalness: 0.85, roughness: 0.18 })));
  arm1.add(createTickRing(2.5, 60, 0.08, PAL.ink, 0.4));
  arm1.rotation.set(Math.PI * 0.38, 0.2, 0.1);

  const arm2 = new THREE.Group();
  arm2.add(new THREE.Mesh(new THREE.TorusGeometry(2.95, 0.02, 12, 128), new THREE.MeshStandardMaterial({ color: PAL.aqua, metalness: 0.48, roughness: 0.2 })));
  arm2.add(createTickRing(3.08, 48, 0.07, PAL.aqua, 0.45));
  arm2.rotation.set(-Math.PI * 0.32, 0.45, -0.2);

  const arm3 = new THREE.Group();
  arm3.add(new THREE.Mesh(new THREE.TorusGeometry(3.55, 0.016, 10, 128), new THREE.MeshStandardMaterial({ color: PAL.acidLime, metalness: 0.4, roughness: 0.22 })));
  arm3.rotation.set(Math.PI * 0.5, -0.3, 0.4);

  rig.add(arm1, arm2, arm3);

  // 72 crisp geometric orbital voxel beacons seated strictly along the 3 mathematical armillary rings!
  const COUNT = 72;
  const mesh = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.085, 0),
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.15, metalness: 0.22, clearcoat: 0.95 }),
    COUNT,
  );
  const tc = new THREE.Color();
  for (let i = 0; i < COUNT; i++) {
    tc.setHex(WPLACE_HEX[i % WPLACE_HEX.length]);
    mesh.setColorAt(i, tc);
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  rig.add(mesh);

  const dummy = new THREE.Object3D();

  function update(t, w, pulse, pointer, isNarrow) {
    group.visible = w > 0.01;
    if (!group.visible) return;
    rig.position.set((isNarrow ? 0 : 2.7) + pointer.x * 0.38, 0.15 + pointer.y * 0.2, -3.5 - (1 - w) * 7.0);
    rig.rotation.set(0.32 + pointer.y * 0.1, t * 0.1 + pointer.x * 0.18, 0.08);
    rig.scale.setScalar((isNarrow ? 0.56 : 0.92) * (0.35 + w * 0.65));

    core.rotation.y = t * 0.25;
    geoCage.rotation.set(t * 0.18, -t * 0.28, 0);
    arm1.rotation.z = t * 0.25;
    arm2.rotation.z = -t * 0.32;
    arm3.rotation.z = t * 0.2;

    for (let i = 0; i < COUNT; i++) {
      const band = i % 3;
      const rad = (band === 0 ? 2.35 : band === 1 ? 2.95 : 3.55) * (1 + pulse * 0.16);
      const a = (i / (COUNT / 3)) * Math.PI * 2 + t * (band === 1 ? -0.35 : 0.28);
      const tilt = band === 0 ? 0.65 : band === 1 ? -0.58 : 0.15;
      const x = Math.cos(a) * rad;
      const y = Math.sin(a) * rad * Math.sin(tilt);
      const z = Math.sin(a) * rad * Math.cos(tilt);
      dummy.position.set(x, y, z);
      dummy.rotation.set(t + i, a, 0);
      dummy.scale.setScalar(0.85 + Math.sin(t * 2 + i) * 0.2);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  return { group, update };
}

/* ==========================================================================
   MAIN CONTROLLER — SMOOTH PER-MODULE 3D CROSS-FADE ORCHESTRATOR
   ========================================================================== */
export function initY2KScene(canvas) {
  if (!canvas) return null;

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reducedMotion = reducedMotionQuery.matches;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    document.documentElement.dataset.webgl = 'fallback';
    return null;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const envRT = buildWarmStudioEnvMap(renderer);
  const dotTex = makeSoftDotTexture();
  const scene = new THREE.Scene();
  scene.environment = envRT.texture;

  scene.add(new THREE.HemisphereLight(0xfffaf2, 0x867e75, 0.66));
  const key = new THREE.DirectionalLight(0xfff7ea, 1.42);
  key.position.set(5.5, 9.5, 5.5);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xaeeaff, 0.62);
  fill.position.set(-6, 4, -3);
  scene.add(fill);

  const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 100);
  camera.position.set(0, 0.15, 10.6);

  // Restrained, text-friendly edge atmosphere + CAD contour hairlines
  const ribbons = createContourRibbons();
  const edgeVoxels = createEdgeMicroVoxels();
  const shimmerDust = createSubtleShimmerDust(dotTex);
  const cursorTrail = createCursorTrail();
  scene.add(ribbons.group, edgeVoxels.mesh, shimmerDust.points, cursorTrail.mesh);

  // 7 high-detail bespoke per-module 3D architectural worlds
  const modScenes = [
    createMod0HeroGlobe(),
    createMod1TemplatesWorld(),
    createMod2ChromaticWorld(),
    createMod3HighlightRadar(),
    createMod4DraftWave(),
    createMod5ThemeLattice(),
    createMod6Astrolabe(),
  ];
  modScenes.forEach((m) => scene.add(m.group));

  const weights = [1, 0, 0, 0, 0, 0, 0];
  let activeModule = 0;

  const moduleEls = [...document.querySelectorAll('[data-scene-module]')];
  function detectActiveModule() {
    if (!moduleEls.length) return 0;
    const vhMid = window.innerHeight * 0.45;
    let bestMod = 0, bestDist = Infinity;
    for (const el of moduleEls) {
      const r = el.getBoundingClientRect();
      if (r.top <= vhMid && r.bottom >= vhMid) {
        return Math.min(modScenes.length - 1, Math.max(0, Number(el.dataset.sceneModule) || 0));
      }
      const dist = Math.abs((r.top + r.bottom) * 0.5 - vhMid);
      if (dist < bestDist) {
        bestDist = dist;
        bestMod = Math.min(modScenes.length - 1, Math.max(0, Number(el.dataset.sceneModule) || 0));
      }
    }
    return bestMod;
  }

  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  let scrollY = window.scrollY;
  let lastScrollY = window.scrollY;
  let scrollVel = 0;
  let pulseEnergy = 0.85;
  let explodeAmt = 0.55;

  const onMove = (e) => {
    const nx = (e.clientX / window.innerWidth) * 2 - 1;
    const ny = -((e.clientY / window.innerHeight) * 2 - 1);
    pointer.tx = nx; pointer.ty = ny;
    if (!reducedMotion) cursorTrail.spawn(nx * 4.3 * (window.innerWidth / window.innerHeight), ny * 3.1);
  };
  const onScroll = () => {
    scrollY = window.scrollY;
    activeModule = detectActiveModule();
    document.documentElement.dataset.activeModule = String(activeModule);
  };
  const onResize = () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    activeModule = detectActiveModule();
    if (reducedMotion) render(1.2, 0.016);
  };

  function render(t, dt) {
    const k = Math.min(1, dt * 4.8);
    pointer.x += (pointer.tx - pointer.x) * k;
    pointer.y += (pointer.ty - pointer.y) * k;
    pulseEnergy = Math.max(0, pulseEnergy - dt * 1.15);

    const rawVel = scrollY - lastScrollY;
    lastScrollY = scrollY;
    scrollVel += (rawVel - scrollVel) * Math.min(1, dt * 10);

    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const p = Math.min(1, Math.max(0, scrollY / maxScroll));
    const isNarrow = window.innerWidth < 960;

    const blendRate = Math.min(1, dt * 5.2);
    for (let i = 0; i < weights.length; i++) {
      const target = i === activeModule ? 1 : 0;
      weights[i] += (target - weights[i]) * blendRate;
      if (weights[i] < 0.004 && target === 0) weights[i] = 0;
    }

    const targetExplode = Math.min(1.1, pulseEnergy * 0.85 + Math.min(0.45, Math.abs(scrollVel) * 0.016));
    explodeAmt += (targetExplode - explodeAmt) * Math.min(1, dt * 6);

    ribbons.update(t, p, scrollVel, pointer, activeModule);
    edgeVoxels.update(t, p, pointer, pulseEnergy);
    shimmerDust.update(t, p, pointer);
    cursorTrail.update(dt);

    modScenes[0].update(t, weights[0], explodeAmt, pointer, isNarrow);
    modScenes[1].update(t, weights[1], pulseEnergy, pointer, isNarrow);
    modScenes[2].update(t, weights[2], pulseEnergy, pointer, isNarrow);
    modScenes[3].update(t, weights[3], pulseEnergy, pointer, isNarrow);
    modScenes[4].update(t, weights[4], pulseEnergy, pointer, isNarrow);
    modScenes[5].update(t, weights[5], pulseEnergy, pointer, isNarrow);
    modScenes[6].update(t, weights[6], pulseEnergy, pointer, isNarrow);

    camera.position.x = pointer.x * 0.3;
    camera.position.y = 0.15 + pointer.y * 0.18;
    camera.lookAt(0, 0, -1.0);

    renderer.render(scene, camera);
  }

  let rafId = 0, lastNow = performance.now(), elapsed = 0, hidden = document.hidden;
  function tick(now) {
    if (hidden || reducedMotion) return;
    rafId = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - lastNow) / 1000);
    lastNow = now; elapsed += dt;
    render(elapsed, dt);
  }
  function start() {
    activeModule = detectActiveModule();
    if (reducedMotion) { pulseEnergy = 0; explodeAmt = 0; render(1.4, 0.016); return; }
    if (!rafId && !hidden) { lastNow = performance.now(); rafId = requestAnimationFrame(tick); }
  }
  function stop() { if (rafId) { cancelAnimationFrame(rafId); rafId = 0; } }

  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onResize, { passive: true });
  document.addEventListener('visibilitychange', () => { hidden = document.hidden; if (hidden) stop(); else start(); });
  reducedMotionQuery.addEventListener?.('change', (e) => { reducedMotion = e.matches; if (reducedMotion) { stop(); start(); } else start(); });

  document.documentElement.dataset.webgl = 'ready';
  start();

  return {
    triggerPulse(amount = 1.0) {
      pulseEnergy = Math.min(1.45, Math.max(pulseEnergy, amount));
      if (reducedMotion) render(elapsed + 0.5, 0.016);
    },
    destroy() {
      stop();
      dotTex.dispose();
      envRT.dispose();
      renderer.dispose();
    },
  };
}
