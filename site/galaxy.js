'use strict';
(() => {
  const canvas = document.getElementById('galaxy');
  const cover = canvas.closest('.cover');
  const pause = document.getElementById('sky-pause');
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) {
    pause.hidden = true;
    return;
  }
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const matchMediaSmall = matchMedia('(max-width:805px)');
  const TAU = 2 * Math.PI;
  const { sin, cos, min, exp } = Math;
  let seed = 3738;
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const normal = () => (rand() + rand() + rand() + rand() - 2) * 1.72;
  const layer = (w, h = w) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };
  function light(c, x, y, r, rgb, power = 1, soft = false) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    const stops = soft
      ? [
          [0, 1],
          [0.22, 0.83],
          [0.46, 0.4],
          [0.74, 0.09],
          [1, 0],
        ]
      : [
          [0, 1],
          [0.1, 0.73],
          [0.25, 0.35],
          [0.58, 0.08],
          [1, 0],
        ];
    for (const [at, f] of stops) g.addColorStop(at, 'rgba(' + rgb + ',' + f * power + ')');
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Bright points on the focal plane, soft discs close to the lens.
  const palette = ['139,191,255', '241,247,255', '255,198,147', '169,163,255'];
  const sprites = palette.flatMap((rgb) =>
    [false, true].map((soft) => {
      const s = layer(64),
        c = s.getContext('2d');
      light(c, 32, 32, 32, rgb, soft ? 0.8 : 0.6, soft);
      if (!soft) {
        light(c, 32, 32, 13, rgb);
        light(c, 32, 32, 6, '255,255,255', 1, true);
      }
      return s;
    }),
  );
  const dust = Array.from({ length: 1700 }, (_, i) => {
    const disc = i < 1040;
    const r = rand() ** 0.8,
      a = rand() * TAU;
    const z = disc ? normal() * (0.018 + 0.088 * r) : rand();
    return {
      disc,
      r,
      a,
      z,
      intensity: disc ? 0.85 * (1 - r * r * r) : 0.8,
      u: rand(),
      v: rand(),
      phase: rand() * TAU,
      size: 0.65 + rand() ** 4 * 3.8,
      hue: rand() < 0.22 ? 2 : rand() < 0.55 ? 1 : rand() < 0.87 ? 0 : 3,
      dx: 0,
      dy: 0,
    };
  });
  // These additive halos are independent of the orbit and pointer.
  const core = layer(640);
  const halo = core.getContext('2d');
  halo.globalCompositeOperation = 'lighter';
  light(halo, 320, 320, 320, '250,141,63', 0.46);
  light(halo, 320, 320, (320 * 0.14) / 0.29, '255,191,125', 0.74);
  light(halo, 320, 320, (320 * 0.046) / 0.29, '255,247,220', 1);
  const sky = layer(1800, 850);
  const space = sky.getContext('2d');
  space.fillStyle = '#030813';
  space.fillRect(0, 0, sky.width, sky.height);
  space.globalCompositeOperation = 'lighter';
  light(space, 1150, 359, 1080, '14,38,82', 0.75, true);
  light(space, 340, 170, 490, '23,25,65', 0.34, true);
  light(space, 1550, 400, 520, '51,20,38', 0.36, true);
  for (let i = 0; i < 6100; i++) {
    const x = rand() * 1800,
      y = rand() * 850,
      s = rand() ** 6;
    space.fillStyle = i % 8 === 0 ? '#ffe0ba' : '#b2cffa';
    space.globalAlpha = 0.14 + 0.61 * rand();
    space.fillRect(x, y, 0.55 + s, 0.55 + s);
  }
  // The lightweight spiral remains usable if the browser blocks background workers.
  const gas = layer(640);
  let loading = false;
  function buildField() {
    if (loading) return;
    loading = true;
    const c = gas.getContext('2d');
    light(c, 320, 320, 305, '69,107,172', 0.62);
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 8500; i++) {
      const r = rand(),
        a = Math.PI * (i % 2) - 3.21 * Math.log(1 + 6 * r) - 1.04 + normal() * 0.4;
      c.globalAlpha = 0.4 * (1 - r);
      c.drawImage(sprites[(i % 3) * 2], 312 + 300 * r * cos(a), 312 + 300 * r * sin(a), 16, 16);
    }
    const size = width < 600 ? 1024 : 1640;
    try {
      const url = new URL('./nebula.js', scriptUrl);
      url.search = new URL(scriptUrl).search;
      const worker = new Worker(url);
      worker.onmessage = ({ data }) => {
        gas.width = gas.height = size;
        gas.getContext('2d').putImageData(new ImageData(data, size, size), 0, 0);
        worker.terminate();
        request();
      };
      worker.onerror = () => worker.terminate();
      worker.postMessage(size);
    } catch {
      /* Keep the local star clusters. */
    }
  }
  const scriptUrl = document.currentScript.src;
  let width = 0,
    height = 0,
    visible = true,
    raf = 0,
    last = 0,
    clock = 0;
  let aimX = 0,
    aimY = 0,
    px = 0,
    py = 0,
    active = false,
    force = 0;
  let tx = 0,
    ty = 0,
    turn = 0,
    originX = 0,
    originY = 0,
    paused = false,
    lastInput = 0;
  const on = () => cover.classList.contains('starlit') && visible && !document.hidden;
  const still = () => paused || reduce.matches || document.documentElement.dataset.motion === 'off';
  const request = () => {
    if (!raf && on()) raf = requestAnimationFrame(paint);
  };
  function cacheOrigin() {
    if (!on()) return;
    const rect = canvas.getBoundingClientRect();
    originX = rect.left + window.scrollX;
    originY = rect.top + window.scrollY;
  }
  function resize() {
    if (!on()) return;
    cacheOrigin();
    width = cover.clientWidth;
    height = cover.clientHeight;
    if (!width || !height) return;
    const dpr = min(2, devicePixelRatio || 1, Math.sqrt(1850000 / (width * height)));
    if (canvas.width !== Math.round(width * dpr)) canvas.width = Math.round(width * dpr);
    if (canvas.height !== Math.round(height * dpr)) canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildField();
    last = 0;
    request();
  }
  function paint(now) {
    raf = 0;
    if (!on() || !width || !height) return;
    const moving = !still(),
      soft = document.documentElement.dataset.motion === 'soft';
    const urgent = now - lastInput < 180;
    if (moving && last && !urgent && now - last < (soft ? 62 : 31)) {
      request();
      return;
    }
    const dt = last && moving ? min(0.066, (now - last) / 1000) : 0;
    last = now;
    if (moving) clock += dt * (soft ? 0.38 : 1);
    const pull = 1 - exp(-dt * 9),
      ease = 1 - exp(-dt * 14);
    force += ((active ? 1 : 0) - force) * pull;
    tx += ((active ? aimX : 0) - tx) * pull;
    ty += ((active ? aimY : 0) - ty) * pull;
    const power = soft ? 0.46 : 1;
    const mx = tx * power,
      my = ty * power;
    const mobile = matchMediaSmall.matches;
    const radius = mobile ? min(370, width * 0.87) : min(width * 0.53, height * 1.5);
    const cx = width * (mobile ? 0.505 : 0.626) - mx * radius * 0.033;
    const cy = height * (mobile ? 0.34 : 0.413) - my * radius * 0.023;
    const tilt = (mobile ? -0.33 : -0.255) + sin(clock * 0.18) * 0.021 + my * 0.045 + sin(turn * 0.61) * 0.07;
    const squeeze = (mobile ? 0.355 : 0.368) + my * 0.05 + sin(clock * 0.21) * 0.018;
    const spin = clock * 0.022 + turn * 0.59 + mx * 0.054;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(sky, -15 - mx * 4, -14 - my * 3, width + 30, height + 28);
    ctx.globalCompositeOperation = 'lighter';
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);
    ctx.save();
    ctx.scale(1, squeeze);
    ctx.rotate(spin);
    ctx.drawImage(gas, -radius, -radius, radius * 2, radius * 2);
    ctx.restore();
    ctx.scale(1, 0.54);
    const glow = radius * 0.29;
    ctx.drawImage(core, -glow, -glow, 2 * glow, 2 * glow);
    ctx.restore();
    const reach = min(140, width * 0.22);
    if (force > 0.01) light(ctx, px, py, reach * 1.28, '57,132,246', force * 0.34 * power, true);
    const ct = cos(tilt),
      st = sin(tilt);
    const along = Math.sqrt(1 - squeeze * squeeze);
    for (const p of dust) {
      let x, y, z;
      if (p.disc) {
        const a = p.a + spin + (clock * 0.045) / (p.r + 0.36);
        const u = p.r * cos(a),
          v = p.r * sin(a);
        z = v * along + p.z * squeeze;
        const k = radius / (1 - z * 0.24);
        const b = v * squeeze - p.z * along;
        x = cx + k * (u * ct - b * st - z * mx * 0.108);
        y = cy + k * (u * st + b * ct - z * my * 0.079);
      } else {
        z = p.z * 1.9 - 0.63;
        const w = width + 210;
        x = ((((p.u * w + z * (clock * 3.8 - mx * 64 - turn * 106)) % w) + w) % w) - 105;
        y = p.v * (height + 150) - 75 - z * my * 53;
      }
      if (x < -35 || y < -35 || x > width + 35 || y > height + 35) continue;
      const dx = x - px,
        dy = y - py;
      const d2 = dx * dx + dy * dy;
      const close = force > 0.01 && d2 < reach * reach ? (1 - Math.sqrt(d2) / reach) * force * power : 0;
      const drift = close * close * (1 + z * 0.46) * 1.96;
      p.dx += ((dx - dy * 0.89) * drift - p.dx) * ease;
      p.dy += ((dy + dx * 0.89) * drift - p.dy) * ease;
      const blurred = z > 0.83;
      const shine = 0.62 + 0.29 * sin(clock * (0.74 + p.u) + p.phase);
      const alpha = shine * p.intensity;
      ctx.globalAlpha = min(1, (alpha + close * 1.38) * (blurred ? 0.46 : 1));
      const size =
        (2.25 + p.size * 2.7) * (1 + close * 0.93) * (blurred ? 1.45 + 3 * (z - 0.83) : 1 + z * 0.28);
      ctx.drawImage(
        sprites[p.hue * 2 + Number(blurred)],
        x + p.dx - size * 0.5,
        y + p.dy - size * 0.5,
        size,
        size,
      );
    }
    ctx.globalAlpha = 1;
    if (moving) request();
  }
  // Use document coordinates so ordinary scrolling requires no layout reads.
  cover.addEventListener('pointerenter', cacheOrigin);
  cover.addEventListener('pointerdown', cacheOrigin, { capture: true, passive: true });
  cover.addEventListener('pointermove', (e) => {
    if (!on() || still() || !width || e.isPrimary === false) return;
    lastInput = performance.now();
    px = e.pageX - originX;
    py = e.pageY - originY;
    active = px >= 0 && px <= width && py >= 0 && py <= height;
    aimX = (px * 2) / width - 1;
    aimY = (py * 2) / height - 1;
  });
  for (const event of ['pointerleave', 'pointercancel', 'lostpointercapture'])
    cover.addEventListener(event, () => (active = false));
  cover.addEventListener('sky:turn', (e) => {
    // The rail already interpolates the release. A second easing pass here
    // would make the arms trail the labels during a drag.
    turn = e.detail;
    if (still()) return;
    lastInput = performance.now();
  });
  cover.addEventListener('sky:mode', () => {
    active = false;
    resize();
  });
  function sync() {
    pause.hidden = reduce.matches || document.documentElement.dataset.motion === 'off';
    pause.title = paused ? '播放星河' : '暂停星河';
    pause.setAttribute('aria-label', pause.title);
    pause.setAttribute('aria-pressed', String(paused));
    pause.querySelector('path').setAttribute('d', paused ? 'M7 4l12 8-12 8Z' : 'M8 5v14M16 5v14');
    if (still()) {
      active = false;
      force = 0;
      tx = ty = 0;
    }
    last = 0;
    request();
  }
  pause.onclick = () => {
    paused = !paused;
    sync();
  };
  document.getElementById('motion-mode').addEventListener('change', sync);
  reduce.addEventListener?.('change', sync);
  document.addEventListener('visibilitychange', () => {
    active = false;
    request();
  });
  if (window.IntersectionObserver)
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) resize();
    }).observe(cover);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(cover);
  else window.addEventListener('resize', resize);
  sync();
  resize();
})();
