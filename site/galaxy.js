'use strict';
(() => {
  const stage = document.querySelector('.signal-art'),
    cover = stage.closest('.cover');
  const toggle = document.getElementById('sky-switch'),
    canvas = document.getElementById('galaxy'),
    ctx = canvas.getContext('2d');
  let enabled = false;
  try {
    enabled = localStorage.getItem('rizhi-sky') === 'on';
  } catch {}
  function switchSky(value) {
    enabled = value;
    cover.classList.toggle('starlit', value);
    toggle.setAttribute('aria-pressed', String(value));
    toggle.textContent = value ? '看壁纸' : '栏目导航';
    window.RizhiGallery?.icon(toggle, value ? 'image' : 'compass');
    toggle.setAttribute('aria-label', value ? '看壁纸，隐藏星图导航' : '打开星图导航');
  }
  switchSky(enabled);
  toggle.addEventListener('click', () => {
    switchSky(!enabled);
    try {
      localStorage.setItem('rizhi-sky', enabled ? 'on' : 'off');
    } catch {}
    if (ctx) resize();
  });
  if (!ctx) return;
  const tau = Math.PI * 2,
    reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const rich = () => document.documentElement.dataset.motion === 'rich' && !reduce.matches;
  let seed = 98;
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const noise = () => rand() + rand() + rand() + rand() - 2;
  function light(c, x, y, r, rgb, alpha) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    for (const [at, p] of [
      [0, 1],
      [0.28, 0.49],
      [0.65, 0.125],
      [1, 0],
    ])
      g.addColorStop(at, 'rgba(' + rgb + ',' + p * alpha + ')');
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Pre-render the star clouds and dust lanes once. Navigation only shifts
  // the layers and the near stars, without re-sampling the texture.
  function makeCloud() {
    const texture = document.createElement('canvas');
    texture.width = 2250;
    texture.height = 850;
    const c = texture.getContext('2d');
    const path = (x) => 1020 - x * 0.55 + 35 * Math.sin(x / 215);
    const field = Float32Array.from({ length: 65536 }, () => rand());
    const sample = (x, y) => {
      const i = Math.floor(x),
        j = Math.floor(y),
        u = x - i,
        v = y - j;
      const a = u * u * (3 - 2 * u),
        b = v * v * (3 - 2 * v);
      const row = (j & 255) * 256,
        next = ((j + 1) & 255) * 256,
        left = i & 255,
        right = (i + 1) & 255;
      return (
        (1 - b) * ((1 - a) * field[row + left] + a * field[row + right]) +
        b * ((1 - a) * field[next + left] + a * field[next + right])
      );
    };
    const layer = document.createElement('canvas');
    layer.width = 1125;
    layer.height = 425;
    const l = layer.getContext('2d'),
      pixels = l.createImageData(layer.width, layer.height);
    for (let i = 0; i < layer.width; i++) {
      const x = i * 2,
        axis = path(x),
        heat = Math.exp(-(((x - 1270) / 270) ** 2)),
        blue = Math.min(1, Math.max(0, (x - 800) / 540));
      for (let j = 0; j < layer.height; j++) {
        const y = j * 2;
        const d = y - axis + 130 * (sample(x * 0.004, y * 0.005) - 0.5);
        const dist = (d * d) / 36000;
        if (dist > 6) continue;
        let cloud = 0,
          amp = 0.51;
        for (let f = 0.006; f < 0.26; f *= 2.13) {
          cloud += amp * sample((x + y * 0.63) * f, (y - x * 0.23) * f);
          amp *= 0.61;
        }
        const a = Math.max(0, cloud - 0.26);
        const dust = 0.98 - 0.78 * Math.exp(-((d / 25) ** 2));
        const energy = Math.exp(-dist) * dust * (0.14 + 1.37 * a * a);
        const k = (j * layer.width + i) * 4;
        pixels.data[k] = 60 + blue * 89 + heat * 112 + a * 28;
        pixels.data[k + 1] = 175 - blue * 56 + heat * 12 + a * 50;
        pixels.data[k + 2] = 241 - heat * 91;
        pixels.data[k + 3] = Math.min(217, energy * 198);
      }
    }
    l.putImageData(pixels, 0, 0);
    c.drawImage(layer, 0, 0, 2250, 850);
    c.globalCompositeOperation = 'lighter';
    light(c, 1300, 315, 378, '247,169,116', 0.22);
    light(c, 822, 512, 368, '82,227,249', 0.17);
    for (let i = 0; i < 31000; i++) {
      const x = rand() * 2250,
        y = path(x) + noise() * 225;
      const r = rand() ** 5 * 1.5 + 0.48;
      c.fillStyle = i % 5 === 0 ? '#ffdc9d' : '#cddfff';
      c.globalAlpha = rand() ** 2 * 0.8;
      c.fillRect(x, y, r, r);
    }
    return texture;
  }
  const stars = Array.from({ length: 460 }, () => [rand(), rand(), 0.32 + rand() ** 6 * 1.18, rand() * tau]);
  let texture,
    w = 0,
    h = 0,
    visible = true,
    frame = 0,
    last = 0,
    elapsed = 0,
    shift = 0,
    parallax = 0,
    aim = 0,
    meteors = [],
    next = 2300;
  function request() {
    if (!frame && visible && enabled && !document.hidden && w) frame = requestAnimationFrame(draw);
  }
  function resize() {
    const r = canvas.getBoundingClientRect();
    w = r.width;
    h = r.height;
    aim = parallax = 0;
    if (!w) return;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * scale;
    canvas.height = h * scale;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    request();
  }
  function meteor(x, y) {
    meteors.push({ x, y, start: elapsed });
    meteors = meteors.slice(-5);
    request();
  }
  function draw(time) {
    frame = 0;
    if (!enabled || !w || !visible || document.hidden) return;
    const animate = rich(),
      dt = animate ? Math.min(64, time - last) : 0;
    if (animate && dt < 33) {
      request();
      return;
    }
    if (!texture) texture = makeCloud();
    elapsed += dt;
    last = time;
    parallax = animate ? parallax + (aim - parallax) * 0.1 : 0;
    ctx.clearRect(0, 0, w, h);
    const drift = animate ? Math.sin(shift * 0.4) * 35 + Math.sin(elapsed * 0.00014) * 8 : 0;
    ctx.globalAlpha = 0.88;
    const span = Math.max(w * 1.2, h * 2);
    ctx.drawImage(texture, (w - span) / 2 + drift + parallax * 9, -10, span, h * 0.97);
    ctx.globalAlpha = 1;
    const haze = ctx.createLinearGradient(0, h * 0.55, 0, h * 0.98);
    haze.addColorStop(0, '#ffc58800');
    haze.addColorStop(0.6, '#ffb67330');
    haze.addColorStop(1, '#ffa77900');
    ctx.fillStyle = haze;
    ctx.fillRect(0, h * 0.55, w, h * 0.45);
    for (const [u, v, r, p] of stars) {
      const x = (((u * w + (animate ? (parallax * 18 + shift * 33) * r : 0)) % w) + w) % w,
        y = v * h;
      ctx.globalAlpha = (0.72 + 0.28 * Math.sin(elapsed * 0.0012 + p)) * Math.min(1, (1 - v) * 5);
      if (r > 1.43) {
        light(ctx, x, y, 9, '153,218,255', 0.5);
        ctx.fillStyle = '#e1f4ff';
        ctx.fillRect(x - 4, y - 0.45, 8, 0.9);
        ctx.fillRect(x - 0.45, y - 5, 0.9, 10);
      }
      ctx.fillStyle = p > 4 ? '#ffe4c9' : '#d6e9ff';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, tau);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (!animate) {
      meteors = [];
      return;
    }
    if (elapsed > next) {
      meteor(w * (0.21 + 0.46 * rand()), h * (0.13 + 0.55 * rand()));
      next = elapsed + 4100 + rand() * 2200;
    }
    meteors = meteors.filter((m) => elapsed - m.start < 950);
    for (const m of meteors) {
      const t = (elapsed - m.start) / 950,
        x = m.x + 190 * t,
        y = m.y - 85 * t;
      ctx.globalAlpha = Math.sin(t * Math.PI);
      const g = ctx.createLinearGradient(x - 120, y + 54, x, y);
      g.addColorStop(0, '#83bbff00');
      g.addColorStop(1, '#ffeed3');
      ctx.strokeStyle = g;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x - 120, y + 54);
      ctx.lineTo(x, y);
      ctx.stroke();
      light(ctx, x, y, 8, '255,239,194', 0.95);
    }
    ctx.globalAlpha = 1;
    request();
  }
  stage.addEventListener('mapmove', (e) => {
    shift = e.detail.offset;
    request();
  });
  cover.addEventListener('pointermove', (e) => {
    if (!enabled || !w || !rich()) return;
    aim = (e.clientX - cover.getBoundingClientRect().left) / w - 0.5;
    request();
  });
  cover.addEventListener('pointerleave', () => {
    aim = 0;
  });
  cover.addEventListener('pointerdown', (e) => {
    if (!enabled || !w || !rich() || e.target.closest('.cover-tools,.verse-controls')) return;
    const r = canvas.getBoundingClientRect();
    meteor(e.clientX - r.left, e.clientY - r.top);
  });
  document.getElementById('motion-mode').addEventListener('change', request);
  reduce.addEventListener?.('change', request);
  document.addEventListener('visibilitychange', request);
  if (window.IntersectionObserver)
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      request();
    }).observe(cover);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(cover);
  else window.addEventListener('resize', resize);
  resize();
})();
