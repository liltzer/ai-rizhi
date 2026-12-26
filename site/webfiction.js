'use strict';
window.RizhiNovels = ({
  comic = false,
  el,
  btn,
  link,
  safe,
  when,
  panel,
  notice,
  mix,
  api,
  active,
  isSavedPage,
  refreshStats,
}) => {
  let entries = [],
    sources = [],
    byId = new Map(),
    loading = false,
    checked = 0,
    offline = false;
  let genre = '',
    source = '',
    status = '',
    limit = 18,
    query = '',
    following = false;
  const unit = comic ? ' 部' : ' 本',
    subject = comic ? '漫画' : '网文';
  const folio = window.RizhiFolio;
  const route = new URLSearchParams(location.search);
  let initialInline = route.get('room') === (comic ? 'comics' : 'novels') && route.get('read') === 'inline';
  let compact = false,
    inSite = false;
  try {
    compact = localStorage.getItem('rizhi-layout-' + subject) === 'list';
  } catch {}
  const genres = comic
    ? [
        ['冒险热血', /冒险|热血|动作|战斗|格斗|武侠/],
        ['玄幻奇幻', /奇幻|玄幻|仙侠|魔幻|异能|修真|魔法|异世|西幻/],
        ['恋爱', /爱情|言情|甜宠|恋爱|恋情|情感|浪漫/],
        ['悬疑推理', /悬疑|恐怖|惊悚|推理|灵异/],
        ['校园青春', /校园|青春/],
        ['都市日常', /日常|都市|现代|生活|治愈|职场|暖萌/],
        ['搞笑', /搞笑|喜剧|幽默/],
        ['科幻游戏', /科幻|游戏|电竞|末日|末世/],
        ['古风穿越', /古风|历史|穿越|宫廷|古代|重生/],
        ['其他', /.*/],
      ]
    : [
        ['玄幻奇幻', /玄幻|奇幻/, '逸闻趣事'],
        ['武侠仙侠', /仙侠|武侠/, '治愈短篇'],
        ['都市', /都市|现实/, '悬疑推理'],
        ['悬疑', /悬疑|奇闻|灵异/, '恐怖小说'],
        ['科幻末世', /科幻|末世/, '逸闻趣事'],
        ['言情', /言情|爱情|古代|婚恋|甜宠|青春|现言|古言/, '小说'],
        ['历史军事', /历史|军事/, '笑话'],
        ['体育竞技', /体育/, '治愈短篇'],
        ['游戏电竞', /游戏|电竞/, '悬疑推理'],
        ['无限流', /无限流|诸天/, '恐怖小说'],
        ['同人', /同人|二次元/, '小说'],
        ['纯爱', /纯爱/, '小说'],
        ['其他', /.*/, '治愈短篇'],
      ];
  function unique(rows) {
    const seen = new Map();
    for (const a of rows) {
      const key = JSON.stringify([a.title.trim(), (a.author || '').trim()]);
      // Keep the cross-listed title in its original slot, favoring a readable edition.
      if (!seen.has(key) || (folio.entry(a) && !folio.entry(seen.get(key)))) seen.set(key, a);
    }
    return [...seen.values()];
  }
  function reset(name = '') {
    genre = '';
    source = name;
    status = '';
    following = false;
    inSite = initialInline && !name;
    initialInline = false;
    query = '';
    limit = 18;
  }
  function article(row, src) {
    const u = safe(row.url),
      date = row.date || row.addedAt?.slice(0, 10);
    if (
      !u ||
      u.hostname !== safe(src.url).hostname ||
      !/^press-[a-f0-9]{20}$/.test(row.id) ||
      !row.title ||
      !row.summary ||
      !/^\d{4}-\d\d-\d\d$/.test(date)
    )
      return;
    const [category, , art] = genres.find(([, re]) => re.test(row.kind));
    const searchable = [row.kind, row.tag].filter(Boolean).join(' ');
    const dateNote = row.date ? (src.name.startsWith('QQ阅读') ? '发布于 ' : '更新于 ') + row.date : '';
    return {
      id: (comic ? 'comic-' : 'web-') + row.id,
      comic,
      webNovel: true,
      title: row.title,
      summary: row.summary,
      category,
      art: comic ? { 搞笑: '笑话', 悬疑推理: '恐怖小说' }[category] || '治愈短篇' : art,
      company: src.name,
      searchable,
      channel: 'section',
      sources: [{ url: u.href }],
      publication: [src.name, row.author].filter(Boolean).join(' · '),
      eventDate: date,
      addedAt: row.addedAt,
      author: row.author,
      tag: row.tag && !/人气榜|完结榜/.test(row.tag) ? row.tag : row.kind,
      status: row.status || '状态未标明',
      latest: row.latest || '',
      dateNote,
      length: row.length || '',
      listUrl: src.url,
      asOf: src.lastGood,
      stale: !src.ok,
    };
  }
  async function load(force = false) {
    if (loading || (!force && Date.now() - checked < 60000)) return;
    loading = true;
    try {
      const [res] = await Promise.all([
        fetch((comic ? './comics.json?t=' : './webfiction.json?t=') + Date.now(), { cache: 'no-store' }),
        folio.load(force),
      ]);
      if (!res.ok) throw Error();
      const data = await res.json();
      const publishers = data.sources.filter((s) => safe(s.url) && s.name && Array.isArray(s.items));
      const rows = publishers.flatMap((src) => src.items.map((r) => article(r, src)).filter(Boolean));
      if (!rows.length) throw Error();
      entries = rows;
      sources = publishers;
      byId = new Map();
      for (const row of rows) if (!byId.has(row.id) || row.latest) byId.set(row.id, row);
      offline = false;
    } catch {
      offline = true;
    } finally {
      checked = Date.now();
      loading = false;
      if (active()) render(query);
      if (isSavedPage()) api.render();
      refreshStats();
    }
  }
  function choice(id, label, options, value, apply) {
    const sel = el('select');
    sel.id = id;
    sel.setAttribute('aria-label', label);
    for (const k of ['', ...options]) {
      const opt = el('option', k || label);
      opt.value = k;
      sel.append(opt);
    }
    sel.value = value;
    sel.onchange = () => {
      apply(sel.value);
      limit = 18;
      render(query);
      document.getElementById(id)?.focus({ preventScroll: true });
    };
    return sel;
  }
  // Original, deterministic jacket art. No publisher covers or feed text in SVG.
  function jacket(row) {
    const choice = ['冒险热血', '古风穿越', '玄幻奇幻', '武侠仙侠', '历史'].includes(row.category)
      ? 'tower'
      : ['科幻游戏', '游戏电竞', '同人', '无限流', '科幻末世'].includes(row.category)
        ? 'orbit'
        : ['恋爱', '校园青春', '纯爱', '言情'].includes(row.category)
          ? 'petals'
          : '';
    if (!choice) return window.rizhiArt({ id: row.id, category: row.art }, true);
    let seed = parseInt(row.id.slice(-8), 16);
    const rng = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 200 284');
    svg.setAttribute('aria-hidden', 'true');
    const palettes = {
      tower: [
        ['#152946', '#8ac9b5', '#fce8a3', '#13454a', '#092739'],
        ['#501931', '#e78756', '#ffdda9', '#9d403a', '#511733'],
        ['#362943', '#b26855', '#f2b266', '#87434b', '#2f1a36'],
      ],
      orbit: [
        ['#081839', '#5a5bca', '#96fcf6', '#414089', '#0c1440'],
        ['#112339', '#32698b', '#ffda81', '#944732', '#15162b'],
        ['#1b123a', '#b34e94', '#ffb48a', '#4e2e73', '#20183b'],
      ],
      petals: [
        ['#402234', '#dd7975', '#ffedcf', '#a04553', '#58253d'],
        ['#31294d', '#9477b0', '#ffe4dc', '#55407c', '#251b49'],
        ['#17393a', '#6aa6a3', '#ffffbf', '#3a6667', '#143639'],
      ],
    };
    const [sky, base, glow, haze, ink] =
      palettes[choice][row.category === '历史' ? 1 : Math.floor(rng() * 3)];
    const g = 'jacket' + ++jacketId;
    const path = (d, fill) => '<path fill="' + fill + '" d="' + d + '"/>';
    const circle = (x, y, r, f) => '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + f + '"/>';
    let lines =
      '<defs><linearGradient id="' +
      g +
      '" x2="0" y2="1"><stop stop-color="' +
      sky +
      '"/><stop offset=".51" stop-color="' +
      base +
      '"/><stop offset=".78" stop-color="' +
      glow +
      '"/></linearGradient></defs><rect width="200" height="284" fill="url(#' +
      g +
      ')"/>';
    for (let i = 0; i < 38; i++)
      lines += circle(Math.floor(rng() * 200), Math.floor(rng() * 173), rng() > 0.9 ? 1.2 : 0.52, glow);
    const x = 80 + Math.round(rng() * 65);
    if (choice === 'orbit') {
      lines += circle(x, 144, 50, glow) + circle(x - 8, 137, 46, haze);
      for (const r of [84, 91, 93])
        lines +=
          '<ellipse cx="' +
          x +
          '" cy="144" rx="' +
          r +
          '" ry="11" transform="rotate(-27 ' +
          x +
          ' 144)" fill="none" stroke="' +
          glow +
          '" stroke-width="' +
          (r === 84 ? 3 : 0.75) +
          '"/>';
      lines += circle(x - 61, 115, 8, glow);
    } else lines += circle(x, 156, choice === 'petals' ? 45 : 35, glow);
    for (let i = 0; i < 3; i++) {
      const y = 192 + i * 23;
      let d = 'M-10 290';
      for (let j = 0; j <= 11; j++)
        d += 'L' + j * 20 + ' ' + Math.round(y - rng() * 32 + Math.sin(j * 0.8 + i * 1.5) * 13);
      lines += '<g opacity="' + [0.42, 0.72, 1][i] + '">' + path(d + 'V290Z', i === 2 ? ink : haze) + '</g>';
    }
    if (choice === 'tower') {
      lines +=
        '<g transform="translate(' +
        Math.round(64 + rng() * 74) +
        ' 0)">' +
        path('M-19 239L-8 127L0 109L8 127L19 239Z', ink);
      for (let i = 0; i < 5; i++) {
        const r = 21 + i * 4,
          y = 140 + i * 18;
        lines +=
          '<g transform="translate(0 ' +
          y +
          ')">' +
          path(
            'M-' + r + ' -4 Q-' + r + ' 0 -9 -10 L0 -16 L9 -10 Q' + r + ' 0 ' + r + ' -4Q0 6 -' + r + ' -4',
            ink,
          );
        for (let j = -1; j <= 1; j++) lines += path('M' + j * 6 + ' 4h2v4h-2Z', glow);
        lines += '</g>';
      }
      lines += '<path d="M0 131V99" stroke="' + ink + '" stroke-width="2"/></g>';
      for (let i = 0; i < 4; i++)
        lines +=
          '<path d="M' +
          (27 + i * 13) +
          ' ' +
          Math.round(119 + rng() * 44) +
          'q5 -1 7 3q2 -6 7 -6" stroke="' +
          ink +
          '" stroke-width="1.4" fill="none"/>';
    }
    if (choice === 'petals') {
      lines += path('M-8 257 Q30 167 68 143L135 116L83 143Q31 177 11 276Z M26 198L35 117L39 184Z', ink);
      for (let i = 0; i < 66; i++) {
        const cx = rng() * 159,
          cy = 132 + (rng() - 0.5) * 54 + Math.sin(cx * 0.09) * 12;
        lines += circle(Math.round(cx), Math.round(cy), Math.ceil(rng() * 6), [haze, glow, '#f7b0b1'][i % 3]);
      }
      for (let i = 0; i < 16; i++)
        lines += circle(Math.round(rng() * 200), Math.floor(174 + rng() * 108), rng() * 2 + 0.8, glow);
    }
    svg.innerHTML = lines;
    return svg;
  }
  let jacketId = 0;
  function card(row) {
    const box = el('article', null, 'web-card');
    const open = () => api.openArticle(row);
    const cover = btn('', open, 'web-cover');
    cover.tabIndex = -1;
    cover.setAttribute('aria-label', '阅读简介 ' + row.title);
    const art =
      comic && ['其他', '都市日常', '玄幻奇幻'].includes(row.category)
        ? window.RizhiShowcase.print(row)
        : jacket(row);
    const prefix = row.title.split(/[：:，！]/)[0];
    const shortTitle = prefix.length < 4 ? row.title : prefix;
    const print = el('strong', shortTitle.length > 12 ? shortTitle.slice(0, 11) + '…' : shortTitle);
    cover.append(art, print);
    const meta = el('div', null, 'web-meta');
    const save = btn(
      api.saved(row.id) ? '★' : '☆',
      () => {
        api.toggleSave(row, save);
        if (following) render(query);
      },
      'save',
    );
    save.setAttribute('aria-label', (api.saved(row.id) ? '取消收藏' : '收藏') + ' ' + row.title);
    save.setAttribute('aria-pressed', String(api.saved(row.id)));
    const heading = el('div', null, 'web-byline');
    heading.append(el('span', row.tag || row.category), el('small', row.status), save);
    const title = btn(row.title, open, 'web-title');
    title.title = row.title;
    meta.append(
      heading,
      title,
      el('span', [row.author, row.length].filter(Boolean).join('  ·  '), 'web-author'),
    );
    const intro = el('p', row.summary);
    intro.title = row.summary;
    const last = el(
      'span',
      row.latest
        ? (comic ? '最近一话　' : '最近章节　') + row.latest
        : row.dateNote || (row.status === '已完结' ? '已完结，可从原站查看目录' : '查看原站目录'),
      'web-latest',
    );
    last.title = last.textContent;
    const foot = el('div', null, 'web-foot');
    const go = folio.launch(row);
    foot.append(
      el('span', row.company + (row.stale ? ' · 上次记录' : '')),
      link(go ? '原站 ↗' : '仅原站阅读 ↗', row.sources[0].url),
    );
    if (go) foot.append(go);
    box.append(cover, meta, intro, last, foot);
    box.onclick = (e) => {
      if (!e.target.closest('button,a') && !window.getSelection()?.toString()) open();
    };
    return box;
  }
  function render(q = '') {
    if (query !== q) limit = 18;
    query = q;
    if (!checked) load();
    if (!entries.length)
      return notice(
        loading ? '正在打开' + subject + '书架…' : '本次未能读取榜单。',
        loading
          ? null
          : () => {
              load(true);
              render(query);
            },
      );
    const names = sources.filter((s) => s.items.length).map((s) => s.name);
    const selected = sources.find((s) => s.name === source);
    if (!selected) source = '';
    const base = entries.filter(
      (a) =>
        (!source || a.company === source) &&
        (!following || api.saved(a.id)) &&
        (!status || a.status === status),
    );
    const hits = base.filter(
      (a) =>
        (!genre || genre === a.category) &&
        window.RizhiSearch.match(window.RizhiSearch.fields(a),query),
    );
    const all = unique(source ? hits : mix(hits));
    const inside = all.filter((a) => folio.entry(a));
    const list = inSite ? inside : all;
    const bar = el('div', null, 'folio-bar');
    const tabs = el('div', null, 'folio-tabs');
    tabs.setAttribute('role', 'group');
    tabs.setAttribute('aria-label', '阅读方式');
    for (const [key, label] of [
      [false, '全部作品'],
      [true, '原站模式 · ' + inside.length],
    ]) {
      const action = btn(label, () => {
        if (inSite === key) return;
        inSite = key;
        limit = 18;
        render(query);
        panel.querySelector('.folio-tabs [aria-pressed=true]')?.focus({ preventScroll: true });
      });
      action.setAttribute('aria-pressed', String(inSite === key));
      tabs.append(action);
    }
    bar.append(
      tabs,
      folio.pickup(comic),
      el('small', comic ? '漫漫官方阅读页 · 按原站排版' : '七猫、17K 官方阅读页 · 按原站排版'),
    );
    const caption = el('div', null, 'library-caption web-caption');
    const fresh = when(
      selected?.lastGood ||
        sources
          .map((s) => s.lastGood)
          .filter(Boolean)
          .sort()
          .at(-1),
    );
    const summary = offline
      ? '读取失败，沿用上次结果'
      : selected && !selected.ok
        ? '本次未更新'
        : !selected && sources.some((s) => !s.ok)
          ? '部分书源未更新'
          : '最近同步';
    caption.append(
      el('h2', comic ? '漫画馆' : '网文追更'),
      el('span', list.length + unit + '　·　' + summary + ' ' + fresh),
    );
    const controls = el('div', null, 'web-controls');
    const follow = btn(
      '★ 已收藏',
      () => {
        following = !following;
        limit = 18;
        render(query);
      },
      'web-follow',
    );
    follow.setAttribute('aria-pressed', String(following));
    controls.append(
      choice('web-source', '全部书源', names, source, (v) => {
        source = v;
        genre = '';
      }),
      choice('web-status', '全部进度', [...new Set(entries.map((r) => r.status))], status, (v) => {
        status = v;
        genre = '';
      }),
      follow,
    );
    caption.append(controls);
    const chips = el('div', null, 'source-chips web-genres');
    for (const k of ['', ...genres.map(([n]) => n)]) {
      if (k && k !== genre && !base.some((a) => a.category === k)) continue;
      const b = btn(
        k || '全部',
        () => {
          genre = k;
          limit = 18;
          render(query);
          panel.querySelector('.web-genre[aria-pressed=true]')?.focus({ preventScroll: true });
        },
        'source-chip web-genre',
      );
      b.setAttribute('aria-pressed', String(k === genre));
      chips.append(b);
    }
    const grid = el('div', null, 'web-grid');
    const layout = btn(
      '',
      () => {
        compact = !compact;
        style();
        try {
          localStorage.setItem('rizhi-layout-' + subject, compact ? 'list' : 'cards');
        } catch {}
      },
      'shelf-layout',
    );
    function style() {
      grid.classList.toggle('web-list', compact);
      panel.querySelector('.spotlight')?.toggleAttribute('hidden', compact);
      layout.textContent = compact ? '▦　卡片' : '☰　列表';
      layout.setAttribute('aria-label', compact ? '切换到卡片' : '切换到列表');
    }
    style();
    const note = el('div', null, 'web-note');
    if (selected) note.append(link('查看' + selected.name + ' ↗', selected.url), '　');
    else note.append(el('span', '共 ' + names.length + ' 个目录　·　本站绘制配图', 'source-note'));
    note.append(
      btn(
        '更多' + subject + '站 ↗',
        () => {
          document.getElementById('press-health').click();
          document.querySelector('#press-stats .outlets a')?.focus({ preventScroll: true });
          document
            .querySelector('#press-stats .outlets')
            ?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
        },
        'more-publishers',
      ),
      layout,
    );
    panel.replaceChildren(caption, bar, chips, note, grid);
    if (!query && !genre && !source && !status && !following && list.length > 1) {
      const banner = window.RizhiShowcase.banner({
        list: inside.length > 1 ? inside : list,
        api,
        el,
        btn,
        comic,
      });
      banner.hidden = compact;
      panel.prepend(banner);
    }
    let shown = 0;
    const more = btn('', append, 'press-more');
    function append() {
      if (shown) limit += 18;
      for (const a of list.slice(shown, limit)) grid.append(card(a));
      shown = grid.childElementCount;
      more.hidden = shown === list.length;
      more.textContent = '再看 ' + Math.min(18, list.length - shown) + unit;
    }
    append();
    panel.append(more);
    if (!list.length)
      panel.append(
        el(
          'p',
          following
            ? '当前榜单没有匹配的收藏。已下榜的书可到「收藏」里找。'
            : inSite && all.length
              ? '这些作品暂时只能去原站看，切换到「全部作品」即可查看。'
              : '没有匹配的书，试试其他题材、书名或作者。',
          'library-empty',
        ),
        btn('清除筛选', () => api.clear(), 'press-refresh'),
      );
  }
  return {
    direct: () => window.RizhiShowcase.direct({ comic, el, link }),
    load,
    render,
    reset,
    current: (a) => (a.webNovel ? byId.get(a.id) || a : a),
    sources: () => sources,
    rows: () => unique(entries),
  };
};
