'use strict';
(() => {
  const $ = (id) => document.getElementById(id);
  const el = (tag, text, cls) => {
    const n = document.createElement(tag);
    if (text) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  };
  const paths = {
    heart:
      'M20.8 4.9a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8L12 21.4l8.8-8.7a5.5 5.5 0 0 0 0-7.8Z',
    shuffle: 'M3 5h2c6 0 8 14 14 14h2m-4-4 4 4-4 4M3 19h2c2 0 3-2 4-3m6-8c1-2 2-3 4-3h2m-4-4 4 4-4 4',
    expand: 'M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5',
    compass: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M16 8l-2.5 5.5L8 16l2.5-5.5L16 8Z',
    stars: 'm11 3 2.6 6.4L20 12l-6.4 2.6L11 21l-2.6-6.4L2 12l6.4-2.6L11 3Zm8-2v6m-3-3h6',
    history: 'M3 4v6h6M3 10a9 9 0 1 1 2 8m7-11v5l3 2',
    image: 'M4 4h16v16H4zM4 17l5-5 4 4 3-3 4 4M15 9a1 1 0 1 0 0-.01',
    grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    search: 'M16 16l5 5M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z',
    theme: 'M21 12a9 9 0 1 0-18 0 9 9 0 1 0 18 0M12 3v18M15 4v16m3-15v14',
    refresh: 'M20 4v6h-6m6 0a8.5 8.5 0 1 0 0 5',
  };
  function icon(parent, key) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'journal-icon');
    const path = document.createElementNS(svg.namespaceURI, 'path');
    path.setAttribute('d', paths[key]);
    svg.append(path);
    parent.prepend(svg);
  }
  const swatch = $('authored-color');
  swatch.checked = document.documentElement.dataset.color === 'site';
  swatch.onchange = () => {
    const value = swatch.checked ? 'site' : 'system';
    document.documentElement.dataset.color = value;
    try {
      localStorage.setItem('rizhi-color', value);
    } catch {}
  };
  for (const [id, key] of Object.entries({
    'wall-view': 'expand',
    'wall-like': 'heart',
    'wall-next': 'shuffle',
    'wall-history': 'history',
    'wall-library': 'grid',
  }))
    icon($(id), key);
  const search = document.querySelector('.search span');
  search.textContent = '';
  icon(search, 'search');
  $('themes').firstChild.textContent = '';
  icon($('themes'), 'theme');
  $('sync').querySelector('span').remove();
  icon($('sync'), 'refresh');

  const labels = {
    all: '全部题材',
    nature: '自然风光',
    street: '人文摄影',
    car: '跑车',
    portrait: '女性人像',
    film: '电影静帧',
    city: '城市建筑',
    cosmos: '浩瀚宇宙',
  };
  const legacy = '日知插画',
    catalog = new Map();
  const photos = [],
    sources = new Set();
  const addresses = new Map([
    ['Wikimedia Commons', 'https://commons.wikimedia.org/wiki/Commons:Featured_pictures'],
    ['Flickr', 'https://www.flickr.com/creativecommons/'],
    ['Blender Studio', 'https://studio.blender.org/films/'],
    ['ESA/Hubble', 'https://esahubble.org/images/archive/top100/'],
  ]);
  const ready = Promise.allSettled(
    ['commons', 'open', 'film', 'sky'].map(async (file) => {
      const result = await fetch('./photos/' + file + '.json?v=20261216-r12', {
        signal: AbortSignal.timeout?.(15000),
      });
      if (!result.ok) throw new Error(file);
      return result.json();
    }),
  ).then((results) => {
    const seen = new Set();
    for (const r of results) {
      if (r.status !== 'fulfilled' || !Array.isArray(r.value)) continue;
      for (const p of r.value) {
        if (
          !p?.id ||
          !labels[p.category] ||
          !p.source ||
          !p.author ||
          !p.license ||
          seen.has(p.url) ||
          catalog.has(p.id)
        )
          continue;
        seen.add(p.url);
        catalog.set(p.id, p);
        photos.push(p);
        sources.add(p.source);
      }
    }
    return photos.length;
  });
  function link(text, url) {
    const a = el('a', text);
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  }
  function credit(p, full = false) {
    const span = el('span', null, 'byline');
    span.append(link(p.source + ' · ' + p.author, p.page), link(p.license, p.licenseUrl));
    const title =
      p.originalTitle ||
      (p.source === 'Wikimedia Commons'
        ? decodeURIComponent(p.page.split('/wiki/File:').pop()).replaceAll('_', ' ')
        : '');
    if (title) span.title = title;
    if (full && title && title !== p.title) span.prepend(el('span', title));
    return span;
  }
  function image(p, small = false) {
    const img = el('img');
    img.alt = p.title;
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.style.objectPosition = p.position || (p.category === 'portrait' ? '50% 34%' : '50% 50%');
    if (small) img.loading = 'lazy';
    const variants = [
      ...new Set(
        [small && (p.local ? 'photos/previews/' + p.id + '.webp' : p.thumb), p.local, p.url, p.thumb].filter(
          Boolean,
        ),
      ),
    ];
    img.onerror = () => {
      if (variants.length) img.src = variants.shift();
      else {
        img.alt = '图片暂时无法加载';
        img.classList.add('unavailable');
        img.dispatchEvent(new Event('unavailable'));
      }
    };
    img.src = variants.shift();
    return img;
  }
  const liveIds = new Set();
  // Past favorites stay accessible without counting as fresh feed items.
  function restorePhotos(rows) {
    for (const p of rows) if (!catalog.has(p.id)) catalog.set(p.id, p);
  }
  function merge(rows) {
    const newPhotos = [];
    const urls = new Set(photos.map((p) => p.url));
    for (const p of rows) {
      if (liveIds.has(p.id) || catalog.get(p.id)?.local || urls.has(p.url)) continue;
      urls.add(p.url);
      liveIds.add(p.id);
      catalog.set(p.id, p);
      sources.add(p.source);
      newPhotos.push(p);
    }
    if (!newPhotos.length) return 0;
    photos.unshift(...newPhotos);
    // Keep a bounded rolling window even in a tab left open for days.
    const counts = new Map(),
      current = api.state();
    const keep = new Set([current.id, ...current.likes, ...current.history.map((x) => x.id)]);
    for (const p of photos) {
      if (!liveIds.has(p.id)) continue;
      const n = (counts.get(p.source) || 0) + 1;
      counts.set(p.source, n);
      if (n <= 180 || keep.has(p.id) || modal.open) continue;
      liveIds.delete(p.id);
      if (!document.querySelector('[data-id="' + p.id + '"]')) catalog.delete(p.id);
    }
    const next = photos.filter((p) => p.local || liveIds.has(p.id));
    photos.splice(0, photos.length, ...next);

    for (const select of [dock, $('gallery-source')]) {
      if (![...sources].every((name) => [...select.options].some((o) => o.value === name))) {
        const value = select.value;
        sourceOptions(select, select === dock);
        select.value = value || 'all';
      }
    }
    $('wall-library').disabled = false;
    $('wall-library').lastElementChild.textContent = '浏览图库 · ' + photos.length;
    for (const opt of $('gallery-topic').options) {
      const count = filter('all', opt.value).length;
      opt.textContent = labels[opt.value] + ' · ' + count;
      const b = $('wall-topics').querySelector('[data-topic="' + opt.value + '"]');
      if (b) b.title = labels[opt.value] + ' · ' + count + ' 张';
    }
    if (modal.open && $('live-only').getAttribute('aria-pressed') === 'true' && !items.length)
      browse('source');
    return newPhotos.length;
  }
  const filter = (source, topic) =>
    photos.filter(
      (p) => (source === 'all' || p.source === source) && (topic === 'all' || p.category === topic),
    );
  function combo(source, topic, changed) {
    if (source !== legacy && !sources.has(source)) source = 'all';
    if (!Object.hasOwn(labels, topic)) topic = 'all';
    if (!filter(source, topic).length) {
      if (changed === 'topic') source = 'all';
      else topic = 'all';
    }
    return { source, topic };
  }
  const mix = (list) => {
    for (let i = list.length - 1; i > 0; i--) {
      const k = Math.floor(Math.random() * (i + 1));
      [list[i], list[k]] = [list[k], list[i]];
    }
    return list;
  };
  // Interleave subjects instead of grouping by first site in the manifest.
  function arranged(source, topic) {
    const groups = new Map();
    const subset = filter(source, topic);
    for (const p of subset) {
      const key = topic === 'all' ? p.category : p.source;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(p);
    }
    const list = [];
    for (let i = 0; list.length < subset.length; i++) {
      for (const group of groups.values()) if (group[i]) list.push(group[i]);
    }

    return list;
  }
  function daily(s, day) {
    const list = arranged(s.source, s.topic);
    const fresh = list.filter((p) => liveIds.has(p.id) && !s.recent?.includes(p.id));
    if (fresh.length) return fresh[day % fresh.length].id;
    if (!list.length) return;
    const start = Math.max(
      0,
      list.findIndex((p) => p.id === featured.nature),
    );
    const index = day - Date.UTC(2026, 11, 16) / 86400000 + start;
    return list[((index % list.length) + list.length) % list.length].id;
  }
  // The least recently used end of this global list also covers overlapping filters.
  function sequence(s, prefs, preferred) {
    const pool = mix(filter(prefs.source, prefs.topic));
    const rank = new Map(s.recent.map((key, i) => [key, i]));
    const score = (p) => (p.id === s.id ? -2 : (rank.get(p.id) ?? Infinity));
    pool.sort((a, b) => score(b) - score(a) || Number(liveIds.has(b.id)) - Number(liveIds.has(a.id)));
    const list = pool.map((p) => p.id);
    if (preferred) return [preferred, ...list.filter((id) => id !== preferred)];
    return list;
  }

  const modal = $('gallery'),
    dock = $('wall-source'),
    grid = $('gallery-grid');
  const pages = $('gallery-pages'),
    size = 12;
  let loaded = false,
    page = 0,
    browsing,
    items = [],
    api,
    ticket = 0,
    infoTimer;
  function note(text, keep = false) {
    clearTimeout(infoTimer);
    $('wall-feedback').hidden = !text;
    $('wall-feedback').textContent = text;
    if (!keep) infoTimer = setTimeout(() => ($('wall-feedback').hidden = true), 3800);
  }
  function updateLikes(s) {
    const likes = s.likes.includes(s.id);
    $('wall-like').setAttribute('aria-pressed', String(likes));
    $('wall-like').title = likes ? '取消喜欢' : '喜欢壁纸';
    $('wall-like').setAttribute('aria-label', $('wall-like').title);
  }
  function render(s) {
    const p = catalog.get(s.id);
    const name = $('wall-name');
    if (p) {
      const b = el('button', p.title);
      b.onclick = () => preview(p.id);
      name.replaceChildren(b, credit(p));
      name.title = p.title;
      if (s.pinned) name.prepend(el('span', '已固定', 'pin-label'));
    } else $('wall-photo').replaceChildren();
    updateLikes(s);
    window.RizhiLive?.changed();
    dock.value = s.source || 'all';
    for (const b of $('wall-topics').children) {
      b.setAttribute('aria-pressed', String(b.dataset.topic === s.topic && s.source !== legacy));
    }
    $('wall-library').lastElementChild.textContent = '浏览图库 · ' + photos.length;
    if (s.source !== legacy && s.source !== 'all')
      dock.title = s.source + ' · ' + filter(s.source, s.topic).length + ' 张';
    else dock.title = '切换图片网站';
  }
  async function choose(prefs, preferred, manual = true, only = false) {
    const s = api.state(),
      run = ++ticket;
    if (!loaded) return;
    if (manual && $('sky-switch').getAttribute('aria-pressed') === 'true') $('sky-switch').click();
    if (prefs.source === legacy) {
      s.source = legacy;
      s.topic = 'all';
      if (manual) s.pinned = false;
      api.art(preferred);
      note('');
      return;
    }
    // The select can change before the previous picture has finished downloading.
    dock.value = prefs.source;
    const ids = only ? [preferred] : sequence(s, prefs, preferred);
    // A slow image host should not hold up a whole rotation.
    if (!only && liveIds.has(ids[0])) {
      const local = ids.findIndex(
        (key) => catalog.get(key)?.local && key !== s.id && !s.recent.includes(key),
      );
      if (local > 1) ids.splice(1, 0, ...ids.splice(local, 1));
    }
    const area = $('wall-photo');
    const wait = setTimeout(() => {
      if (run === ticket) note('正在加载壁纸…', true);
    }, 350);
    const end = () => {
      clearTimeout(wait);
      note('');
    };
    for (const id of ids.slice(0, 6)) {
      if (run !== ticket) {
        clearTimeout(wait);
        return;
      }
      const p = catalog.get(id);
      if (!p) continue;
      if (area.firstChild?.dataset.key === id) {
        end();
      } else {
        const img = image(p);
        img.fetchPriority = 'high';
        img.dataset.key = id;
        // Do not commit an attempted image or add it to history until it is decoded.
        const ok = await new Promise((resolve) => {
          const timer = setTimeout(() => resolve(false), p.local || only ? 8500 : 3300);
          const finish = (v) => {
            clearTimeout(timer);
            resolve(v);
          };
          img.onload = () => finish(true);
          img.addEventListener('unavailable', () => finish(false), { once: true });
          if (img.complete && img.naturalWidth) finish(true);
        });
        if (run !== ticket) {
          clearTimeout(wait);
          return;
        }
        if (!ok) continue;
        end();
        area.replaceChildren(img);
      }
      if (manual) s.pinned = false;
      s.source = prefs.source;
      s.topic = prefs.topic;
      s.recent = [id, ...s.recent.filter((other) => other !== id)].slice(0, 5000);
      api.display(id);
      if (manual && prefs.reset) note(prefs.reset);
      return;
    }
    end();
    dock.value = s.source;
    if (!area.firstChild) {
      $('wall-name').textContent = '图库暂时不可用';
      api.fallback();
    }
    note('这张图片没有加载成功，已保留原设置。可以重新选择。');
  }
  function change(which, value) {
    const s = api.state();
    const prefs = combo(which === 'source' ? value : dock.value, which === 'topic' ? value : s.topic, which);
    if (which === 'topic' && prefs.source !== s.source) prefs.reset = '原图库没有这个题材，已切换到全部图库';
    if (which === 'source' && prefs.topic !== s.topic) prefs.reset = '已显示该图库的全部题材';
    return choose(prefs).then(() => {
      if (s.source === prefs.source && s.topic === prefs.topic) window.RizhiLive?.requestTopic(prefs);
    });
  }
  function refresh(s, day) {
    if (!loaded) return;
    const prefs = combo(s.source, s.topic);
    const keep = s.pinned || s.day === day;
    if (keep && typeof s.id === 'number' && (s.pinned || s.source === legacy))
      return choose({ source: legacy }, s.id, false);
    if (keep && catalog.has(s.id)) return choose(prefs, s.id, false, true);
    if (keep && typeof s.id === 'string' && !catalog.has(s.id)) {
      api.fallback();
      note('原壁纸来源暂时不可用，已保留记录。');
      return;
    }
    if (!photos.length) {
      api.fallback();
      note('图库暂不可用，当前为本地插画');
      return;
    }
    const id = daily(prefs, day);
    return choose(prefs, !s.recent.includes(id) ? id : null, false);
  }
  function apply(id, prefs) {
    const p = catalog.get(id),
      s = api.state();
    if (typeof id === 'number') return choose({ source: legacy }, id);
    if (!p) {
      note('暂时无法读取这张壁纸，已保留历史记录。');
      return;
    }
    const selected = prefs || {
      source: s.source === p.source ? s.source : 'all',
      topic: s.topic === p.category ? s.topic : 'all',
    };
    return choose(selected, id, true, true);
  }
  function sourceOptions(select, art) {
    select.replaceChildren();
    for (const key of ['all', ...sources, ...(art ? [legacy] : [])]) {
      const opt = el(
        'option',
        key === 'all' ? '全部图库' : key === 'Wikimedia Commons' ? '维基共享资源' : key,
      );
      opt.value = key;
      select.append(opt);
    }
  }
  function preview(id, collection, prefs) {
    const s = api.state();
    const list = collection || arranged(s.source, s.topic);
    const index = list.findIndex((p) => p.id === id);
    const changeBy = (offset) => preview(list[(index + offset + list.length) % list.length].id, list, prefs);
    api.preview(
      id,
      () => {
        if (modal.open) modal.close();
        apply(id, prefs);
      },
      index < 0 || list.length < 2 ? null : changeBy,
    );
  }
  function showPage() {
    const max = Math.ceil(items.length / size);
    $('gallery-count').textContent = items.length + ' 张';
    $('gallery-prev').disabled = !page;
    $('gallery-next').disabled = page + 1 >= max;
    pages.querySelector('span').textContent = page + 1 + ' / ' + max;
    pages.hidden = max <= 1;
    grid.replaceChildren();
    for (const p of items.slice(page * size, (page + 1) * size)) {
      const card = el('article'),
        tile = el('button'),
        desc = el('div');
      tile.append(image(p, true), el('span', p.title));
      tile.title = '预览 ' + p.title;
      tile.onclick = () => preview(p.id, items, browsing);
      const use = el('button', p.id === api.state().id ? '当前壁纸' : '用这张', 'apply-photo');
      use.onclick = () => {
        modal.close();
        apply(p.id, browsing);
      };
      desc.append(credit(p), use);
      card.append(tile, desc);
      grid.append(card);
    }
    if (!items.length) grid.append(el('p', '这个组合暂无同步图片，试试切换来源或关闭「只看同步」。'));
    modal.scrollTop = 0;
  }
  function browse(changed) {
    browsing = combo($('gallery-source').value, $('gallery-topic').value, changed);
    $('gallery-source').value = browsing.source;
    $('gallery-topic').value = browsing.topic;
    const more = $('site-more'),
      site = addresses.get(browsing.source);
    more.hidden = !site;
    if (site) more.href = site;
    items = arranged(browsing.source, browsing.topic);
    if ($('live-only').getAttribute('aria-pressed') === 'true')
      items = items.filter((p) => liveIds.has(p.id));
    page = 0;
    showPage();
  }
  function open() {
    const s = api.state();
    $('live-only').setAttribute('aria-pressed', 'false');
    $('gallery-source').value = s.source === legacy ? 'all' : s.source;
    $('gallery-topic').value = s.topic;
    browse('source');
    modal.showModal();
  }
  const featured = { nature: 'wm-76993123', car: 'op-9688668869', cosmos: 'hst-heic2007a' };
  function init(callbacks) {
    api = callbacks;
    $('wall-library').disabled =
      dock.disabled =
      $('wall-view').disabled =
      $('wall-like').disabled =
      $('wall-next').disabled =
        true;
    return ready.then(() => {
      loaded = true;
      sourceOptions(dock, true);
      sourceOptions($('gallery-source'), false);
      for (const [key, title] of Object.entries(labels)) {
        const list = filter('all', key);
        if (!list.length) continue;
        const b = el('button'),
          opt = el('option', title + ' · ' + list.length);

        opt.value = key;
        $('gallery-topic').append(opt);
        b.dataset.topic = key;
        b.onclick = () => change('topic', key);
        b.setAttribute('aria-label', title);
        b.title = title + ' · ' + list.length + ' 张';
        if (key === 'all') icon(b, 'shuffle');
        b.append(el('span', title));
        $('wall-topics').append(b);
      }
      dock.disabled = $('wall-view').disabled = $('wall-like').disabled = $('wall-next').disabled = false;
      $('wall-library').disabled = !photos.length;
      $('wall-library').onclick = open;
      $('star-next').onclick = () => $('wall-next').click();
      $('gallery-close').onclick = () => modal.close();
      $('gallery-prev').onclick = () => {
        page--;
        showPage();
      };
      $('gallery-next').onclick = () => {
        page++;
        showPage();
      };
      $('gallery-source').onchange = () => browse('source');
      $('gallery-topic').onchange = () => browse('topic');
      dock.onchange = () => change('source', dock.value);
      $('wall-like').onclick = () => {
        const s = api.state();
        if (s.id === undefined) return;
        api.like(s.id);
        updateLikes(s);
        note(s.likes.includes(s.id) ? '已加入壁纸历史中的「喜欢的」' : '已取消喜欢');
      };
      $('live-only').onclick = (e) => {
        const button = e.currentTarget;
        button.setAttribute('aria-pressed', String(button.getAttribute('aria-pressed') !== 'true'));
        browse('source');
      };
      restorePhotos(api.state().photos || []);
      window.RizhiLive?.start({ merge, filter, labels, state: api.state, image, icon, apply, liveIds });
      return refresh(api.state(), api.today());
    });
  }
  window.RizhiGallery = {
    init,
    restorePhotos,
    icon,
    refresh,
    apply,
    render,
    credit,
    image,
    daily,
    link,
    preview,
    get: (id) => catalog.get(id),
    next: () => {
      const s = api.state();
      return choose(combo(s.source, s.topic));
    },
    legacy,
  };
})();
