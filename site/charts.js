'use strict';
(() => {
  const GH = 'GitHub',
    HF = 'Hugging Face';
  const modes = {
    curated: ['精选', '', '', '按用途发现项目'],
    'gh-hot': ['近期热门', GH, 'stars', 'GitHub 近期热门'],
    stars: ['星标榜', GH, 'stars', 'GitHub 星标榜'],
    forks: ['Fork 榜', GH, 'forks', 'GitHub 复刻榜'],
    'hf-hot': ['模型热度', HF, 'trendingScore', 'Hugging Face 趋势榜'],
    downloads: ['下载榜', HF, 'downloads', '模型下载榜'],
    likes: ['喜欢榜', HF, 'likes', '模型喜欢榜'],
    fresh: ['新鲜度', '', 'createdAt', '最近创建'],
    updated: ['最近更新', '', 'lastActivityAt', '最近更新'],
  };
  const labels = {
    stars: '星标',
    forks: 'Fork',
    downloads: '近月下载',
    likes: '喜欢',
    trendingScore: '热度',
    createdAt: '创建',
    lastActivityAt: '更新',
  };
  const numeric = (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0;
  const dates = new Set(['createdAt', 'lastActivityAt']);
  const value = (a, key) => (dates.has(key) ? Date.parse(a[key]) : a[key]);
  const metric = (a, key) =>
    !numeric(value(a, key))
      ? ''
      : labels[key] +
        ' ' +
        (dates.has(key) ? a[key].slice(0, 10) : a[key].toLocaleString('zh-CN', { maximumFractionDigits: 5 }));
  const id = (s) => document.getElementById(s);
  const node = (tag, cls, copy) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (copy != null) n.textContent = copy;
    return n;
  };
  const supported = (mode) => Object.hasOwn(modes, mode);
  const platform = (mode) => modes[mode]?.[1];
  const hot = (mode) => mode === 'hf-hot' || mode === 'gh-hot';
  const brief = {
    stars: '按 GitHub 仓库累计星标排序。星标反映关注度，不能衡量软件质量。',
    forks: '按 GitHub 上复制到其他账号的仓库数排序。适合找有社区参与的源码。',
    downloads: '按 Hugging Face 模型近 30 天下载次数排序。同一人可多次下载。',
    likes: '按 Hugging Face 模型累计喜欢数排序。',
    fresh: '按仓库创建时间从新到旧排列，作品可能在更早之前发布。',
    updated: '按项目最近推送或模型仓库最近修改时间排序。',
  };
  const fieldList = [
    'stars',
    'downloads',
    'likes',
    'forks',
    'trendingScore',
    'permissive',
    'createdAt',
    'lastActivityAt',
  ];
  function merge(items, charts, supplements = []) {
    const cards = new Map(supplements.map((card) => [card.id, card]));
    const rows = new Map(items.map((a) => [a.id, a]));
    for (const rank of charts?.items || []) {
      const existing = rows.get(rank.id);
      if (existing && existing.url.toLowerCase() !== rank.url.toLowerCase()) continue;
      const combined = existing ? { ...rank, ...existing } : { ...rank };
      if (existing) {
        for (const f of fieldList) {
          if (
            rank[f] != null &&
            (existing[f] == null || Date.parse(rank.checkedAt) >= Date.parse(existing.checkedAt))
          )
            combined[f] = rank[f];
        }
        if (!existing.curated && rank.kind === 'software' && !existing.translation) {
          for (const f of ['summary', 'fit', 'start', 'requirements']) if (rank[f]) combined[f] = rank[f];
        }
      }
      const card = cards.get(rank.id);
      if (
        card &&
        !existing?.cardHash &&
        rank.lastActivityAt &&
        card.lastActivityAt === combined.lastActivityAt &&
        card.originalTitle === rank.originalTitle
      ) {
        for (const field of ['cardHash', 'modelFacts', 'profile', 'detailStatus', 'cardCheckedAt'])
          if (card[field]) combined[field] = card[field];
      }
      combined.fromChart = true;
      combined.chartSummary = rank.summary;
      combined.chartStart = rank.start;
      combined.chartTopic = rank.topic;
      rows.set(rank.id, combined);
    }
    return [...rows.values()];
  }
  // The Hub returns the same trend metric for the main feed and each task.
  function hotBoards(charts, mode) {
    const names = mode === 'hf-hot' ? ['hf-hot', 'hf-image', 'hf-audio', 'hf-video'] : [mode];
    return (charts?.boards || []).filter((b) => names.includes(b.id));
  }
  function sort(rows, mode, charts) {
    if (!supported(mode) || mode === 'curated')
      return rows.sort(
        (a, b) =>
          Number(!!b.curated) - Number(!!a.curated) ||
          (b.lastActivityAt || '').localeCompare(a.lastActivityAt || ''),
      );
    const [, brand, key] = modes[mode];
    const order = new Set(hotBoards(charts, mode).flatMap((b) => b.ids));
    return rows
      .filter(
        (a) =>
          (!brand || a.platform === brand) &&
          (brand !== HF || a.kind === 'model') &&
          (brand !== GH || !a.resourceType || a.resourceType !== 'workflow-file') &&
          (!hot(mode) || order?.has(a.id)) &&
          numeric(value(a, key)),
      )
      .sort((a, b) => value(b, key) - value(a, key) || a.id.localeCompare(b.id));
  }
  function tips(a, plain) {
    if (!a.isResource || a.kind !== 'model') return null;
    const p = window.RizhiCatalog.profile(a);
    const s = a.chartSummary || (!/可用版本、模型大小|未标注标准任务/.test(a.summary) ? a.summary : '');
    const usePlain = !s || (plain.specific && !a.chartSummary);
    const job = usePlain ? plain.job : a.chartTopic || plain.job;
    const example = usePlain ? plain.example : s;
    return {
      title: job,
      summary: example,
      other: s && s !== example ? s : '',
      start: a.chartStart || p?.start || a.start,
    };
  }
  function details(a, plain, root) {
    const info = node('div', 'rank-facts');
    for (const k of a.kind === 'model'
      ? ['downloads', 'likes', 'trendingScore', 'createdAt']
      : ['stars', 'forks', 'createdAt']) {
      const v = metric(a, k);
      if (v) info.append(node('span', '', v));
    }
    if (info.childElementCount) root.append(info);
    if (plain) {
      const { other, start } = tips(a, plain);
      if (other) root.append(node('p', 'rank-guide', other));
      const p = window.RizhiCatalog.profile(a);
      const line = p?.difference;
      if (
        line &&
        !/未提供|未说明|未明确|没有|暂无/.test(line) &&
        line.length <= 120 &&
        !/(BF16|FP16|权重|向量|框架|Safetensors|架构|CUDA|transformers|参数|版本号|注意力|检查点)/i.test(line)
      )
        root.append(node('p', 'rank-guide', line));
      if (
        start &&
        !/先阅读模型卡|官方未提供|请查看|未提供/.test(start) &&
        !other.includes(start) &&
        !root.querySelector('.lead').textContent.includes(start)
      ) {
        const box = node('div', 'rank-try');
        box.append(node('b', '', '怎么试'), node('span', '', start));
        root.append(box);
      }
    }
  }
  function decorate(a, top, card, mode, index) {
    const key = modes[mode]?.[2];
    if (key) {
      card.dataset.position = String(index + 1);
      card.dataset.metric = String(value(a, key));
      top.prepend(node('b', 'rank-no', String(index + 1).padStart(2, '0')));
    }
    const facts = node('div', 'rank-facts');
    const others = a.kind === 'model' ? ['downloads', 'likes'] : a.platform === GH ? ['stars', 'forks'] : [];
    for (const field of new Set([key, ...others])) {
      if (!field) continue;
      const v = metric(a, field);
      if (v) facts.append(node('span', field === key ? 'prime' : '', v));
    }
    if (facts.childElementCount) card.append(facts);
  }
  function paintFilters(mode, origin, charts, problem, select) {
    const box = id('ranking-modes');
    for (const [key, [name, brand]] of Object.entries(modes)) {
      let b = box.querySelector('[data-rank="' + key + '"]');
      if (!b) {
        b = node('button');
        b.dataset.rank = key;
        b.onclick = () => select(key);
        box.append(b);
      }
      b.hidden = !!brand && origin !== 'all' && origin !== brand;
      b.setAttribute('aria-pressed', String(mode === key));
      const text =
        origin === 'all' && brand ? (brand === GH ? 'GitHub ' : '模型 ') + name.replace('模型', '') : name;
      if (b.textContent !== text) b.textContent = text;
    }
    const about = id('ranking-blurb');
    const sources = hotBoards(charts, mode);
    const board = sources.find((a) => a.ok === false) || sources[0];
    const sync = board?.lastGood || charts?.generatedAt;
    const ts = sync
      ? new Date(sync).toLocaleString('zh-CN', {
          month: 'numeric',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      : '';
    const fault =
      problem ||
      (board?.ok === false
        ? '该榜更新失败，沿用上次数据。'
        : !board && charts?.status?.state === 'partial'
          ? '部分榜单沿用上次数据。'
          : charts?.status?.state === 'failed'
            ? '本次榜单同步失败。'
            : '');
    const note = hot(mode)
      ? sources.some((a) => a.ids?.length)
        ? mode === 'hf-hot'
          ? '综合、图像、视频和声音模型按平台热度排列，分数不能衡量效果。'
          : board.description
        : '暂时没有这个榜单的数据。'
      : brief[mode];
    about.textContent = [
      note,
      mode === 'curated' ? '' : '本站收录范围内排名，按仓库分别统计。',
      ts && mode !== 'curated' ? '榜单同步 ' + ts : '',
      fault,
    ]
      .filter(Boolean)
      .join(' ');
    about.hidden = !about.textContent;
  }

  // A sequence of three-dimensional, rotated wire rings. No textures or continuous render loop.
  function artwork(seed) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 340 210');
    svg.setAttribute('aria-hidden', 'true');
    const twist = seed % 3,
      phase = ((seed % 12) * Math.PI) / 6;
    for (let j = 0; j < 48; j++) {
      const t = (j * Math.PI) / 24;
      const ring = document.createElementNS(ns, 'path');
      let d = '';
      for (let k = 0; k <= 64; k++) {
        const a = (k * Math.PI) / 32;
        const r = 63 + 24 * Math.cos(a) + 13 * Math.sin((2 + twist) * t + phase);
        const x = r * Math.cos(t),
          y = r * Math.sin(t),
          z = 24 * Math.sin(a) + 28 * Math.cos(t * (2 + twist) + phase);
        const v = 0.64 * y - 0.77 * z,
          scale = 435 / (375 - y * 0.77 - z * 0.64);
        d +=
          (k ? 'L' : 'M') +
          (170 + scale * (x * 0.94 + v * 0.34)).toFixed(1) +
          ' ' +
          (105 + scale * (v * 0.94 - x * 0.34)).toFixed(1);
      }
      ring.setAttribute('d', d);
      ring.setAttribute('fill', 'none');
      ring.setAttribute('stroke-width', '1.1');
      ring.setAttribute(
        'stroke',
        'hsl(' + ((seed * 53 + 145 + (65 * j) / 48) % 360) + ' 94% ' + (68 + 12 * Math.sin(t)) + '%)',
      );
      svg.append(ring);
    }
    return svg;
  }
  let slot = 0,
    signature = '',
    recommendations = [],
    displayRow,
    open,
    pickedAt = 0;
  function draw() {
    const box = id('pick-stage');
    if (!recommendations.length) return;
    const a = recommendations[slot % recommendations.length];
    const info = displayRow(a, 'zh');
    const card = id('pick-info');
    const name = (a.originalTitle || a.title).split('/').pop();
    id('pick-label').textContent =
      '今日灵感　 /　 ' + a.platform + '　·　' + (a.kind === 'model' ? name : a.category);
    card.replaceChildren(
      node('b', '', a.kind === 'model' ? info.title : info.title.split(' · ')[0]),
      node('span', '', info.summary),
    );
    const art = id('pick-art');
    art.replaceChildren(artwork(slot));
    card.onclick = () => open(a);
    box.dataset.pick = a.id;
    id('pick-number').textContent = String(slot + 1).padStart(2, '0') + ' / ' + recommendations.length;
    pickedAt = Date.now();
  }
  function turn(n) {
    if (!recommendations.length) return;
    slot = (slot + n + recommendations.length) % recommendations.length;
    draw();
  }
  function setPicks(pool, origin, date, display, launch) {
    const box = id('pick-stage');
    const show = !!pool.length;
    box.hidden = !show;
    if (!show) return;
    open = launch;
    displayRow = display;
    const sig = [date, origin, ...pool.map((a) => a.id)].join(':');
    if (signature === sig) {
      recommendations = pool;
      return;
    }
    signature = sig;
    recommendations = pool;
    const day = Math.floor(Date.parse(date) / 86400000);
    const starters = pool.filter(
      (a) => a.kind === 'software' && !a.title.includes('/') && a.requirements && !a.title.includes(' · '),
    );
    slot = starters.length ? pool.indexOf(starters[day % starters.length]) : day % pool.length;
    if (!id('pick-info')) {
      const art = node('div');
      art.id = 'pick-art';
      const label = node('div', 'pick-label', '今日灵感');
      label.id = 'pick-label';
      const card = node('button');
      card.id = 'pick-info';
      const controls = node('div', 'pick-nav');
      const counter = node('span');
      counter.id = 'pick-number';
      const prev = node('button', '', '←'),
        next = node('button', '', '换一个 →'),
        pause = node('button', '', '暂停');
      prev.setAttribute('aria-label', '上一个推荐');
      pause.setAttribute('aria-pressed', 'false');
      pause.onclick = () => {
        const stop = pause.getAttribute('aria-pressed') === 'false';
        pause.setAttribute('aria-pressed', String(stop));
        pause.textContent = stop ? '继续' : '暂停';
        pickedAt = Date.now();
      };
      prev.onclick = () => turn(-1);
      next.onclick = () => turn(1);
      controls.append(prev, next, pause, counter);
      box.append(art, label, card, controls);
      let start = null;
      art.onpointerdown = (e) => {
        start = e.clientX;
        art.setPointerCapture?.(e.pointerId);
      };
      art.onpointercancel = () => (start = null);
      art.onpointerup = (e) => {
        if (start != null && Math.abs(start - e.clientX) > 30) turn(Math.sign(start - e.clientX));
        start = null;
      };
      setInterval(() => {
        if (
          box.hidden ||
          document.hidden ||
          Date.now() - pickedAt < 14000 ||
          box.matches(':hover,:focus-within') ||
          pause.getAttribute('aria-pressed') === 'true' ||
          document.querySelector('dialog[open]') ||
          document.documentElement.dataset.motion === 'off' ||
          matchMedia('(prefers-reduced-motion: reduce)').matches
        )
          return;
        const rect = box.getBoundingClientRect();
        if (rect.bottom > 0 && rect.top < innerHeight) turn(1);
      }, 1000);
    }
    draw();
  }
  window.RizhiCharts = {
    next: () => turn(1),
    merge,
    sort,
    modes,
    supported,
    platform,
    paintFilters,
    decorate,
    details,
    setPicks,
    tips,
  };
})();
