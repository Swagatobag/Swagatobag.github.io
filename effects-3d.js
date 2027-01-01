/* ==========================================================================
   Swagato Bag — Responsive 3D Engine (Phone, Tablet & PC)
   Zero heavy dependencies — works instantaneously & offline via Service Worker.
   Features:
     1) Full-viewport ambient 3D molecular spheres & depth rings (mouse, scroll & tilt parallax)
     2) Interactive Hero 3D Specimen Stage (DNA Helix / Atomic Orbit / Glass Cube)
        with mouse-drag & touch-swipe 360° rotation + momentum + tap pulse
     3) CSS 3D perspective card tilt with moving glass glare sheen on desktop
        and crisp tactile press feedback on touch devices
   ========================================================================== */
(function () {
  'use strict';

  const PREF_KEY = 'mdpl_3d_enabled';
  const prefersReduced = () => {
    try { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
  };

  function is3DEnabled() {
    try {
      const saved = localStorage.getItem(PREF_KEY);
      if (saved === '0') return false;
      if (saved === '1') return true;
    } catch (e) {}
    return !prefersReduced();
  }

  function isLightTheme() {
    return document.documentElement.getAttribute('data-theme') === 'light';
  }

  function isTouchDevice() {
    return (window.matchMedia && window.matchMedia('(hover: none), (pointer: coarse)').matches) || ('ontouchstart' in window);
  }

  function clamp(v, mn, mx) {
    return v < mn ? mn : (v > mx ? mx : v);
  }

  // ---------- 3D Math Helpers ----------
  function rotX(p, a) {
    const c = Math.cos(a), s = Math.sin(a);
    return { x: p.x, y: p.y * c - p.z * s, z: p.y * s + p.z * c };
  }
  function rotY(p, a) {
    const c = Math.cos(a), s = Math.sin(a);
    return { x: p.x * c + p.z * s, y: p.y, z: -p.x * s + p.z * c };
  }
  function rotZ(p, a) {
    const c = Math.cos(a), s = Math.sin(a);
    return { x: p.x * c - p.y * s, y: p.x * s + p.y * c, z: p.z };
  }
  function project(p, fov, cx, cy, dist) {
    const z = p.z + dist;
    const scale = fov / Math.max(40, z);
    return { x: cx + p.x * scale, y: cy + p.y * scale, scale, z };
  }

  function drawGlossySphere(ctx, x, y, r, baseRGB, hiRGB, alpha) {
    if (r <= 0.4 || alpha <= 0.01) return;
    const grad = ctx.createRadialGradient(
      x - r * 0.34, y - r * 0.36, r * 0.08,
      x, y, r
    );
    grad.addColorStop(0, `rgba(${hiRGB}, ${Math.min(1, alpha * 1.15)})`);
    grad.addColorStop(0.45, `rgba(${baseRGB}, ${alpha})`);
    grad.addColorStop(1, `rgba(${baseRGB}, ${alpha * 0.16})`);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
  }

  // ---------- 1. Ambient 3D Depth Backdrop Canvas ----------
  let bgCanvas = null, bgCtx = null, bgRaf = null;
  let bgNodes = [], bgRings = [];
  let bgW = 0, bgH = 0, bgT = 0;
  let pointerX = 0, pointerY = 0;
  let smoothPX = 0, smoothPY = 0;
  let scrollYNorm = 0;
  let running = true;

  function initBgScene() {
    bgCanvas = document.getElementById('bg-canvas');
    if (!bgCanvas) {
      bgCanvas = document.createElement('canvas');
      bgCanvas.id = 'bg-canvas';
      bgCanvas.setAttribute('aria-hidden', 'true');
      document.body.insertBefore(bgCanvas, document.body.firstChild);
    }
    bgCtx = bgCanvas.getContext('2d');
    if (!bgCtx) return;

    resizeBg();
    buildBgObjects();

    window.addEventListener('resize', () => {
      resizeBg();
      buildBgObjects();
    }, { passive: true });

    window.addEventListener('mousemove', (e) => {
      pointerX = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      pointerY = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
    }, { passive: true });

    window.addEventListener('scroll', () => {
      const maxS = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      scrollYNorm = window.scrollY / maxS;
    }, { passive: true });

    // Gentle tilt parallax on supported phones/tablets
    window.addEventListener('deviceorientation', (e) => {
      if (e.gamma == null || e.beta == null) return;
      pointerX = clamp(e.gamma / 30, -1, 1);
      pointerY = clamp((e.beta - 35) / 30, -1, 1);
    }, { passive: true });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (bgRaf) cancelAnimationFrame(bgRaf);
        bgRaf = null;
      } else if (running && !bgRaf) {
        bgRaf = requestAnimationFrame(renderBg);
      }
    });

    if (running) bgRaf = requestAnimationFrame(renderBg);
  }

  function resizeBg() {
    const dpr = window.innerWidth < 768 ? Math.min(window.devicePixelRatio || 1, 1.25) : Math.min(window.devicePixelRatio || 1, 1.75);
    bgW = window.innerWidth;
    bgH = window.innerHeight;
    bgCanvas.width = Math.floor(bgW * dpr);
    bgCanvas.height = Math.floor(bgH * dpr);
    bgCanvas.style.width = bgW + 'px';
    bgCanvas.style.height = bgH + 'px';
    bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function buildBgObjects() {
    const mobile = bgW < 640;
    const isHome = document.body.classList.contains('page-home');
    const count = isHome ? (mobile ? 10 : 22) : (mobile ? 6 : 12);
    bgNodes = [];
    for (let i = 0; i < count; i++) {
      bgNodes.push({
        x: (Math.random() - 0.5) * 920,
        y: (Math.random() - 0.5) * 680,
        z: (Math.random() - 0.5) * 560,
        r: 7 + Math.random() * 19,
        hue: i % 3, // 0=cyan, 1=emerald, 2=sky
        speed: 0.25 + Math.random() * 0.55,
        phase: Math.random() * Math.PI * 2
      });
    }

    bgRings = [
      { radius: mobile ? 140 : 280, rx: 1.15, ry: 0.35, rz: 0.2, speed: 0.0022, ox: -0.28, oy: -0.18 },
      { radius: mobile ? 160 : 340, rx: 0.92, ry: -0.55, rz: 0.4, speed: -0.0017, ox: 0.3, oy: 0.24 }
    ];
  }

  function drawBgRing(ctx, ring, cx, cy, light) {
    const steps = 64;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      let p = { x: Math.cos(a) * ring.radius, y: Math.sin(a) * ring.radius, z: 0 };
      p = rotX(p, ring.rx + smoothPY * 0.28);
      p = rotY(p, ring.ry + bgT * ring.speed * 18 + smoothPX * 0.32);
      p = rotZ(p, ring.rz);
      const pr = project(p, 580, cx + ring.ox * bgW, cy + ring.oy * bgH - scrollYNorm * 60, 620);
      if (i === 0) ctx.moveTo(pr.x, pr.y);
      else ctx.lineTo(pr.x, pr.y);
    }
    ctx.closePath();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = light ? 'rgba(2, 132, 199, 0.14)' : 'rgba(56, 189, 248, 0.14)';
    ctx.stroke();
  }

  function renderBg() {
    if (!running || !bgCtx) { bgRaf = null; return; }
    bgT += 0.016;
    smoothPX += (pointerX - smoothPX) * 0.045;
    smoothPY += (pointerY - smoothPY) * 0.045;

    const light = isLightTheme();
    const isHome = document.body.classList.contains('page-home');
    const alphaMult = isHome ? 1 : 0.48;

    bgCtx.clearRect(0, 0, bgW, bgH);

    // Volumetric soft depth glow clouds (on desktop; mobile uses GPU-composited body gradients)
    if (bgW >= 768) {
      const g1 = bgCtx.createRadialGradient(
        bgW * (0.18 + smoothPX * 0.06), bgH * (0.18 + smoothPY * 0.05), 10,
        bgW * 0.2, bgH * 0.2, Math.max(bgW, bgH) * 0.48
      );
      g1.addColorStop(0, light ? 'rgba(14, 165, 233, 0.15)' : 'rgba(0, 210, 255, 0.14)');
      g1.addColorStop(1, 'rgba(0, 0, 0, 0)');
      bgCtx.fillStyle = g1;
      bgCtx.fillRect(0, 0, bgW, bgH);

      const g2 = bgCtx.createRadialGradient(
        bgW * (0.84 - smoothPX * 0.05), bgH * (0.76 - smoothPY * 0.05), 10,
        bgW * 0.82, bgH * 0.78, Math.max(bgW, bgH) * 0.46
      );
      g2.addColorStop(0, light ? 'rgba(16, 185, 129, 0.12)' : 'rgba(16, 185, 129, 0.11)');
      g2.addColorStop(1, 'rgba(0, 0, 0, 0)');
      bgCtx.fillStyle = g2;
      bgCtx.fillRect(0, 0, bgW, bgH);
    }

    const cx = bgW * 0.5;
    const cy = bgH * 0.5;

    // Perspective rings
    bgRings.forEach((r) => drawBgRing(bgCtx, r, cx, cy, light));

    // Project & Z-sort 3D molecular spheres
    const projected = bgNodes.map((n) => {
      let p = {
        x: n.x + Math.sin(bgT * n.speed + n.phase) * 26,
        y: n.y + Math.cos(bgT * n.speed * 0.8 + n.phase) * 22 - (scrollYNorm - 0.5) * 90,
        z: n.z
      };
      p = rotY(p, smoothPX * 0.28 + bgT * 0.045);
      p = rotX(p, smoothPY * 0.18);
      const pr = project(p, 600, cx, cy, 680);
      return { ...pr, r: n.r * pr.scale, hue: n.hue, zVal: p.z };
    }).sort((a, b) => b.z - a.z);

    // Subtle 3D bond connections between nearby spheres
    const bondDist = bgW < 640 ? 115 : 155;
    bgCtx.lineWidth = 1;
    for (let i = 0; i < projected.length; i++) {
      for (let j = i + 1; j < projected.length; j++) {
        const a = projected[i], b = projected[j];
        const dx = a.x - b.x, dy = a.y - b.y;
        const d = Math.hypot(dx, dy);
        if (d < bondDist) {
          const op = (1 - d / bondDist) * 0.14 * alphaMult;
          bgCtx.strokeStyle = light ? `rgba(2, 132, 199, ${op})` : `rgba(56, 189, 248, ${op})`;
          bgCtx.beginPath();
          bgCtx.moveTo(a.x, a.y);
          bgCtx.lineTo(b.x, b.y);
          bgCtx.stroke();
        }
      }
    }

    // Draw glossy shaded 3D spheres
    projected.forEach((p) => {
      const depthAlpha = clamp((1 - (p.z - 220) / 860) * 0.44 * alphaMult, 0.06, 0.48 * alphaMult);
      let base, hi;
      if (light) {
        if (p.hue === 0) { base = '14, 165, 233'; hi = '240, 249, 255'; }
        else if (p.hue === 1) { base = '16, 185, 129'; hi = '236, 253, 245'; }
        else { base = '59, 130, 246'; hi = '239, 246, 255'; }
      } else {
        if (p.hue === 0) { base = '0, 224, 255'; hi = '224, 252, 255'; }
        else if (p.hue === 1) { base = '16, 185, 129'; hi = '209, 250, 229'; }
        else { base = '56, 189, 248'; hi = '224, 242, 254'; }
      }
      drawGlossySphere(bgCtx, p.x, p.y, p.r, base, hi, depthAlpha);
    });

    bgRaf = requestAnimationFrame(renderBg);
  }

  // ---------- 2. Interactive Hero 3D Specimen Stage (index.html) ----------
  let stageRaf = null;
  let stageModel = 'dna'; // 'dna' | 'atom' | 'cube'
  let stYaw = 0.4, stPitch = 0.25;
  let stVelY = 0.009, stVelX = 0;
  let stDragging = false, lastDragX = 0, lastDragY = 0;
  let pulseEnergy = 0;

  function initHeroStage() {
    const canvas = document.getElementById('hero3dCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const wrap = canvas.parentElement;
    let cw = 260, ch = 220;

    function resizeStage() {
      const rect = wrap.getBoundingClientRect();
      cw = Math.max(180, Math.round(rect.width));
      ch = Math.max(180, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(cw * dpr);
      canvas.height = Math.floor(ch * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resizeStage();
    window.addEventListener('resize', resizeStage, { passive: true });

    // Drag / swipe rotation with momentum (works on PC mouse, tablet & phone touch!)
    function onDown(x, y) {
      stDragging = true;
      lastDragX = x;
      lastDragY = y;
      pulseEnergy = Math.min(1, pulseEnergy + 0.45);
    }
    function onMove(x, y) {
      if (!stDragging) return;
      const dx = x - lastDragX;
      const dy = y - lastDragY;
      lastDragX = x;
      lastDragY = y;
      stYaw += dx * 0.014;
      stPitch = clamp(stPitch + dy * 0.012, -1.25, 1.25);
      stVelY = clamp(dx * 0.0045, -0.08, 0.08);
      stVelX = clamp(dy * 0.0035, -0.05, 0.05);
    }
    function onUp() {
      stDragging = false;
    }

    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
      onDown(e.clientX, e.clientY);
    });
    canvas.addEventListener('pointermove', (e) => onMove(e.clientX, e.clientY));
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);

    // Model switcher buttons
    document.querySelectorAll('[data-3d-model]').forEach((btn) => {
      btn.addEventListener('click', () => {
        stageModel = btn.dataset['3dModel'];
        document.querySelectorAll('[data-3d-model]').forEach((b) => b.classList.toggle('active', b === btn));
        pulseEnergy = 1;
      });
    });

    // Motion toggle button
    const toggleBtn = document.getElementById('toggle3dBtn');
    function syncToggleBtn() {
      if (!toggleBtn) return;
      toggleBtn.classList.toggle('active', running);
      toggleBtn.innerHTML = running
        ? '<i class="fa-solid fa-cube"></i> 3D On'
        : '<i class="fa-regular fa-square"></i> 3D Off';
    }
    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        setEnabled(!running);
        syncToggleBtn();
      });
      syncToggleBtn();
    }

    // Cube geometry
    const cubeVerts = [
      [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
      [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]
    ];
    const cubeEdges = [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [4, 5], [5, 6], [6, 7], [7, 4],
      [0, 4], [1, 5], [2, 6], [3, 7]
    ];
    const octVerts = [
      [0, -1, 0], [1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1], [0, 1, 0]
    ];
    const octEdges = [
      [0, 1], [0, 2], [0, 3], [0, 4],
      [5, 1], [5, 2], [5, 3], [5, 4],
      [1, 2], [2, 3], [3, 4], [4, 1]
    ];

    let t = 0;
    function drawStage() {
      t += running ? 0.025 : 0;
      if (!stDragging && running) {
        stYaw += stVelY;
        stPitch += stVelX;
        stVelY += (0.011 - stVelY) * 0.02;
        stVelX *= 0.94;
        stPitch *= 0.992;
      }
      pulseEnergy *= 0.93;

      const light = isLightTheme();
      const cx = cw / 2;
      const cy = ch / 2;
      const rad = Math.min(cw, ch) * 0.34;
      const fov = 360;
      const dist = 330;

      ctx.clearRect(0, 0, cw, ch);

      // Floor pedestal shadow ellipse (makes objects float in real 3D space!)
      const pedGrad = ctx.createRadialGradient(cx, ch * 0.87, 4, cx, ch * 0.87, rad * 1.15);
      pedGrad.addColorStop(0, light ? 'rgba(2, 132, 199, 0.24)' : 'rgba(0, 242, 254, 0.28)');
      pedGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.save();
      ctx.translate(cx, ch * 0.87);
      ctx.scale(1, 0.26);
      ctx.translate(-cx, -ch * 0.87);
      ctx.beginPath();
      ctx.arc(cx, ch * 0.87, rad * 1.15, 0, Math.PI * 2);
      ctx.fillStyle = pedGrad;
      ctx.fill();
      ctx.restore();

      const cMain = light ? '2, 132, 199' : '0, 242, 254';
      const cHi = light ? '224, 242, 254' : '230, 255, 255';
      const cAlt = light ? '5, 150, 105' : '16, 185, 129';
      const cAltHi = light ? '209, 250, 229' : '220, 255, 240';
      const cSky = light ? '37, 99, 235' : '56, 189, 248';

      const xform = (pt) => {
        let p = rotY(pt, stYaw);
        p = rotX(p, stPitch);
        return project(p, fov, cx, cy - Math.sin(t * 0.8) * 4, dist);
      };

      if (stageModel === 'dna') {
        const pairs = 12;
        const height = rad * 1.82;
        const helixR = rad * 0.58 * (1 + pulseEnergy * 0.14);
        const drawList = [];

        for (let i = 0; i < pairs; i++) {
          const frac = i / (pairs - 1) - 0.5;
          const y = frac * height;
          const ang = frac * Math.PI * 2.5 + t * 0.5;
          const pA = xform({ x: Math.cos(ang) * helixR, y, z: Math.sin(ang) * helixR });
          const pB = xform({ x: -Math.cos(ang) * helixR, y, z: -Math.sin(ang) * helixR });
          drawList.push({ type: 'rung', a: pA, b: pB, z: (pA.z + pB.z) / 2 });
          drawList.push({ type: 'bead', p: pA, z: pA.z, side: 0 });
          drawList.push({ type: 'bead', p: pB, z: pB.z, side: 1 });
        }

        // Sort back-to-front
        drawList.sort((a, b) => b.z - a.z);

        drawList.forEach((item) => {
          const depth = clamp(1 - (item.z - 250) / 210, 0.35, 1);
          if (item.type === 'rung') {
            ctx.beginPath();
            ctx.moveTo(item.a.x, item.a.y);
            ctx.lineTo(item.b.x, item.b.y);
            ctx.lineWidth = 2.1 * depth;
            ctx.strokeStyle = light
              ? `rgba(14, 165, 233, ${0.32 + depth * 0.35})`
              : `rgba(148, 235, 255, ${0.22 + depth * 0.42})`;
            ctx.stroke();
          } else {
            const br = (6.8 + pulseEnergy * 2.2) * item.p.scale * (0.72 + depth * 0.3);
            if (item.side === 0) drawGlossySphere(ctx, item.p.x, item.p.y, br, cMain, cHi, 0.52 + depth * 0.48);
            else drawGlossySphere(ctx, item.p.x, item.p.y, br, cAlt, cAltHi, 0.52 + depth * 0.48);
          }
        });
      } else if (stageModel === 'atom') {
        const ringR = rad * 1.15 * (1 + pulseEnergy * 0.12);
        const orbits = [
          { tiltX: 0.45, tiltZ: 0.35, phase: t * 1.15, color: cMain, hi: cHi },
          { tiltX: 1.05, tiltZ: -0.75, phase: t * 0.9 + 2.1, color: cAlt, hi: cAltHi },
          { tiltX: -0.55, tiltZ: 1.15, phase: t * 1.35 + 4.2, color: cSky, hi: cHi }
        ];

        // Orbit rings
        orbits.forEach((orb) => {
          ctx.beginPath();
          for (let i = 0; i <= 56; i++) {
            const a = (i / 56) * Math.PI * 2;
            let p = { x: Math.cos(a) * ringR, y: Math.sin(a) * ringR * 0.42, z: Math.sin(a) * ringR * 0.32 };
            p = rotX(p, orb.tiltX);
            p = rotZ(p, orb.tiltZ);
            const pr = xform(p);
            if (i === 0) ctx.moveTo(pr.x, pr.y);
            else ctx.lineTo(pr.x, pr.y);
          }
          ctx.closePath();
          ctx.lineWidth = 1.65;
          ctx.strokeStyle = `rgba(${orb.color}, ${light ? 0.55 : 0.48})`;
          ctx.stroke();
        });

        // Nucleus + electrons z-sorted
        const bodies = [];
        const nuc = xform({ x: 0, y: 0, z: 0 });
        bodies.push({ p: nuc, r: (18 + pulseEnergy * 4) * nuc.scale, color: cMain, hi: cHi, alpha: 0.96, z: nuc.z });

        orbits.forEach((orb) => {
          let p = { x: Math.cos(orb.phase) * ringR, y: Math.sin(orb.phase) * ringR * 0.42, z: Math.sin(orb.phase) * ringR * 0.32 };
          p = rotX(p, orb.tiltX);
          p = rotZ(p, orb.tiltZ);
          const pr = xform(p);
          bodies.push({ p: pr, r: 7.5 * pr.scale, color: orb.color, hi: orb.hi, alpha: 0.95, z: pr.z });
        });

        bodies.sort((a, b) => b.z - a.z);
        bodies.forEach((b) => drawGlossySphere(ctx, b.p.x, b.p.y, b.r, b.color, b.hi, b.alpha));
      } else {
        // 3D Glass Lab Cube + Glowing Inner Octahedron
        const s = rad * 0.78 * (1 + pulseEnergy * 0.1);
        const cv = cubeVerts.map(([x, y, z]) => xform({ x: x * s, y: y * s, z: z * s }));
        const ov = octVerts.map(([x, y, z]) => {
          let p = rotY({ x: x * s * 0.58, y: y * s * 0.58, z: z * s * 0.58 }, -t * 0.9);
          p = rotZ(p, 0.25);
          return xform(p);
        });

        // Draw outer cube edges
        cubeEdges.forEach(([i, j]) => {
          const a = cv[i], b = cv[j];
          const depth = clamp(1 - (((a.z + b.z) / 2) - 250) / 210, 0.35, 1);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.lineWidth = 2.0 * depth;
          ctx.strokeStyle = `rgba(${cMain}, ${0.3 + depth * 0.55})`;
          ctx.stroke();
        });

        // Draw inner octahedron
        octEdges.forEach(([i, j]) => {
          const a = ov[i], b = ov[j];
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.lineWidth = 1.65;
          ctx.strokeStyle = `rgba(${cAlt}, ${light ? 0.78 : 0.82})`;
          ctx.stroke();
        });

        // Center glowing core
        const core = xform({ x: 0, y: 0, z: 0 });
        drawGlossySphere(ctx, core.x, core.y, (10 + pulseEnergy * 5) * core.scale, cAlt, cAltHi, 0.92);

        // Cube corner beads
        cv.forEach((p) => {
          drawGlossySphere(ctx, p.x, p.y, 4.8 * p.scale, cMain, cHi, 0.9);
        });
      }

      stageRaf = requestAnimationFrame(drawStage);
    }

    stageRaf = requestAnimationFrame(drawStage);
  }

  // ---------- 3. CSS 3D Card Tilt & Glare (Desktop Pointer + Mobile Press) ----------
  const TILT_SELECTORS = [
    '.portal-tile',
    '.readiness-tile',
    '.stat-card',
    '.analyzer-card',
    '.analyzer-pill',
    '.cred-card',
    '.calc-card',
    '.bmw-card',
    '.kpi-tile',
    '.utility-card'
  ].join(', ');

  function initCardTilt() {
    const els = document.querySelectorAll(TILT_SELECTORS);
    const touch = isTouchDevice();

    els.forEach((el) => {
      if (el.dataset.tiltReady) return;
      el.dataset.tiltReady = '1';
      el.classList.add('card-3d');

      if (touch) return; // On phones/tablets, crisp CSS :active 3D press feels much better than hover tilt

      let raf = null;
      el.addEventListener('pointermove', (e) => {
        if (!running || e.pointerType !== 'mouse') return;
        const rect = el.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const px = clamp((e.clientX - rect.left) / rect.width, 0, 1);
        const py = clamp((e.clientY - rect.top) / rect.height, 0, 1);
        const rx = (0.5 - py) * 10; // deg
        const ry = (px - 0.5) * 11; // deg

        if (raf) cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => {
          el.style.setProperty('--rx', rx.toFixed(2) + 'deg');
          el.style.setProperty('--ry', ry.toFixed(2) + 'deg');
          el.style.setProperty('--gx', (px * 100).toFixed(1) + '%');
          el.style.setProperty('--gy', (py * 100).toFixed(1) + '%');
          el.classList.add('tilting');
        });
      }, { passive: true });

      el.addEventListener('pointerleave', () => {
        if (raf) cancelAnimationFrame(raf);
        el.classList.remove('tilting');
        el.style.setProperty('--rx', '0deg');
        el.style.setProperty('--ry', '0deg');
      });
    });
  }

  // ---------- 4. Magnetic Cursor Pull with Spring Physics (Desktop Mouse) ----------
  function initMagneticButtons() {
    if (isTouchDevice() || prefersReduced()) return;
    const selector = '.portal-btn, .download-app-btn, .action-btn, .submit-btn, .btn-contact, .dashboard-link-btn';
    document.querySelectorAll(selector).forEach((el) => {
      if (el.dataset.magBound) return;
      el.dataset.magBound = '1';
      let tx = 0, ty = 0, cx = 0, cy = 0, vx = 0, vy = 0, raf = null;

      function step() {
        const ax = (tx - cx) * 0.22;
        const ay = (ty - cy) * 0.22;
        vx = (vx + ax) * 0.68;
        vy = (vy + ay) * 0.68;
        cx += vx;
        cy += vy;
        el.style.setProperty('--mag-x', cx.toFixed(2) + 'px');
        el.style.setProperty('--mag-y', cy.toFixed(2) + 'px');
        if (Math.abs(tx - cx) > 0.08 || Math.abs(ty - cy) > 0.08 || Math.abs(vx) > 0.08 || Math.abs(vy) > 0.08) {
          raf = requestAnimationFrame(step);
        } else {
          raf = null;
          if (tx === 0 && ty === 0) {
            el.style.setProperty('--mag-x', '0px');
            el.style.setProperty('--mag-y', '0px');
          }
        }
      }

      el.addEventListener('pointermove', (e) => {
        if (!running || e.pointerType !== 'mouse') return;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
        const dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
        tx = clamp(dx * 10, -11, 11);
        ty = clamp(dy * 9, -9, 9);
        if (!raf) raf = requestAnimationFrame(step);
      }, { passive: true });

      el.addEventListener('pointerleave', () => {
        tx = 0;
        ty = 0;
        if (!raf) raf = requestAnimationFrame(step);
      });
    });
  }

  // ---------- 5. Sliding Segmented Filter Pill Glider ----------
  function initSlidingFilterPills() {
    const groups = document.querySelectorAll('.filter-bar, .category-pills, .hero-3d-controls, .cat-tabs');
    groups.forEach((group) => {
      if (group.dataset.segBound) return;
      const buttons = group.querySelectorAll(':scope > .cat-btn, :scope > .hero-3d-pill');
      if (buttons.length < 2) return;

      group.dataset.segBound = '1';
      group.classList.add('has-seg-glider');
      const glider = document.createElement('span');
      glider.className = 'seg-pill-glider';
      glider.setAttribute('aria-hidden', 'true');
      group.insertBefore(glider, group.firstChild);

      function positionGlider() {
        const active = group.querySelector(':scope > .cat-btn.active, :scope > .hero-3d-pill.active:not(#toggle3dBtn)');
        if (!active || active.offsetWidth === 0) {
          glider.style.opacity = '0';
          return;
        }
        glider.style.width = active.offsetWidth + 'px';
        glider.style.height = active.offsetHeight + 'px';
        glider.style.transform = `translate3d(${active.offsetLeft}px, ${active.offsetTop}px, 0)`;
        glider.style.opacity = '1';
      }

      positionGlider();
      group.addEventListener('click', (e) => {
        if (e.target.closest('.cat-btn, .hero-3d-pill')) {
          setTimeout(positionGlider, 16);
          setTimeout(positionGlider, 120);
        }
      });

      try {
        new MutationObserver(positionGlider).observe(group, {
          attributes: true,
          subtree: true,
          attributeFilter: ['class']
        });
      } catch (e) {}

      if (typeof ResizeObserver !== 'undefined') {
        try { new ResizeObserver(positionGlider).observe(group); } catch (e) {}
      } else {
        window.addEventListener('resize', positionGlider, { passive: true });
      }
    });
  }

  // ---------- 6. Click State Morph (Idle -> Spinner -> Emerald Checkmark + Micro-Burst) ----------
  function spawnMicroBurst(x, y) {
    if (prefersReduced()) return;
    const colors = ['#00f2fe', '#34d399', '#fbbf24', '#38bdf8', '#10b981', '#a7f3d0'];
    for (let i = 0; i < 8; i++) {
      const dot = document.createElement('span');
      dot.className = 'micro-burst-dot';
      const angle = (Math.PI * 2 * i) / 8 + (Math.random() - 0.5) * 0.35;
      const dist = 22 + Math.random() * 20;
      dot.style.left = x + 'px';
      dot.style.top = y + 'px';
      dot.style.background = colors[i % colors.length];
      dot.style.setProperty('--bx', Math.cos(angle) * dist + 'px');
      dot.style.setProperty('--by', Math.sin(angle) * dist + 'px');
      document.body.appendChild(dot);
      setTimeout(() => dot.remove(), 580);
    }
  }

  function pulseNearbyBadges() {
    document.querySelectorAll('.kpi-val, .r-val').forEach((el) => {
      el.classList.remove('live-badge-pop');
      void el.offsetWidth;
      el.classList.add('live-badge-pop');
    });
  }

  function initClickStateMorph() {
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('.action-btn, .submit-btn, .btn-contact, .nd-dl-btn');
      if (!btn || btn.disabled || btn.dataset.morphBusy === '1') return;
      // Skip logout buttons, modal toggles, and external page navigations
      if (/logout/i.test(btn.id || '') || btn.id === 'openAuthBtn') return;
      const tag = btn.tagName.toLowerCase();
      if (tag === 'a') {
        const href = btn.getAttribute('href') || '';
        const isDownload = btn.hasAttribute('download');
        if (!isDownload && href && !href.startsWith('#') && !href.startsWith('javascript:')) return;
      }
      if (tag === 'button' && btn.type === 'submit' && btn.form && typeof btn.form.checkValidity === 'function' && !btn.form.checkValidity()) {
        return;
      }

      btn.dataset.morphBusy = '1';
      const origChildren = Array.from(btn.childNodes);
      const wrap = document.createElement('span');
      wrap.className = 'morph-active-content';
      wrap.style.display = 'inline-flex';
      wrap.style.alignItems = 'center';
      wrap.style.gap = 'inherit';
      origChildren.forEach((n) => wrap.appendChild(n));
      btn.appendChild(wrap);

      const overlay = document.createElement('span');
      overlay.className = 'morph-overlay';
      overlay.innerHTML = '<span class="morph-spinner"></span>';
      btn.appendChild(overlay);

      const rect = btn.getBoundingClientRect();
      const bx = e.clientX || (rect.left + rect.width / 2);
      const by = e.clientY || (rect.top + rect.height / 2);

      setTimeout(() => {
        btn.classList.add('is-morph-success');
        overlay.innerHTML = '<i class="fa-solid fa-check morph-check"></i>';
        spawnMicroBurst(bx, by);
        pulseNearbyBadges();
        if (window.MDPL && typeof window.MDPL.haptic === 'function') window.MDPL.haptic('success');
      }, 240);

      setTimeout(() => {
        btn.classList.remove('is-morph-success');
        overlay.remove();
        while (wrap.firstChild) btn.insertBefore(wrap.firstChild, wrap);
        wrap.remove();
        delete btn.dataset.morphBusy;
      }, 1050);
    }, { passive: true });
  }

  function setEnabled(val) {
    running = !!val;
    try { localStorage.setItem(PREF_KEY, running ? '1' : '0'); } catch (e) {}
    document.documentElement.classList.toggle('no-3d', !running);
    if (running) {
      if (bgCtx && !bgRaf) bgRaf = requestAnimationFrame(renderBg);
    } else {
      if (bgRaf) { cancelAnimationFrame(bgRaf); bgRaf = null; }
      if (bgCtx) bgCtx.clearRect(0, 0, bgW, bgH);
      document.querySelectorAll('.card-3d.tilting').forEach((el) => {
        el.classList.remove('tilting');
        el.style.setProperty('--rx', '0deg');
        el.style.setProperty('--ry', '0deg');
      });
    }
  }

  function boot() {
    running = is3DEnabled();
    document.documentElement.classList.toggle('no-3d', !running);
    initBgScene();
    initHeroStage();
    initCardTilt();
    initMagneticButtons();
    initSlidingFilterPills();
    initClickStateMorph();
  }

  window.MDPL3D = {
    isEnabled: () => running,
    setEnabled,
    refreshTilt: () => {
      initCardTilt();
      initMagneticButtons();
      initSlidingFilterPills();
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
