'use strict';
(() => {
  const $ = (id) => document.getElementById(id);
  const cover = document.querySelector('.cover');
  const rail = $('sky-channels');
  const tabs = [...document.querySelectorAll('.tabs button[data-view]')];
  const total = tabs.length;
  const wrap = (i) => ((i % total) + total) % total;
  const narrow = matchMedia('(max-width: 970px)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const two = (n) => String(n).padStart(2, '0');
  const current = () => tabs.findIndex((t) => t.classList.contains('active'));
  const angle = (value) => cover.dispatchEvent(new CustomEvent('sky:turn', { detail: value }));
  let index = current(),
    position = index,
    frame = 0,
    preview = -1,
    gesture = null;
  const still = () => reduced.matches || document.documentElement.dataset.motion === 'off';
  function read() {
    const title = $('list-title');
    title.setAttribute('tabindex', '-1');
    title.focus({ preventScroll: true });
    $('reading').scrollIntoView({
      behavior: still() ? 'instant' : 'smooth',
    });
  }
  function choose(i) {
    if (i !== index) tabs[i].click();
  }
  // Derive names and order from the actual reader tabs. Counts are separate spans.
  const buttons = tabs.map((tab, i) => {
    const b = document.createElement('button');
    b.dataset.channel = tab.dataset.view;
    b.textContent = tab.firstChild.textContent.trim();
    b.onclick = () => {
      choose(i);
      read();
    };
    rail.append(b);
    return b;
  });
  // The fixed scale gives every section a single tap target, even on a phone.
  const scale = cover.querySelector('.sky-scale');
  const short = {
    all: '今日',
    ai: 'AI',
    games: '游戏',
    books: '故事',
    discover: '开源',
    tools: '工具',
    income: '变现',
    contests: '比赛',
  };
  const jumps = buttons.map((button, i) => {
    const b = document.createElement('button');
    b.dataset.skyJump = button.dataset.channel;
    b.textContent = short[button.dataset.channel] || button.textContent;
    b.title = button.textContent;
    b.setAttribute('aria-label', '切换至' + b.title);
    b.onclick = () => choose(i);
    scale.append(b);
    return b;
  });
  const counter = $('sky-index');
  const distance = (dx) => wrap(dx + total / 2) - total / 2;
  function mark() {
    buttons.forEach((button, i) => {
      button.setAttribute('aria-current', String(i === index));
      jumps[i].setAttribute('aria-pressed', String(i === index));
      jumps[i].tabIndex = button.tabIndex = i === index ? 0 : -1;
    });
  }
  function layout(at) {
    position = at;
    const half = narrow.matches ? 1 : 2;
    const nearest = wrap(Math.round(at));
    if (preview !== nearest) {
      jumps[preview]?.classList.remove('selected');
      jumps[nearest].classList.add('selected');
      preview = nearest;
      counter.textContent = two(nearest + 1) + ' / ' + two(total);
    }
    // Wrap only out of sight. Each name follows the pointer at its true slot
    // width, including when a single drag crosses the last/first boundary.
    buttons.forEach((b, i) => {
      const slot = distance(i - at);
      const outside = Math.abs(slot) > half + 1;
      b.toggleAttribute('inert', outside);
      if (outside) return;
      const weight = Math.min(1, Math.abs(slot));
      b.style.transform = `translate3d(${(slot - 0.5) * 100}%,0,0) scale(${1 - 0.29 * weight})`;
      b.style.opacity = 1 - 0.28 * weight;
    });
  }
  function settle() {
    cancelAnimationFrame(frame);
    const from = position;
    const delta = distance(index - from);
    const start = performance.now();
    const instant = still() || Math.abs(delta) > 1.5 || Math.abs(delta) < 0.01;
    const duration = Math.min(180, 100 + 65 * Math.abs(delta));
    function step(now) {
      const t = instant ? 1 : Math.max(0, Math.min(1, (now - start) / duration));
      // Follow the pointer directly. Only ease the last fraction of a turn on release.
      layout(from + delta * (1 - (1 - t) ** 3 + 1.55 * t * (1 - t) ** 2));
      angle(position);
      frame = t < 1 ? requestAnimationFrame(step) : 0;
    }
    if (instant) step(start);
    else frame = requestAnimationFrame(step);
  }
  mark();
  layout(position);
  narrow.addEventListener?.('change', () => layout(position));
  document.addEventListener('rizhi:view', () => {
    const next = current();
    if (next === index) return;
    index = next;
    mark();
    settle();
    if (cover.classList.contains('starlit'))
      $('interaction-hint').textContent = '已切换至' + buttons[index].textContent;
  });
  $('sky-prev').onclick = () => choose(wrap(index - 1));
  $('sky-next').onclick = () => choose(wrap(index + 1));
  rail.closest('.sky-rail').onkeydown = (e) => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const dest =
      e.key === 'Home' ? 0 : e.key === 'End' ? total - 1 : wrap(index + (e.key === 'ArrowRight' ? 1 : -1));
    choose(dest);
    (scale.contains(e.target) ? jumps : buttons)[index].focus({ preventScroll: true });
  };

  // Only horizontal movement takes capture. Vertical scrolling stays native.
  // Preview at display cadence and render the reader just once on release.
  const skip = '.cover-tools,.verse-controls,#sky-prev,#sky-next';
  function finish(commit, dx = 0, time = 0) {
    const g = gesture;
    gesture = null;
    if (!g || !g.horizontal) return;
    cover.classList.remove('sky-dragging');
    if (cover.hasPointerCapture?.(g.id)) cover.releasePointerCapture(g.id);
    if (commit) {
      if (frame) layout(g.at);
      const flick = Math.abs(dx) >= 20 && Math.abs(dx) / Math.max(1, time - g.time) >= 0.2;
      const count = Math.round(Math.abs(dx) / g.pitch) || Number(flick);
      const dest = wrap(index - Math.sign(dx) * count);
      if (dest !== index) return choose(dest);
    }
    settle();
  }
  cover.addEventListener('pointerdown', (e) => {
    if (gesture) {
      finish(false);
      return;
    }
    if (
      !cover.classList.contains('starlit') ||
      e.button !== 0 ||
      e.isPrimary === false ||
      e.target.closest(skip)
    )
      return;
    gesture = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      time: e.timeStamp,
      pitch: Math.max(76, rail.getBoundingClientRect().width / (narrow.matches ? 3 : 5)),
    };
  });
  cover.addEventListener(
    'pointermove',
    (e) => {
      const g = gesture;
      if (!g || e.pointerId !== g.id) return;
      const dx = e.clientX - g.x,
        dy = e.clientY - g.y;
      if (!g.horizontal) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < (e.pointerType === 'touch' ? 7 : 4)) return;
        if (Math.abs(dx) < Math.abs(dy) * 1.15) {
          gesture = null;
          return;
        }
        g.horizontal = true;
        cover.setPointerCapture?.(g.id);
        cover.classList.add('sky-dragging');
        cancelAnimationFrame(frame);
        frame = 0;
        g.start = position + distance(index - position);
      }
      g.at = g.start - dx / g.pitch;
      angle(g.at);
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0;
          layout(g.at);
        });
    },
    { passive: true },
  );
  window.addEventListener('pointerup', (e) => {
    if (gesture?.id === e.pointerId) finish(true, e.clientX - gesture.x, e.timeStamp);
  });
  for (const type of ['pointercancel', 'lostpointercapture'])
    cover.addEventListener(type, (e) => {
      if (gesture?.id === e.pointerId && (type === 'pointercancel' || e.target === cover)) finish(false);
    });
  window.addEventListener('blur', () => finish(false));

  const menu = $('sky-links'),
    trigger = $('sky-directory');
  function toggleMenu(open) {
    menu.hidden = !open;
    trigger.setAttribute('aria-expanded', String(open));
  }
  for (const [kind, label] of Object.entries({
    model: '开源模型',
    workflow: '工作流',
    software: 'GitHub 工具',
    space: '在线体验',
    ai: 'AI 资讯',
    world: '国内外要闻',
    games: '主机与 PC',
    films: '电影',
    story: '故事馆',
    income: 'AI 变现',
    contests: 'AI 比赛',
    novel: '网文追更',
  })) {
    const b = document.createElement('button');
    b.dataset.explore = kind;
    b.textContent = label;
    b.onclick = () => {
      toggleMenu(false);
      document.dispatchEvent(new CustomEvent('rizhi:explore', { detail: { kind } }));
    };
    menu.append(b);
  }
  trigger.onclick = () => toggleMenu(menu.hidden);
  document.addEventListener('pointerdown', (e) => {
    if (!menu.hidden && !e.target.closest('.sky-menu')) toggleMenu(false);
  });
  document.addEventListener('focusin', (e) => {
    if (!menu.hidden && !e.target.closest('.sky-menu')) toggleMenu(false);
  });
  document.addEventListener('keydown', (e) => {
    if (!menu.hidden && e.key === 'Escape') {
      toggleMenu(false);
      trigger.focus();
    }
  });
  $('explore-enter').onclick = () => window.RizhiAtlas.random();
  window.RizhiGallery?.icon(trigger, 'grid');
  window.RizhiGallery?.icon($('explore-enter'), 'shuffle');

  const toggle = $('sky-switch');
  function mode(show) {
    finish(false);
    toggleMenu(false);
    cover.classList.toggle('starlit', show);
    toggle.setAttribute('aria-pressed', String(show));
    toggle.textContent = show ? '摄影壁纸' : '星河导航';
    toggle.title = show ? '切换到摄影壁纸' : '切换到星河导航';
    toggle.setAttribute('aria-label', toggle.title);
    window.RizhiGallery?.icon(toggle, show ? 'image' : 'compass');
    cover.dispatchEvent(new Event('sky:mode'));
  }
  let enabled = true;
  try {
    enabled = localStorage.getItem('rizhi-cover-v2') !== 'off';
  } catch {}
  mode(enabled);
  toggle.onclick = () => {
    enabled = !enabled;
    mode(enabled);
    try {
      localStorage.setItem('rizhi-cover-v2', enabled ? 'on' : 'off');
    } catch {}
  };
})();
