'use strict';
(() => {
  const $ = (id) => document.getElementById(id);
  const reel = $('reel'),
    status = $('feed-message'),
    panel = $('feed-state'),
    refresh = $('feed-refresh');
  const commons = 'Wikimedia Commons';
  const names = new Map([
    [commons, '维基共享资源'],
    ['Flickr', 'Flickr'],
    ['ESA/Hubble', 'ESA / 哈勃'],
    ['Blender Studio', 'Blender 电影'],
  ]);
  const rules = new Map([
    [commons, '网页直连 · 每 15 分钟'],
    ['Flickr', '后台 · 每小时'],
    ['ESA/Hubble', '后台 · 每 12 小时'],
    ['Blender Studio', '每日轮换开放影片的静帧'],
  ]);
  const cache = 'rizhi-feed-v1';
  let api,
    running,
    last = 0,
    checked,
    summary = [],
    signature = '',
    dragging,
    queued = false,
    failed = false,
    lastManual = 0;
  const iso = (s) =>
    !s || !Number.isFinite(Date.parse(s))
      ? '暂无记录'
      : new Date(s).toLocaleString('zh-CN', {
          month: 'numeric',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        });
  function text(tag, str) {
    const el = document.createElement(tag);
    el.textContent = str;
    return el;
  }
  function details() {
    panel.replaceChildren();
    for (const [source, name] of names) {
      const row = summary.find((r) => r?.source === source);
      const seen = source === commons && checked;
      const t = seen?.ok ? seen.at : row?.successAt;
      const bad = (seen || row)?.ok === false || (!seen?.ok && failed);
      const article = document.createElement('div');
      article.append(
        text('b', name),
        text('span', rules.get(source)),
        text('small', (bad ? '暂未连通 · ' : '') + (t ? '上次成功 ' + iso(t) : '等待首次同步')),
      );
      panel.append(article);
    }
    panel.append(
      text(
        'p',
        '打开页面、点击同步，或停留在页面时会直查维基，并读取其他网站最近一次的后台结果。图源可能延迟，新增到图库的照片也可能是较早的作品。点击壁纸下方的署名可查看原作与授权。',
      ),
    );
  }
  function current() {
    const w = api.state();
    return api.filter(w.source === '日知插画' ? 'all' : w.source, w.topic);
  }
  // Mix subject and source. Keep the new arrivals ahead of offline alternatives.
  function lineup(rows) {
    const buckets = new Map();
    for (const p of rows) {
      const k = p.source + p.category;
      if (!buckets.has(k)) buckets.set(k, []);
      buckets.get(k).push(p);
    }
    const out = [];
    for (let i = 0; out.length < rows.length && out.length < 40; i++) {
      for (const group of buckets.values()) if (group[i]) out.push(group[i]);
    }
    return out;
  }
  function changed(force = false) {
    if (!api) return;
    const w = api.state();
    const items = current(),
      fresh = items.filter((p) => api.liveIds.has(p.id));
    $('feed-count').textContent = fresh.length ? '已同步 ' + fresh.length + ' 张' : '本地精选';
    const key = w.source + '|' + w.topic;
    if (force || key !== signature) {
      if (dragging) {
        queued = true;
        return;
      }
      signature = key;
      const incoming = lineup(fresh);
      const fallback = lineup(items.filter((p) => p.local));
      const slide = window.RizhiDay.dayIndex() % Math.max(1, fallback.length);
      fallback.push(...fallback.splice(0, slide));
      const count = Math.min(36, Math.max(fallback.length, incoming.length));
      reel.replaceChildren();
      for (let i = 0; i < count; i++) {
        const item = document.createElement('button');
        function show(p, im) {
          im.alt = '';
          im.draggable = false;
          item.dataset.id = p.id;
          item.title = p.title + ' · ' + p.author + ' / ' + p.source + ' · ' + p.license;
          item.setAttribute('aria-label', '设为壁纸 · ' + item.title);
          item.setAttribute('aria-pressed', String(p.id === api.state().id));
          item.replaceChildren(im, text('span', api.labels[p.category]));
          item.onclick = () => api.apply(p.id);
        }
        const local = fallback[i],
          remote = incoming[i];
        if (local) show(local, api.image(local, true));
        if (remote) {
          // Keep a working local photo in this slot until its online replacement loads.
          const im = api.image(remote, true);
          im.draggable = false;
          if (local) {
            im.alt = '';
            im.className = 'waiting';
            im.onload = () => {
              if (!item.isConnected || dragging || document.activeElement === item || item.matches(':hover'))
                return;
              im.className = '';
              show(remote, im);
            };
            im.addEventListener('unavailable', () => im.remove());
            item.append(im);
          } else {
            show(remote, im);
            im.addEventListener('unavailable', () => {
              item.hidden = true;
            });
          }
        }
        reel.append(item);
      }
      reel.scrollLeft = 0;
    }
    window.RizhiAlbum?.update(key);
    for (const el of reel.children) el.setAttribute('aria-pressed', String(el.dataset.id === w.id));
  }
  function candidates() {
    return [...reel.children]
      .filter((b) => b.firstChild.naturalWidth > 0 && b.dataset.id !== api.state().id)
      .map((b) => b.dataset.id);
  }
  function store() {
    const data = [];
    for (const source of names.keys())
      data.push(
        ...api
          .filter(source, 'all')
          .filter((p) => api.liveIds.has(p.id))
          .slice(0, 100),
      );
    try {
      localStorage.setItem(cache, JSON.stringify({ items: data, sources: summary }));
    } catch {}
  }
  function accept(json) {
    if (!Array.isArray(json?.items)) throw Error('feed');
    const items = json.items.slice(0, 600).map(window.RizhiPhotoSchema.clean).filter(Boolean);
    if (Array.isArray(json.sources)) summary = json.sources.slice(0, 4);
    return api.merge(items);
  }
  async function background() {
    try {
      const r = await fetch('./live.json?t=' + Math.floor(Date.now() / 60000), {
        cache: 'no-store',
        signal: AbortSignal.timeout(11000),
      });
      if (!r.ok) throw Error('network');
      const added = accept(await r.json());
      failed = false;
      return added;
    } catch {
      failed = true;
      return 0;
    }
  }
  async function direct(topic) {
    try {
      const rows = await window.RizhiCommonsFeed.fetch({ topic, signal: AbortSignal.timeout(12500) });
      const added = accept({ items: rows });
      checked = { at: new Date().toISOString(), ok: true };
      return added;
    } catch {
      checked = { ok: false };
      return 0;
    }
  }
  function sync(manual = false, prefs) {
    if (!api || running) return running;
    if (manual && Date.now() - lastManual < 5500) {
      status.textContent = '刚刚已检查，稍后再试';
      return;
    }
    if (manual) lastManual = Date.now();
    last = Date.now();
    const { topic } = prefs || api.state();
    const directTopic = ['nature', 'car', 'street', 'portrait', 'city'].includes(topic) ? topic : 'all';

    refresh.disabled = true;
    status.textContent = '正在检查图源…';

    const update = (added) => {
      // Avoid shifting an active strip under the reader's pointer.
      if (added && (manual || (reel.scrollLeft === 0 && !reel.contains(document.activeElement))))
        changed(true);
      else changed();
      details();
      return added;
    };
    running = Promise.all([background().then(update), direct(directTopic).then(update)])
      .then(([index, online]) => {
        const count = index + online;
        const allFailed = failed && !checked?.ok;
        const partial = failed || !checked?.ok || summary.some((r) => r?.ok === false);
        status.textContent = allFailed
          ? '图源暂时连不上，保留已有壁纸'
          : (partial ? '部分源延迟 · ' : '') +
            (count ? '图库新增 ' + count + ' 张' : '已检查，暂无新图') +
            ' · ' +
            new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
        $('feed-panel').dataset.issue = String(allFailed || partial);
        store();
      })
      .finally(() => {
        refresh.disabled = false;
        running = null;
      });
    return running;
  }
  let pending;
  function requestTopic(prefs) {
    clearTimeout(pending);
    if (!['all', commons].includes(prefs.source) || ['film', 'cosmos'].includes(prefs.topic)) return;
    pending = setTimeout(async () => {
      if (running) await running;
      if (api.state().topic === prefs.topic) sync(false, prefs);
    }, 900);
  }
  function start(cb) {
    api = cb;
    try {
      accept(JSON.parse(localStorage.getItem(cache)));
    } catch {}
    changed();
    details();
    api.icon(refresh, 'refresh');
    refresh.onclick = () => sync(true);
    $('feed-panel').onclick = (e) => {
      panel.hidden = !panel.hidden;
      e.currentTarget.setAttribute('aria-expanded', String(!panel.hidden));
    };
    const move = (dir) =>
      reel.scrollBy({
        left: dir * reel.clientWidth * 0.82,
        behavior: document.documentElement.dataset.motion === 'off' ? 'instant' : 'smooth',
      });
    $('reel-next').onclick = () => move(1);
    $('reel-prev').onclick = () => move(-1);
    reel.onkeydown = (e) => {
      if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      e.preventDefault();
      const items = [...reel.children].filter((b) => !b.hidden);
      items[items.indexOf(e.target) + (e.key === 'ArrowLeft' ? -1 : 1)]?.focus({ preventScroll: false });
    };
    let suppress = false;
    reel.addEventListener(
      'click',
      (e) => {
        if (suppress && e.detail) {
          e.preventDefault();
          e.stopPropagation();
        }
      },
      true,
    );
    reel.onpointerdown = (e) => {
      suppress = false;
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      dragging = { x: e.clientX, left: reel.scrollLeft, id: e.pointerId };
    };
    reel.onpointermove = (e) => {
      if (!dragging || dragging.id !== e.pointerId || !e.buttons) return;
      const dx = e.clientX - dragging.x;
      if (!suppress && Math.abs(dx) < 6) return;
      if (!suppress) {
        reel.setPointerCapture(e.pointerId);
        reel.classList.add('moving');
        suppress = true;
      }
      reel.scrollLeft = dragging.left - dx;
    };
    function release(e) {
      if (!dragging || dragging.id !== e.pointerId) return;
      dragging = null;
      reel.classList.remove('moving');
      if (queued) {
        queued = false;
        changed(true);
      }
    }
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    sync();
    const tick = () => {
      if (!document.hidden && Date.now() - last >= 900000) sync();
    };
    document.addEventListener('visibilitychange', tick);
    setInterval(tick, 60000);
  }
  window.RizhiLive = { start, changed, sync, requestTopic, candidates, current };
})();
