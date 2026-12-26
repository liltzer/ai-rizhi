'use strict';
(() => {
  const $ = (s) => document.querySelector(s);
  const { icon, action } = window.RizhiReader;
  const create = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  };
  function button(cls, title, act) {
    const b = create('button', cls, title);
    b.type = 'button';
    b.onclick = act;
    return b;
  }
  const artwork = {
    all: 'M3 5a2 2 0 0 1 2-2h4v7H3Zm12-2h4a2 2 0 0 1 2 2v3h-6ZM3 15h6v6H5a2 2 0 0 1-2-2Zm12-2h6v6a2 2 0 0 1-2 2h-4Z',
    ai: 'M10 3c.7 5.5 2.5 7.3 8 8-5.5.7-7.3 2.5-8 8-.7-5.5-2.5-7.3-8-8 5.5-.7 7.3-2.5 8-8Zm9-1v5m-2.5-2.5h5m-3 11V21m-2.5-3h5',
    world: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM2 12h20M12 2c-6 6-6 14 0 20 6-6 6-14 0-20Z',
    games: 'M8 6h8q4 0 5 6l1 5q-1 5-5 1l-2-2H9l-2 2q-4 4-5-1l1-5q1-6 5-6Zm0 3v5m-2.5-2.5h5M16 12h.1m2-2h.1',
    films: 'M3 10h18v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM3 10l-1-4 18-4 1 4ZM8 5l3 3.2M14 3.6l3 3.2',
    books: 'book',
    discover: 'M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0Zm12.8-3.8-2.4 5.2-5.2 2.4 2.4-5.2Z',
    tools: 'm14 5-2-2a6 6 0 0 0-4 8l-5 5a3 3 0 0 0 5 5l5-5a6 6 0 0 0 8-6l-2-2-3 3-3-1-1-3Z',
    income: 'M3 3v17h18M7 14l5-5 4 3 5-7m-5 .5L21 5v5',
    contests: 'M7 3h10v5c0 9-10 9-10 0ZM7 5H3q0 7 5 7m9-7h4q0 7-5 7m-4 3v5m-5 1h10',
    archive: 'M4 5h16v16H4Zm0 5h16M8 3v4m8-4v4m-8 7h1m3 0h1m3 0h1m-9 3h1m3 0h1',
    saved: 'mark',
    search: 'M17 10.5A6.5 6.5 0 1 1 4 10.5a6.5 6.5 0 0 1 13 0Zm-2 5 6 6',
    keyboard: 'M3 5h18v14H3ZM6 9h.1m4 0h.1m4 0h.1m4 0h.1M8 12h.1m4 0h.1m4 0h.1M9 15h6',
  };
  const shortcuts = { novels: '小说', comics: '漫画', short: '短篇', press: '书刊', classics: '经典' };
  const groupLabels = { all: '每日阅读', discover: '探索与实践', archive: '个人书房' };
  const tabs = $('.tabs'),
    local = $('#search'),
    reading = $('#reading');
  const nav = {};
  function go(name) {
    if (shortcuts[name]) {
      chooseView('books');
      newsroom.go(name);
    } else {
      if (name === 'discover') resetResources();
      chooseView(name);
    }
    reading.scrollIntoView({ block: 'start', behavior: 'instant' });
  }
  for (const tab of tabs.querySelectorAll('[data-view]')) {
    const name = tab.dataset.view;
    nav[name] = tab.firstChild.textContent.trim();
    if (groupLabels[name]) {
      const line = create('div', 'nav-group-title', groupLabels[name]);
      line.setAttribute('aria-hidden', 'true');
      tabs.insertBefore(line, tab);
    }
    tab.append(icon(artwork[name]));
    tab.addEventListener('click', (e) => {
      if (!e.isTrusted || !matchMedia('(min-width:1101px)').matches) return;
      requestAnimationFrame(() => reading.scrollIntoView({ behavior: 'instant', block: 'start' }));
    });
  }
  const side = $('.toolbar');
  const dock = create('aside', 'desk-dock');
  const direct = create('div', 'dock-direct');
  for (const key of ['novels', 'comics']) direct.append(button('', shortcuts[key], () => go(key)));
  nav.books = '故事馆';
  const navBooks = $('.tabs [data-view=books]');
  navBooks.after(direct);
  side.append(dock);
  const brand = $('.logo-icon');
  brand.innerHTML =
    '<svg aria-hidden="true" width="44" height="44" viewBox="0 0 44 44" fill="none"><rect width="44" height="44" rx="14" fill="currentColor"/><circle cx="30" cy="12" r="3" fill="#ffdd88"/><path d="M9 12q8 0 13 5v17q-5-5-13-5z" fill="#fff"/><path d="M35 16q-6 0-10.5 4v14Q29 30 35 30z" fill="#fff" opacity=".68"/><path d="M25 9v6M22 12h6" stroke="white" stroke-width="1.6" stroke-linecap="round"/></svg>';
  const brandText = $('.logo span:last-child small');
  if (brandText) brandText.textContent = 'DAILY JOURNAL';
  const searchWrap = create('div', 'desk-search');
  const original = $('.search');
  original.before(searchWrap);
  searchWrap.append(original);
  local.type = 'search';
  local.autocomplete = 'off';
  const compact = matchMedia('(max-width:690px)');
  const searchLabel = () => {
    local.placeholder = compact.matches ? '搜本栏' : '搜索本栏内容';
    local.setAttribute('aria-label', '搜索本栏，按回车查全站');
  };
  compact.addEventListener('change', searchLabel);
  searchLabel();
  const find = button('desk-global', '搜全站', () => findAll(local.value));
  find.id = 'open-finder';
  find.setAttribute('aria-haspopup', 'dialog');
  const mac = /Mac|iPad|iPhone/.test(navigator.platform);
  find.append(create('kbd', '', mac ? '⌘ K' : 'Ctrl K'));
  searchWrap.append(find);
  const press = action('book', '我的阅读', () => findAll('', '书架'), 'open-reading', '书房');
  $('.header-actions').prepend(press);
  // One dialog across all sections. Index feed descriptions once, not each keypress.
  const panel = create('dialog', '');
  panel.id = 'desk-finder';
  panel.setAttribute('aria-label', '全站搜索');
  const top = create('div', 'find-top'),
    q = create('input', '');
  q.type = 'search';
  q.placeholder = '搜新闻、开源项目、书名、作者或章节';
  q.autocomplete = 'off';
  q.id = 'desk-query';
  q.setAttribute('aria-label', '全站搜索关键词');
  const close = action('close', '关闭全站搜索', () => panel.close(), 'find-close');
  top.append(icon(artwork.search), q, close);
  const groups = create('div', 'find-tabs'),
    status = create('div', 'find-status'),
    results = create('div', 'find-results'),
    help = create('div', 'find-help');
  const names = ['全部', '资讯', '开源', '书架', '小说', '漫画', '故事'];
  const groupsBtns = names.map((name) =>
    button('find-scope', name, () => {
      scope = name;
      repaint();
      q.focus();
    }),
  );
  groups.append(...groupsBtns);
  status.setAttribute('role', 'status');
  results.id = 'desk-results';
  q.setAttribute('aria-controls', results.id);
  help.append(
    icon(artwork.keyboard),
    create('span', '', '↑ ↓ 选择　回车打开　Esc 关闭'),
    create('small', '', '搜索记录仅保存在本机'),
  );
  panel.append(top, groups, status, results, help);
  document.body.append(panel);
  const key = 'rizhi-desk-history';
  let recent = [],
    scope = '全部',
    selected = -1,
    choices = [],
    items = [],
    started = 0,
    catalogBusy = false,
    extra = [],
    savedAll = [],
    memo = [],
    limit = 26;
  try {
    const d = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(d)) recent = d.filter((t) => typeof t === 'string' && t.length <= 60).slice(0, 10);
  } catch {}
  function persist() {
    try {
      localStorage.setItem(key, JSON.stringify(recent));
    } catch {}
  }
  const { pack: packed, words: tokens, edition: searchBook, fields: searchFields } = window.RizhiSearch;
  function refreshDock() {
    const item = window.RizhiReader.recent()[0];
    if (!item) {
      dock.replaceChildren();
      dock.hidden = true;
      return;
    }
    dock.hidden = false;
    const b = button('resume-reading', '', () => window.RizhiReader.load(item.id));
    b.append(
      icon('clock'),
      create('small', '', '上次读到'),
      create('b', '', item.name),
      create('span', '', item.title),
    );
    dock.replaceChildren(b);
  }
  refreshDock();
  window.addEventListener('rizhi-reading-changed', refreshDock);
  const native = window.RizhiReader.index.map((item) => ({
    item,
    category: item.kind === 'comic' ? '漫画' : '小说',
    heading: item.title,
    byline: item.author + ' · ' + item.genre + ' · ' + item.count + ' ' + item.unit,
    badge: '沉浸读',
    fields: packed([item.title, item.author, item.genre, item.summary, item.source].join(' ')),
    name: packed(item.title),
    open: (idx) => window.RizhiReader.load(item.id, idx !== undefined ? { index: idx, ratio: 0 } : {}),
  }));
  function encode(row) {
    const title = row.translation?.title || row.title || '',
      category = row.webNovel
        ? row.comic
          ? '漫画'
          : '小说'
        : row.isResource
          ? '开源'
          : books.story(row) || row.id?.startsWith('press-')
            ? '故事'
            : '资讯';
    const subtitle = [row.author || row.company, row.category, row.isResource ? '' : row.eventDate].filter(
      Boolean,
    );
    return {
      category,
      heading: title,
      byline: subtitle.join('  ·  '),
      name: packed(title),
      author: packed(row.author),
      fields: packed(searchFields(row)),
      row,
      open: () => openArticle(row),
    };
  }
  function data() {
    const source = all();
    if (savedAll !== source) {
      savedAll = source;
      memo = source
        .filter(
          (r) =>
            !r.privateOnly &&
            r.title &&
            r.category !== books.adult &&
            r.category !== 'AI 旧作' &&
            (r.channel !== 'story' || r.author),
        )
        .map(encode);
    }
    return native.concat(extra, memo);
  }
  function offer(text, subtitle, type, launch, badge = '') {
    const b = button('find-result', '', () => {
      const term = q.value.trim();
      if (term && term.length <= 60) {
        recent = [term, ...recent.filter((x) => x !== term)].slice(0, 10);
        persist();
      }
      panel.close();
      launch();
    });
    const content = create('span', 'find-copy');
    content.append(create('strong', '', text), create('small', '', subtitle));
    b.append(create('span', 'result-tag', type), content);
    if (badge) b.append(create('span', 'find-badge', badge));
    b.append(icon('next'));
    choices.push(b);
    results.append(b);
  }
  function repaint(more = false) {
    if (!more) limit = 26;
    choices = [];
    selected = -1;
    const oldOffset = more ? results.scrollTop : 0;
    results.replaceChildren();
    groupsBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(names[i] === scope)));
    const words = tokens(q.value);
    if (!words.length && scope === '全部') {
      status.textContent = '快速打开';
      const links = create('div', 'find-links');
      for (const name of ['novels', 'comics', 'discover', 'short', 'ai', 'archive', 'saved']) {
        const b = button('', shortcuts[name] || nav[name], () => {
          panel.close();
          go(name);
        });
        b.prepend(icon(artwork[name] || 'book'));
        links.append(b);
      }
      results.append(links);
      if (recent.length) {
        const h = create('div', 'find-label', '最近搜索');
        h.append(
          button('find-clear', '清空', () => {
            recent = [];
            persist();
            repaint();
          }),
        );
        results.append(h);
        const rec = create('div', 'find-history');
        for (const w of recent)
          rec.append(
            button('', w, () => {
              q.value = w;
              repaint();
              q.focus();
            }),
          );
        results.append(rec);
      }
      const books = window.RizhiReader.recent();
      results.append(create('div', 'find-label', books.length ? '接着读' : '沉浸阅读'));
      if (books.length)
        for (const b of books.slice(0, 4))
          offer(
            b.name,
            b.title,
            b.kind === 'story' ? '故事' : b.kind === 'novel' ? '小说' : '漫画',
            () => window.RizhiReader.load(b.id),
            '接着读',
          );
      else
        for (const b of ['moon', 'pepper', 'nine', 'xkcd']
          .map((id) => native.find((n) => n.item.id === id))
          .filter(Boolean))
          offer(b.heading, b.byline, b.category, () => b.open(), b.badge);
    } else {
      const ranked = [];
      const source = scope === '书架' ? native : items;
      for (const entry of source) {
        if (
          scope !== '全部' &&
          scope !== '书架' &&
          entry.category !== scope &&
          !(scope === '故事' && entry.item?.id === 'micro')
        )
          continue;
        const { match, chapter } = entry.item
          ? searchBook(entry.item, words)
          : { match: window.RizhiSearch.contains(entry.row, q.value) };
        if (!match) continue;
        let score = 0;
        for (const w of words)
          score +=
            entry.name === w
              ? 22
              : entry.name.startsWith(w)
                ? 12
                : entry.name.includes(w)
                  ? 8
                  : entry.author === w
                    ? 7
                    : chapter !== undefined
                      ? 14
                      : 1;
        if (entry.item) score += 2;
        ranked.push({ entry, score, chapter });
      }
      ranked.sort((a, b) => b.score - a.score);
      status.textContent =
        (scope === '书架' ? '可调纸色与翻页的作品　' : '') +
        ranked.length +
        ' 个结果' +
        (catalogBusy && scope !== '书架' ? ' · 载入更多书目中…' : '');
      if (!ranked.length)
        results.append(
          create(
            'p',
            'find-empty',
            catalogBusy ? '正在查找作品…' : '没找到，试试书名中的两个字、作者或项目名。',
          ),
        );
      for (const { entry, chapter } of ranked.slice(0, limit)) {
        offer(
          entry.heading,
          chapter !== undefined ? entry.item.titles[chapter] : entry.byline,
          entry.category,
          () => entry.open(chapter),
          chapter !== undefined ? '读这篇' : entry.badge,
        );
      }
      if (ranked.length > limit)
        results.append(
          button('find-more', '显示更多', () => {
            limit += 26;
            repaint(true);
          }),
        );
    }
    results.scrollTop = oldOffset;
  }
  async function findAll(value = '', type = '全部') {
    if ($('dialog[open]')) return;
    scope = type;
    q.value = value;
    panel.showModal();
    document.documentElement.classList.add('finding');
    q.focus();
    q.select();
    items = data();
    catalogBusy = true;
    repaint();
    const n = ++started;
    try {
      const rows = await newsroom.searchable();
      extra = rows.map(encode);
    } catch {
      extra = [];
    } finally {
      if (n === started && panel.open) {
        catalogBusy = false;
        items = data();
        if (selected < 0) repaint();
      }
    }
  }
  q.oninput = () => repaint();
  panel.addEventListener('close', () => document.documentElement.classList.remove('finding'));
  panel.addEventListener('click', (e) => {
    if (e.target === panel) {
      const r = panel.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        panel.close();
    }
  });
  q.onkeydown = (e) => {
    if (e.isComposing || !choices.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      choices[selected]?.classList.remove('chosen');
      selected =
        selected === -1
          ? e.key === 'ArrowDown'
            ? 0
            : choices.length - 1
          : (selected + (e.key === 'ArrowDown' ? 1 : choices.length - 1)) % choices.length;
      const b = choices[selected];
      b.classList.add('chosen');
      b.scrollIntoView({ behavior: 'instant', block: 'nearest' });
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      choices[Math.max(0, selected)]?.click();
    }
  };
  {
    const shelf = $('#shelf-search');
    shelf?.addEventListener('keydown', (e) => {
      if (!e.isComposing && e.key === 'Enter') {
        e.preventDefault();
        findAll(shelf.value);
      }
    });
  }
  local.addEventListener('keydown', (e) => {
    if (!e.isComposing && e.key === 'Enter') {
      e.preventDefault();
      findAll(local.value);
    }
  });
  window.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.isComposing || $('dialog[open]') || e.altKey) return;
    if (
      ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') ||
      (e.key === '/' && !e.target.closest('input,textarea,select,[contenteditable]'))
    ) {
      e.preventDefault();
      findAll(local.value);
    }
  });
  // Draw a small editorial engraving for the lead article. It stays distinct
  // from source photography. A story gets the same composition when revisited.
  function feature(card, seed) {
    if (!card || card.querySelector('.desk-plate') || card.closest('[data-density=list]')) return;
    const plate = create('div', 'desk-plate'),
      canvas = create('canvas');
    plate.setAttribute('aria-hidden', 'true');
    plate.append(canvas);
    card.prepend(plate);
    const channel = card.dataset.channel;
    const colors = {
      ai: ['#353678', '#766eda', '#b29cf1', '#f3d3d9', '#fff2c1', '#242961', '#b9d9ff'],
      games: ['#203155', '#16626e', '#5bb69d', '#fcd98f', '#fcffe5', '#153b57', '#bfeebf'],
      films: ['#542c56', '#ad545c', '#ed8e72', '#fee1a4', '#fff2bf', '#4a3452', '#ffb5a2'],
      world: ['#252956', '#337d9f', '#84bec5', '#f8e1c7', '#fff5dd', '#254364', '#9ee3d4'],
    }[channel] || ['#24397a', '#5761b2', '#97a7e6', '#ffc9b7', '#fff3c3', '#292e6c', '#8ee1ea'];
    let k = 17;
    for (const c of String(seed)) k = (k * 37 + c.charCodeAt(0)) >>> 0;
    const rand = () => (k = (Math.imul(1664525, k) + 1013904223) >>> 0) / 4294967296;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      plate.remove();
      return;
    }
    const W = (canvas.width = 700),
      H = (canvas.height = 640);
    const { PI, sin, cos } = Math;
    const sky = ctx.createLinearGradient(0, 0, 120, H * 0.76);
    for (let i = 0; i < 4; i++) sky.addColorStop(i / 3, colors[i]);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    const x = W * (0.42 + 0.2 * rand()),
      y = H * (0.32 + 0.085 * rand()),
      r = 75 + rand() * 26;
    function disc(px, py, r, c, fill = true) {
      ctx.beginPath();
      ctx.arc(px, py, r, 0, PI * 2);
      if (fill) {
        ctx.fillStyle = c;
        ctx.fill();
      } else {
        ctx.strokeStyle = c;
        ctx.stroke();
      }
    }
    const halo = ctx.createRadialGradient(x, y, r * 0.62, x, y, r * 2.2);
    halo.addColorStop(0, '#ffdda587');
    halo.addColorStop(1, '#ffdda500');
    disc(x, y, r * 2.2, halo);
    for (let i = 0; i < 90; i++) disc(rand() * W, rand() * H * 0.53, rand() * 1.5 + 0.5, '#ffffff9b');
    ctx.lineWidth = 1;
    for (let i = 1; i <= 3; i++) disc(x, y, r + i * i * 8, '#fffad34a', false);
    const sun = ctx.createLinearGradient(x, y - r, x, y + r);
    sun.addColorStop(0, '#fffbe4');
    sun.addColorStop(1, colors[4]);
    disc(x, y, r, sun);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.38);
    ctx.strokeStyle = '#fff7cf98';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, 226, 45, 0, -0.46, PI + 0.48);
    ctx.stroke();
    disc(226 * cos(0.89), 45 * sin(0.89), 6, '#fffcda');
    ctx.restore();
    const phase = rand() * PI * 2,
      base = H * 0.5;
    function path(i, t) {
      const d = i * 1.17 + phase;
      ctx.beginPath();
      for (let px = -4; px <= W + 4; px += 4) {
        const u = px / W;
        const v =
          base +
          i * 55 +
          t +
          65 * sin(4.8 * u + d + t * 0.006) +
          17 * cos(9.3 * u - d) +
          10 * sin(13 * u + i * 2.4 + t * 0.018) +
          4 * cos(37 * u - d);
        if (px === -4) ctx.moveTo(px, v);
        else ctx.lineTo(px, v);
      }
    }
    for (let l = 0; l < 6; l++) {
      path(l, 0);
      ctx.lineTo(W, H + 100);
      ctx.lineTo(0, H + 100);
      ctx.closePath();
      ctx.fillStyle = [colors[1] + '65', colors[1] + 'ac', colors[1], colors[0] + 'e6', colors[0], colors[5]][
        l
      ];
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.lineWidth = 1.2;
      for (let a = 0; a < 32; a++) {
        path(l, a * 5 + a * a * 0.066);
        ctx.strokeStyle = a === 0 ? '#ffefd6ac' : colors[6] + (a % 5 === 0 ? '8c' : '4b');
        ctx.stroke();
      }
      ctx.restore();
    }
    for (let i = 0; i < 2200; i++) {
      ctx.fillStyle = rand() > 0.5 ? '#fff2' : '#12183320';
      ctx.fillRect(rand() * W, rand() * H, 1.5, 1.5);
    }
  }
  window.RizhiDesk = { findAll, refreshDock, feature };
  const lead = $('#articles .lead-story');
  if (lead) feature(lead, lead.querySelector('.article-title')?.textContent);
})();
