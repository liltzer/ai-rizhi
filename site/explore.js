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
    gesture = null;
  function read() {
    const title = $('list-title');
    title.setAttribute('tabindex', '-1');
    title.focus({ preventScroll: true });
    $('reading').scrollIntoView({
      behavior: reduced.matches || document.documentElement.dataset.motion === 'off' ? 'instant' : 'smooth',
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
  function layout(offset = 0) {
    const half = narrow.matches ? 1 : 2;
    for (const [i, b] of buttons.entries()) {
      const slot = wrap(i - index + total / 2) - total / 2;
      const extended = Math.abs(slot) > half + 1;
      b.style.setProperty('--slot', slot);
      b.style.setProperty('--strength', Math.min(1, Math.abs(slot + offset)));
      b.hidden = extended;
      b.inert = Math.abs(slot) > half;
      b.setAttribute('aria-current', String(i === index));
      b.tabIndex = i === index ? 0 : -1;
    }
    rail.style.setProperty('--slide', offset);
    $('sky-index').textContent = two(wrap(Math.round(index - offset)) + 1) + ' / ' + two(total);
  }
  layout();
  narrow.addEventListener?.('change', () => layout());
  document.addEventListener('rizhi:view', () => {
    const next = current();
    if (next === index) return;
    position += wrap(next - index + total / 2) - total / 2;
    index = next;
    layout();
    angle(position);
    if (cover.classList.contains('starlit'))
      $('interaction-hint').textContent = '已切换至' + buttons[index].textContent;
  });
  $('sky-prev').onclick = () => choose(wrap(index - 1));
  $('sky-next').onclick = () => choose(wrap(index + 1));
  rail.closest('.sky-row').onkeydown = (e) => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const dest =
      e.key === 'Home' ? 0 : e.key === 'End' ? total - 1 : wrap(index + (e.key === 'ArrowRight' ? 1 : -1));
    choose(dest);
    buttons[index].focus({ preventScroll: true });
  };

  // Capture only once the gesture is horizontal. Taps on names and native vertical
  // scrolling must work without triggering a second navigation on pointerup.
  const fraction = (dx) => Math.sign(dx) * Math.min(1.12, Math.abs(dx) / gesture.pitch);
  const skip = '.cover-tools,.verse-controls,#sky-prev,#sky-next';
  function finish(commit, dx = 0) {
    const g = gesture;
    gesture = null;
    if (!g || !g.horizontal) return;
    cover.classList.remove('sky-dragging');
    if (cover.hasPointerCapture?.(g.id)) cover.releasePointerCapture(g.id);
    const step = commit && Math.abs(dx) >= g.pitch / 2 ? -Math.sign(dx) : 0;
    if (step) choose(wrap(index + step));
    else {
      layout();
      angle(position);
    }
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
      pitch: Math.max(66, Math.min(108, rail.clientWidth / (narrow.matches ? 3 : 5))),
    };
  });
  cover.addEventListener('pointermove', (e) => {
    const g = gesture;
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x,
      dy = e.clientY - g.y;
    if (!g.horizontal) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
      if (Math.abs(dx) < Math.abs(dy) * 1.2) {
        gesture = null;
        return;
      }
      g.horizontal = true;
      cover.setPointerCapture?.(g.id);
      cover.classList.add('sky-dragging');
    }
    layout(fraction(dx));
    angle(position - fraction(dx));
  });
  window.addEventListener('pointerup', (e) => {
    if (gesture?.id === e.pointerId) finish(true, e.clientX - gesture.x);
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
    story: '每日故事',
    novel: '小说',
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
