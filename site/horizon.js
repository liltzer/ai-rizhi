'use strict';
// A stationary mountain horizon for the moving, procedural galaxy. No images,
// RAF loop, or frame-by-frame redraw. Only the bottom part needs a backing store.
(() => {
  const ridge = document.getElementById('horizon');
  const ctx = ridge.getContext('2d');
  if (!ctx) return;
  let last = '';
  function draw() {
    const w = ridge.clientWidth,
      h = ridge.clientHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = [w, h, dpr].join('/');
    if (!w || !h || last === size) return;
    last = size;
    ridge.width = Math.round(w * dpr);
    ridge.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    let seed = 9286;
    const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
    const c = w < 806 ? 0.77 : 0.62;
    const at = c * w;
    ctx.save();
    ctx.translate(at, h * 0.7);
    ctx.scale(w * 0.46, h * 0.72);
    const dusk = ctx.createRadialGradient(0, 0.14, 0.02, 0, 0.14, 1.12);
    for (const [n, color] of [
      [0, '#ffd492'],
      [0.16, '#f39766ef'],
      [0.36, '#f27e6570'],
      [0.62, '#ba6ea435'],
      [1, '#967ab000'],
    ])
      dusk.addColorStop(n, color);
    ctx.fillStyle = dusk;
    ctx.fillRect(-3, -2, 6, 4);
    ctx.restore();
    // Distant, thin layers of windblown mist.
    for (let i = 0; i < 110; i++) {
      const x = at + (rand() - 0.5) * w * 0.93;
      const y = (0.4 + rand() * 0.36) * h;
      ctx.fillStyle = 'rgba(255,197,142,' + (0.02 + 0.07 * rand()) + ')';
      ctx.beginPath();
      ctx.ellipse(x, y, w * (0.001 + 0.058 * rand()), 0.2 + 0.46 * rand(), -0.04, 0, Math.PI * 2);
      ctx.fill();
    }
    function pine(x, y, s) {
      ctx.beginPath();
      ctx.moveTo(x, y - s);
      for (const dir of [1, -1]) {
        for (let n = 1; n <= 11; n++) {
          const band = dir === 1 ? n : 12 - n;
          const off = (0.05 + band * 0.012) * dir * s;
          ctx.lineTo(x + off * (0.7 + 0.45 * rand()), y - s + (band * s) / 11);
          ctx.lineTo(x + off * 0.28, y - s + ((band - dir * 0.73) * s) / 11);
        }
        if (dir === 1) ctx.lineTo(x, y + s * 0.18);
      }
      ctx.closePath();
      ctx.fill();
    }
    const colors = ['#645064', '#4a425e', '#2d304c', '#18233b', '#0b1528', '#060e1d'];
    colors.forEach((color, i) => {
      const y0 = 0.64 + i * 0.074;
      const points = new Float32Array(w + 1);
      const layer = (u, amp) => {
        let a = rand() - 0.5,
          b = rand() - 0.5;
        for (let x = 0; x <= w; x++) {
          if (x % u === 0) {
            a = b;
            b = rand() - 0.5;
          }
          points[x] += (a + ((b - a) * (x % u)) / u) * amp;
        }
      };
      for (let x = 0; x <= w; x++) {
        const u = x / w;
        points[x] =
          h *
          (y0 -
            Math.min(0.37, Math.abs(u - c) * 0.85) * (0.7 + 0.32 * Math.cos(i * 2 + u * 8)) +
            0.046 * Math.sin(23 * u + i * 1.1));
      }
      for (let pitch = Math.round(Math.min(w * 0.12, 140)); pitch >= 2; pitch = Math.floor(pitch / 2))
        layer(pitch, Math.pow(pitch, 0.81) * 0.87);
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x++) ctx.lineTo(x, points[x]);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      if (i >= 3)
        for (let x = 1; x < w; x += 1 + rand() * 3.3) {
          const factor = Math.min(1, Math.abs(x / w - c) * 3.2);
          const scale = (i - 2) ** 2 * (rand() ** 3 * 4.6 + 1) * factor;
          pine(x, points[Math.floor(x)] + 1, Math.max(2, scale));
        }
      if (i === 3) {
        for (let j = 0; j < 14; j++) {
          const offset = (rand() - 0.5) * 0.45;
          for (let n = 0; n < 17; n++) {
            const x = Math.floor(at + w * offset + 24 * (rand() - 0.5));
            if (x <= 0 || x >= w) continue;
            const y = points[x] + 2 + rand() * 5;
            ctx.fillStyle = rand() > 0.45 ? '#ffb675' : '#ffe4a6';
            ctx.globalAlpha = rand() * 0.85 + 0.14;
            ctx.fillRect(x, y, rand() * 1.8 + 0.35, 1);
          }
        }
        ctx.globalAlpha = 1;
      }
    });
  }
  new ResizeObserver(draw).observe(ridge);
  draw();
})();
