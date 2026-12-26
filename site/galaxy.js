'use strict';
(() => {
  let canvas = document.getElementById('galaxy');
  const cover = canvas.closest('.cover');
  const pause = document.getElementById('sky-pause');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const matchMediaSmall = matchMedia('(max-width:805px)');
  const TAU = 2 * Math.PI;
  const { sin, cos, min, exp } = Math;
  const channels = document.querySelectorAll('.tabs [data-view]').length;
  const maxStars = 112000;
  // Persist the orbit elements only. No projected positions or image data are stored.
  function orbits() {
    let seed = 73187;
    const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const normal = () => (rand() + rand() + rand() + rand() - 2) * 1.73;
    const data = new Float32Array(maxStars * 8);
    for (let i = 0; i < maxStars; i++) {
      const j = i * 8,
        group = rand();
      const field = group < 0.063,
        core = group < 0.2,
        halo = group < 0.26;
      const r = core ? 0.205 * rand() ** 1.45 : 1.21 * rand() ** 0.89;
      const height = core ? 0.51 * r : halo ? 0.18 : 0.012 + 0.045 * r;
      data[j] = field ? rand() : r;
      data[j + 1] = field ? rand() : rand() * TAU;
      data[j + 2] = field ? rand() ** 2.2 : normal() * height;
      // Smooth, near-solid rotation at the nucleus, flatter orbital speeds further out.
      data[j + 3] = (0.066 + 0.008 * normal()) / Math.sqrt(r * r + 0.014);
      data[j + 4] = field ? rand() ** 6 : rand() ** 5 * (core ? 0.53 : 0.84);
      data[j + 5] = !field && core ? 0.68 + rand() * 0.32 : rand() ** 1.6;
      data[j + 6] = rand() * TAU;
      data[j + 7] = field ? 3 : core ? 2 : halo ? 1 : 0;
    }
    return data;
  }
  function renderer(gl) {
    const src = window.galaxyShaders;
    function program(v, f, attributes, vertices) {
      const p = gl.createProgram();
      function compile(type, source) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
        gl.attachShader(p, shader);
        gl.deleteShader(shader);
      }
      compile(gl.VERTEX_SHADER, v);
      compile(gl.FRAGMENT_SHADER, f);
      attributes.forEach((name, i) => gl.bindAttribLocation(p, i, name));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
      const uniforms = ['view', 'centre', 'camera', 'pointer'].map((k) => gl.getUniformLocation(p, k));
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
      return (params) => {
        const { width, height, time, dpr, cx, cy, radius, spin, roll, pitch, mx, my, px, py, force } = params;
        gl.useProgram(p);
        gl.uniform4f(uniforms[0], width, height, time, dpr);
        gl.uniform4f(uniforms[1], cx, cy, radius, spin);
        gl.uniform4f(uniforms[2], roll, pitch, mx, my);
        gl.uniform4f(uniforms[3], px, py, min(172, width * 0.3), force);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      };
    }
    const background = program(
      src.skyVertex,
      src.skyFragment,
      ['corner'],
      new Float32Array([-1, -1, 3, -1, -1, 3]),
    );
    const stars = program(src.starVertex, src.starFragment, ['orbit', 'light'], orbits());
    gl.disable(gl.DEPTH_TEST);
    gl.enableVertexAttribArray(0);
    gl.blendFunc(gl.ONE, gl.ONE);
    return (params) => {
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      background(params);
      gl.disableVertexAttribArray(1);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.disable(gl.BLEND);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      stars(params);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0);
      gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16);
      gl.enable(gl.BLEND);
      gl.drawArrays(gl.POINTS, 0, params.mobile ? 42000 : maxStars);
    };
  }

  let draw,
    lost = false;
  function setup() {
    let gl;
    try {
      gl = canvas.getContext('webgl', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: 'low-power',
      });
      if (gl) {
        draw = renderer(gl);
        canvas.dataset.renderer = 'webgl';
        return;
      }
    } catch (error) {
      console.warn('星河将使用逐点绘制', error.message);
      // A canvas which has already created a WebGL context can't be used for 2D.
      if (gl) {
        const other = canvas.cloneNode(false);
        canvas.replaceWith(other);
        canvas = other;
      }
    }
    draw = window.createGalaxyFallback?.(canvas);
    canvas.dataset.renderer = 'canvas2d';
  }
  setup();
  if (!draw) {
    pause.hidden = true;
    return;
  }
  let dpr = 1,
    width = 0,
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
  const on = () => !lost && cover.classList.contains('starlit') && visible && !document.hidden;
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
    dpr =
      canvas.dataset.renderer === 'canvas2d'
        ? min(devicePixelRatio || 1, 1.5, Math.sqrt(390000 / (width * height)))
        : min(2, devicePixelRatio || 1, Math.sqrt(1580000 / (width * height)));
    if (canvas.width !== Math.round(width * dpr)) canvas.width = Math.round(width * dpr);
    if (canvas.height !== Math.round(height * dpr)) canvas.height = Math.round(height * dpr);

    last = 0;
    request();
  }
  function paint(now) {
    raf = 0;
    if (!on() || !width || !height) return;
    const moving = !still(),
      soft = document.documentElement.dataset.motion === 'soft';
    const urgent = now - lastInput < 180;
    if (moving && last && !urgent && now - last < (soft ? 62 : 29)) {
      request();
      return;
    }
    const dt = last && moving ? min(0.066, (now - last) / 1000) : 0;
    last = now;
    if (moving) clock += dt * (soft ? 0.38 : 1);
    const pull = 1 - exp(-dt * 15);
    force += ((active ? 1 : 0) - force) * pull;
    tx += ((active ? aimX : 0) - tx) * pull;
    ty += ((active ? aimY : 0) - ty) * pull;
    const power = soft ? 0.46 : 1;
    const mx = tx * power,
      my = ty * power;

    const mobile = matchMediaSmall.matches;
    const radius = mobile ? min(388, width * 0.77) : min(width * 0.46, height * 1.32);
    const orbit = (turn * TAU) / channels;
    const cx = width * (mobile ? 0.68 : 0.686) - mx * radius * 0.031;
    const cy = height * (mobile ? 0.27 : 0.384) - my * radius * 0.036;
    const roll = (mobile ? -0.31 : -0.236) + sin(clock * 0.17) * 0.028 + my * 0.049 + sin(orbit) * 0.095;
    const pitch = Math.max(0.229, 0.404 + my * 0.168 + sin(clock * 0.205) * 0.044 + 0.085 * sin(orbit * 2));
    const spin = clock * 0.037 + orbit + mx * 0.162;
    draw({
      width,
      height,
      dpr,
      cx,
      cy,
      radius,
      roll,
      pitch,
      spin,
      time: clock,
      mx,
      my,
      px,
      py,
      force: force * power,
      mobile,
    });
    if (moving) request();
  }
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lost = true;
    cancelAnimationFrame(raf);
    raf = 0;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false;
    setup();
    resize();
  });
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
    if (still()) return;
    turn = e.detail;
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
    if (still()) active = false;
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
