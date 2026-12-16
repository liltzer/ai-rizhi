'use strict';
const $ = (s) => document.querySelector(s);
const el = (tag, text, cls) => {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  if (cls) n.className = cls;
  return n;
};
const STORE = 'rizhi-independent-v2',
  PAGE_SIZE = 18;
const rizhiContent = window.RizhiContent;
let channels = [],
  channelHealth = [],
  sectionFilter = '全部',
  library = [],
  resources = [],
  discoveryStatus = {},
  resourceKind = 'all',
  localArticles = [],
  status = {},
  today = '',
  view = 'all',
  months = 3,
  calendarMonth = '',
  cat = '全部',
  selected = '',
  busy = false,
  shown = PAGE_SIZE,
  language = 'zh',
  toastTimer;
let saved = new Set();
try {
  const b = JSON.parse(localStorage.getItem(STORE) || '{}');
  saved = new Set(Array.isArray(b.saved) ? b.saved : []);
  localArticles = Array.isArray(b.articles) ? b.articles.filter(validArticle) : [];
  language = localStorage.getItem('rizhi-language') === 'original' ? 'original' : 'zh';
} catch {}
function validArticle(a) {
  return (
    a &&
    typeof a.id === 'string' &&
    typeof a.title === 'string' &&
    typeof a.summary === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(a.eventDate) &&
    Array.isArray(a.sources) &&
    a.sources.length &&
    a.sources.every((s) => s && safeURL(s.url))
  );
}
function safeURL(value) {
  try {
    const u = new URL(value);
    return ['https:', 'http:'].includes(u.protocol) && !u.username && !u.password ? u.href : '';
  } catch {
    return '';
  }
}
function notice(message) {
  clearTimeout(toastTimer);
  $('#toast').textContent = message;
  $('#toast').hidden = false;
  toastTimer = setTimeout(() => ($('#toast').hidden = true), 4500);
}
function all() {
  const m = new Map(localArticles.map((a) => [a.id, a]));
  for (const a of [...library, ...resources, ...channels, ...storyList()]) m.set(a.id, a);
  return [...m.values()].sort(
    (a, b) =>
      b.eventDate.localeCompare(a.eventDate) || (b.publishedAt || '').localeCompare(a.publishedAt || ''),
  );
}
function persist() {
  try {
    localStorage.setItem(
      STORE,
      JSON.stringify({ saved: [...saved], articles: all().filter((a) => saved.has(a.id) || a.localImport) }),
    );
  } catch {
    notice('本机存储不可用，请导出备份保存。');
  }
}
function needsChinese(text) {
  const latin = (String(text || '').match(/[A-Za-z]/g) || []).length,
    cjk = (String(text || '').match(/[\u3400-\u9fff]/g) || []).length;
  return latin >= 4 && cjk < Math.max(2, latin * 0.14);
}
function hasTranslation(a) {
  return (
    a.translation &&
    typeof a.translation.title === 'string' &&
    typeof a.translation.summary === 'string' &&
    a.translation.title.trim() &&
    a.translation.summary.trim() &&
    (a.translation.style === 'natural-zh'
      ? /[\u3400-\u9fff]{2}/.test(a.translation.title) && /[\u3400-\u9fff]{2}/.test(a.translation.summary)
      : !needsChinese(a.translation.title) && !needsChinese(a.translation.summary))
  );
}
function display(a, choice = language) {
  if (choice === 'zh' && a.kind === 'model') {
    const plain = window.RizhiPlain.explain(a);
    return { title: plain.job, summary: plain.example };
  }
  if (choice === 'original' && a.isResource && a.originalTitle)
    return { ...a, title: a.originalTitle, summary: a.originalSummary || a.summary };
  return choice === 'zh' && hasTranslation(a) ? a.translation : a;
}
function isForeign(a) {
  if (a.channel === 'section' || a.channel === 'story') return false;
  return needsChinese(a.title) || needsChinese(a.summary);
}
function label(a) {
  if (a.channel === 'section')
    return a.releaseDate ? '院线片单' : a.category === '小说' ? '原站阅读' : '来源报道';
  if (a.channel === 'story') return '日知原创';
  if (a.kind === 'model') return a.gated ? '需申请访问' : '需配套工具';
  if (rizhiContent.isToolUpdate(a)) return a.relatedUpdates ? '合并版本动态' : '工具版本记录';
  if (a.isResource) return a.assetType || '开源发现';
  if (language === 'original') return '来源原文';
  return a.mode === 'explained'
    ? '附通俗解说'
    : hasTranslation(a)
      ? a.translation.style === 'natural-zh'
        ? 'AI 中文整理'
        : '基础机译'
      : isForeign(a)
        ? '待中文翻译'
        : '中文摘要';
}
function ago(n) {
  const [y, m, d] = today.split('-').map(Number),
    date = new Date(Date.UTC(y, m - 1 - n, 1));
  date.setUTCDate(
    Math.min(d, new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate()),
  );
  return date.toISOString().slice(0, 10);
}
function time(t) {
  return t && Number.isFinite(Date.parse(t))
    ? new Date(t).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
    : '尚无记录';
}
function updateStats() {
  const week = new Date(today + 'T00:00:00Z');
  week.setUTCDate(week.getUTCDate() - 6);
  $('#stat-news').textContent = library.filter(
    (a) => !rizhiContent.isToolUpdate(a) && a.eventDate >= week.toISOString().slice(0, 10),
  ).length;
  const news = library.filter((a) => !rizhiContent.isToolUpdate(a)),
    readable = news.filter((a) => !isForeign(a) || hasTranslation(a)).length;
  $('#stat-zh').textContent = news.length ? Math.round((readable / news.length) * 100) + '%' : '—';
  $('#tool-count').textContent = rizhiContent.groupTools(library.filter(rizhiContent.isToolUpdate)).length;
}
function showStatus() {
  const r = status.lastRun || {};
  const title = !status.lastCheckedAt
    ? '等待后台首次检查'
    : r.status === 'failed'
      ? '这次采集失败，已保留历史内容'
      : status.stale
        ? '内容更新已滞后'
        : r.status === 'partial'
          ? '内容已更新，部分来源待恢复'
          : '新闻库已更新，慢慢读就好';
  $('#status-title').textContent = title;
  $('#status-text').textContent = '最近检查：' + time(status.lastCheckedAt);
  $('#latest').textContent = '库内最新新闻日期：' + (status.latestArticleDate || '暂无');
  const warn = !!(status.stale || r.status === 'failed' || r.status === 'partial');
  $('.pulse-bar').classList.toggle('warn', warn);
  $('#notice').hidden = !warn;
  $('#notice').textContent =
    r.status === 'failed'
      ? '本次未能读取新闻来源。这里保留的是已保存内容，不代表今天没有新闻。后台将在后续计划继续尝试。'
      : status.stale
        ? '新闻上次更新于 ' + time(status.lastSuccessfulAt) + '，后台更新可能有延迟。'
        : '部分来源暂时读取失败，当前消息可能不完整，后台将在后续计划重试。';
  updateStats();
}
function resourceArticle(a) {
  const stamp = a.lastActivityAt || a.checkedAt || '';
  return {
    ...a,
    isResource: true,
    eventDate: stamp.slice(0, 10),
    company: a.platform,
    summary: a.summary || '',
    dateLabel: a.lastActivityAt ? '项目更新' : '收录日期',
  };
}
async function loadResources() {
  try {
    const r = await fetch('./discovery.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw Error('资源目录暂不可用');
    const v = await r.json();
    resources = (v.items || []).map(resourceArticle).filter(validArticle);
    discoveryStatus = v;
    for (const [id, type] of [
      ['hf-models-count', 'weights'],
      ['hf-spaces-count', 'space'],
      ['hf-workflows-count', 'workflow-file'],
    ])
      $('#' + id).textContent = resources.filter(
        (a) => a.platform === 'Hugging Face' && window.RizhiCatalog.type(a) === type,
      ).length;
    $('#resource-count').textContent = resources.length;
  } catch (error) {
    discoveryStatus.error = error.message;
    $('#resource-status').textContent = '资源目录暂时无法读取，稍后点击读取最新重试。';
  }
}
const sections = {
  world: ['国内要闻', '国际要闻'],
  games: ['电脑与主机', '主机游戏'],
  films: ['电影新闻', '影院热映', '即将上映'],
  books: ['每日故事', '小说'],
};
function storyList() {
  const stories = window.RizhiReading.stories,
    day = window.RizhiDay.dayIndex();
  return stories.map((_, i) => {
    const index = (day - i) % stories.length,
      [title, story] = stories[index];
    return {
      id: 'story-' + index,
      storyIndex: index,
      category: '每日故事',
      channel: 'story',
      company: '日知原创',
      title,
      summary: story.split('\n')[0],
      eventDate: new Date((day - i) * 86400000).toISOString().slice(0, 10),
      sources: [{ url: new URL('./#story-' + index, location.href).href }],
    };
  });
}
async function loadChannels() {
  try {
    const r = await fetch('./channels.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw Error();
    const v = await r.json();
    if (!Array.isArray(v.articles) || !Array.isArray(v.sources)) throw Error();
    channels = v.articles.filter((a) => validArticle(a) && a.channel === 'section');
    channelHealth = v.sources;
  } catch {
    channelHealth = [{ name: '要闻、电影、游戏与小说', ok: false }];
  }
}
function usableBrief(a) {
  const t = display(a);
  return t.summary?.length > 12 && !/未提供摘要|没有提供摘要|请打开原文阅读/.test(t.summary);
}
function mix(items, groups) {
  const buckets = groups.map((fn) => items.filter(fn)),
    out = [];
  while (buckets.some((b) => b.length)) for (const b of buckets) if (b.length) out.push(b.shift());
  return out;
}
function subnav() {
  const host = $('#section-filters');
  host.hidden = !sections[view];
  host.replaceChildren();
  $('#filters').hidden = !host.hidden;
  if (!host.hidden)
    for (const name of ['全部', ...sections[view]]) {
      const b = el('button', name, sectionFilter === name ? 'active' : '');
      b.setAttribute('aria-pressed', String(sectionFilter === name));
      b.onclick = () => {
        sectionFilter = name;
        shown = PAGE_SIZE;
        render();
      };
      host.append(b);
    }
}
let loading = false,
  lastRevision;
async function load(force = false) {
  if (loading) return false;
  loading = true;
  let success = false;
  const extra = Promise.all([loadResources(), loadChannels()]);
  try {
    const r = await fetch('./library.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw Error('无法读取新闻，其他栏目仍可使用。');
    const v = await r.json();
    if (!Array.isArray(v.articles)) throw Error('新闻库格式异常');
    library = v.articles.filter(validArticle).map((a) => ({ ...a, category: normalizedCategory(a) }));
    status = { ...(v.status || {}), running: false };
    status.stale = !status.lastSuccessfulAt || Date.now() - Date.parse(status.lastSuccessfulAt) > 3600000;
    success = true;
  } catch (err) {
    $('#status-title').textContent = '新闻库暂时不可用';
    $('#status-text').textContent = '请检查网络后重试';
    $('#notice').hidden = false;
    $('#notice').textContent = err.message;
  }
  try {
    await extra;
    today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
    if (success) showStatus();
    const revision = JSON.stringify([
      today,
      status.lastCheckedAt,
      discoveryStatus.generatedAt,
      discoveryStatus.error,
      channelHealth,
    ]);
    if (force || revision !== lastRevision) render();
    lastRevision = revision;
    return success;
  } finally {
    loading = false;
  }
}
$('#sync').onclick = async () => {
  window.RizhiLive?.sync(true);
  if (busy) return;
  busy = true;
  $('#sync').disabled = true;
  $('#sync').textContent = '正在读取…';
  try {
    if (await load(true)) notice('已读取最新发布内容。');
  } finally {
    busy = false;
    $('#sync').disabled = false;
    $('#sync').textContent = '刷新';
    window.RizhiGallery?.icon($('#sync'), 'refresh');
  }
};
function toggleSave(a, button) {
  const was = saved.has(a.id);
  was ? saved.delete(a.id) : saved.add(a.id);
  if (!was && !localArticles.some((x) => x.id === a.id)) localArticles.push(a);
  persist();
  $('#save-count').textContent = saved.size;
  button.textContent = was ? '☆' : '★';
  button.setAttribute('aria-pressed', String(!was));
  button.setAttribute('aria-label', (was ? '收藏：' : '取消收藏：') + display(a).title);
  button.classList.remove('saved-pop');
  void button.offsetWidth;
  button.classList.add('saved-pop');
  document.dispatchEvent(new CustomEvent('rizhi:save', { detail: { button, saved: !was } }));
  notice(was ? '已取消收藏' : '已收藏，稍后在「我的收藏」里继续读');
  if (view === 'saved') render();
}
function render() {
  if (!today) return;
  subnav();
  let start = ago(months),
    pool = all(),
    pending = 0;
  const q = $('#search').value.trim().toLowerCase();
  if (view === 'discover') pool = pool.filter((a) => a.isResource);
  else if (view === 'saved') pool = pool.filter((a) => saved.has(a.id));
  else if (sections[view]) {
    pool = pool.filter(
      (a) =>
        ['section', 'story'].includes(a.channel) &&
        sections[view].includes(a.category) &&
        (sectionFilter === '全部' || sectionFilter === a.category),
    );
    if (view === 'films') {
      pool.sort((a, b) =>
        a.category !== b.category
          ? a.category.localeCompare(b.category)
          : a.releaseDate && b.releaseDate
            ? a.category === '即将上映'
              ? a.releaseDate.localeCompare(b.releaseDate)
              : b.releaseDate.localeCompare(a.releaseDate)
            : 0,
      );
    }
    if (sectionFilter === '全部')
      pool = mix(
        pool,
        sections[view].map((c) => (a) => a.category === c),
      );
  } else {
    pool = pool.filter((a) => !a.isResource && a.channel !== 'story' && !a.releaseDate);
    if (view === 'all' || view === 'ai') {
      pool = pool.filter((a) => !rizhiContent.isToolUpdate(a) && (view === 'all' || a.channel !== 'section'));
      const week = new Date(today + 'T00:00:00Z');
      week.setUTCDate(week.getUTCDate() - 6);
      start = week.toISOString().slice(0, 10);
    }
    if (view === 'tools') pool = pool.filter(rizhiContent.isToolUpdate);
    if (view === 'archive' && !$('#archive-tools').checked)
      pool = pool.filter((a) => !rizhiContent.isToolUpdate(a));
    pool = pool.filter((a) => a.eventDate >= start && a.eventDate <= today);
    if (['all', 'ai'].includes(view) && language === 'zh') {
      pending = pool.filter((a) => isForeign(a) && !hasTranslation(a)).length;
      pool = pool.filter((a) => !isForeign(a) || hasTranslation(a));
    }
    if (view === 'all') {
      const ai = pool
        .filter((a) => a.channel !== 'section')
        .sort((a, b) => Number(!usableBrief(a)) - Number(!usableBrief(b)));
      const lanes = [
        ai.filter((_, i) => i % 2 === 0),
        ...['国内要闻', '电影新闻'].map((c) => pool.filter((a) => a.category === c)),
        ai.filter((_, i) => i % 2 === 1),
        pool.filter((a) => sections.games.includes(a.category)),
        pool.filter((a) => a.category === '国际要闻'),
        pool.filter((a) => a.category === '小说'),
      ];
      pool = [];
      while (lanes.some((x) => x.length)) for (const lane of lanes) if (lane.length) pool.push(lane.shift());
    }
  }
  const datePool = pool;
  if (view === 'tools') pool = rizhiContent.groupTools(pool);
  $('#pending-news').hidden = !pending;
  $('#pending-news').textContent = pending + ' 条外文消息正在整理，切换原文可查看。';
  const info = {
    films: '片单来自 1905 电影网，标注的是上映日。排片可能调整。',
    books: '每天一篇原创小故事。小说点开后可前往中国作家网阅读全文。',
    tools: '同一个工具的多个版本已放在一起。',
  };
  const missing = channelHealth.filter((x) => !x.ok);
  const extra =
    missing.length && (sections[view] || view === 'all') ? '部分来源暂未更新，可以在页尾查看状态。' : '';
  $('#reading-context').textContent = (info[view] || '') + extra;
  $('#reading-context').hidden = !$('#reading-context').textContent;
  if (view === 'discover') {
    const origin = $('#resource-origin').value,
      sort = $('#resource-sort').value,
      format = $('#resource-format').value;
    pool = pool.filter(
      (a) =>
        (resourceKind === 'all' || a.kind === resourceKind) &&
        (origin === 'all' || a.platform === origin) &&
        (format === 'all' || window.RizhiCatalog.type(a) === format),
    );
    pool.sort((a, b) =>
      sort === 'updated'
        ? (b.lastActivityAt || '').localeCompare(a.lastActivityAt || '')
        : sort === 'popular'
          ? (b.stars || b.downloads || 0) - (a.stars || a.downloads || 0)
          : Number(!!b.curated) - Number(!!a.curated) ||
            (b.lastActivityAt || '').localeCompare(a.lastActivityAt || ''),
    );
  }
  pool = pool.filter(
    (a) =>
      (!selected || view !== 'archive' || a.eventDate === selected) &&
      (cat === '全部' || a.category === cat) &&
      (!q ||
        JSON.stringify(a).toLowerCase().includes(q) ||
        (a.kind === 'model' && JSON.stringify(window.RizhiPlain.explain(a)).toLowerCase().includes(q))),
  );
  if (view === 'discover') {
    pool = window.RizhiCatalog.group(pool);
    if ($('#resource-sort').value === 'curated') {
      const seen = new Set(),
        first = [],
        other = [];
      for (const a of pool) {
        const p = a.kind === 'model' ? window.RizhiPlain.explain(a) : null;
        const key = p?.job || a.title;
        if (seen.has(key) || (p && !p.known) || (!p && !a.curated && !hasTranslation(a) && isForeign(a)))
          other.push(a);
        else {
          first.push(a);
          seen.add(key);
        }
      }
      const priority = (a) =>
        a.kind === 'model'
          ? Number(window.RizhiPlain.explain(a).specific)
          : Number(a.resourceType === 'workflow-file' || a.resourceType === 'space');
      first.sort((a, b) => priority(b) - priority(a));
      pool = [...first, ...other];
    }
  }
  $('#articles').dataset.view = view;
  $('#filters summary').textContent =
    (cat === '全部' ? '筛选主题' : cat) + ' · ' + (language === 'zh' ? '中文优先' : '原文');
  $('#save-count').textContent = saved.size;
  $('#count').textContent =
    pool.length + (view === 'discover' ? ' 项资源' : view === 'tools' ? ' 个项目' : ' 条内容');
  const headings = {
    all: '这几天，值得一读',
    ai: 'AI 新鲜事',
    world: '国内外要闻',
    games: '主机与 PC 游戏',
    films: '电影资讯与片单',
    books: '读一个故事',
    tools: '工具更新',
    saved: '我的收藏',
    archive: selected ? selected + ' 的消息' : '往期回看',
    discover: {
      all: '发现好用的工具',
      model: '这些模型能帮你做什么？',
      software: '好用的软件',
      workflow: '工作流与在线体验',
    }[resourceKind],
  };
  $('#list-title').textContent = headings[view];
  $('#archive').hidden = view !== 'archive';
  $('#resource-toolbar').hidden = view !== 'discover';
  const customFilters = ['origin', 'format', 'sort']
    .map((k) => $('#resource-' + k))
    .filter((s) => !['all', 'curated'].includes(s.value))
    .map((s) => s.options[s.selectedIndex].textContent);
  $('#resource-extra summary').textContent =
    (discoveryStatus.error ? '资源更新异常 · ' : '') +
    (customFilters.length ? customFilters.join(' · ') : '来源、排序与更新时间');
  const ds = discoveryStatus.status || {};
  $('#resource-status').textContent =
    discoveryStatus.error ||
    '已收录 ' +
      resources.length +
      ' 项资源 · 最近检查 ' +
      time(discoveryStatus.generatedAt) +
      (ds.state === 'failed'
        ? ' · 来源更新失败，显示保留的资源'
        : ds.state === 'partial'
          ? ' · 部分来源暂不可用'
          : '');
  $('#articles').replaceChildren();
  if (!pool.length) {
    const box = el('div', undefined, 'empty');
    box.append(
      el('h3', view === 'saved' ? '把感兴趣的内容，留在这里' : '暂时没有符合条件的内容'),
      el('p', view === 'saved' ? '点击星标，即可保存新闻或资源。' : '试试更换分类、来源、日期或搜索词。'),
    );
    $('#articles').append(box);
  }
  pool.slice(0, shown).forEach((a, i) => {
    const text = rizhiContent.isToolUpdate(a) && language === 'zh' ? rizhiContent.toolText(a) : display(a),
      card = el('article', undefined, 'news-card' + (a.isResource ? ' resource-card' : ''));
    if (a.kind === 'model' && language === 'zh') card.dataset.model = 'true';
    card.dataset.category = a.category;
    card.dataset.channel =
      Object.keys(sections).find((k) => sections[k].includes(a.category)) ||
      (a.isResource ? 'resource' : 'ai');
    card.style.setProperty('--delay', Math.min(i, 6) * 25 + 'ms');
    const top = el('div', undefined, 'card-top'),
      save = el('button', saved.has(a.id) ? '★' : '☆', 'save');
    save.setAttribute('aria-label', (saved.has(a.id) ? '取消收藏：' : '收藏：') + text.title);
    save.setAttribute('aria-pressed', String(saved.has(a.id)));
    save.onclick = () => toggleSave(a, save);
    top.append(el('span', a.category, 'category'), save);
    const meta = el('div', undefined, 'meta');
    meta.append(
      el('span', a.company, 'company'),
      el(
        'span',
        (rizhiContent.isToolUpdate(a)
          ? a.relatedUpdates
            ? '最近记录 '
            : '版本日期 '
          : a.isResource
            ? a.dateLabel + ' '
            : '') + a.eventDate,
      ),
    );
    if (a.releaseDate) meta.lastChild.textContent = a.releaseDate + ' 上映';
    if (a.channel === 'story') meta.lastChild.textContent = a.eventDate === today ? '今日故事' : '故事集';
    if (a.kind === 'model' && language === 'zh') {
      meta.lastChild.textContent = window.RizhiPlain.explain(a).name;
      meta.lastChild.title = a.originalTitle;
    }
    const title = el('button', text.title, 'article-title');
    title.onclick = () => openArticle(a);
    const bottom = el('div', undefined, 'card-bottom'),
      mode = el('span', label(a), 'mode'),
      read = el(
        'button',
        a.channel === 'story'
          ? '读故事 →'
          : a.category === '小说'
            ? '去阅读 ↗'
            : a.isResource
              ? '怎么用 →'
              : '阅读 →',
        'text-button',
      );
    read.onclick = () => openArticle(a);
    top.insertBefore(meta, save);
    bottom.append(mode, read);
    card.append(top, title);
    const takeaway = !a.isResource && language === 'zh' && (a.translation?.simple || a.simple);
    const brief = takeaway && /[\u3400-\u9fff]{2}/.test(takeaway) ? takeaway : text.summary;
    if (brief && brief !== text.title && !/未提供摘要|请打开原文阅读/.test(brief))
      card.append(el('p', brief, 'card-summary'));
    if (a.resourceType === 'space') mode.textContent = window.RizhiCatalog.state(a);
    if (a.resourceType === 'workflow-file') mode.textContent = '可下载流程文件';
    if (a.relatedUpdates) mode.textContent = (a.recordCount || a.relatedUpdates.length) + ' 条版本记录';
    if (a.kind === 'model' && a.variants) mode.textContent += ' · ' + a.variants.length + ' 个版本';
    card.append(bottom);
    card.addEventListener('click', (event) => {
      if (!event.target.closest('button,a,input,select') && !window.getSelection()?.toString())
        openArticle(a);
    });
    $('#articles').append(card);
  });
  $('#load-more').hidden = pool.length <= shown;
  $('#load-more').textContent = '再看 ' + Math.min(PAGE_SIZE, Math.max(0, pool.length - shown)) + ' 项内容';
  const cal = $('#calendar');
  cal.replaceChildren();
  if (view === 'archive') {
    const counts = new Map();
    datePool.forEach((a) => counts.set(a.eventDate, (counts.get(a.eventDate) || 0) + 1));
    const dates = [...counts.keys()].sort();
    const monthsHere = [...new Set(dates.map((d) => d.slice(0, 7)))].reverse();
    if (!monthsHere.includes(calendarMonth)) calendarMonth = monthsHere[0] || '';
    if (calendarMonth) {
      const nav = el('div', undefined, 'month-picker');
      for (const m of monthsHere) {
        const btn = el('button', m.slice(0, 4) + ' 年 ' + Number(m.slice(5)) + ' 月');
        btn.setAttribute('aria-pressed', String(m === calendarMonth));
        btn.onclick = () => {
          if (selected && selected.slice(0, 7) !== m) {
            selected = '';
            $('#date').value = '';
            shown = PAGE_SIZE;
          }
          calendarMonth = m;
          render();
        };
        nav.append(btn);
      }
      const group = el('div', undefined, 'month');
      group.append(nav);
      const days = el('div', undefined, 'days');
      for (const day of '一二三四五六日') days.append(el('span', '周' + day, 'weekday'));
      const first = new Date(calendarMonth + '-01T00:00:00Z');
      const offset = (first.getUTCDay() + 6) % 7;
      const end = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
      for (let i = 1; i <= end; i++) {
        const d = calendarMonth + '-' + String(i).padStart(2, '0');
        if (!counts.has(d)) {
          const empty = el('span', i, 'idle-day');
          if (i === 1) empty.style.gridColumnStart = String(offset + 1);
          days.append(empty);
          continue;
        }
        const b = el('button', undefined, selected === d ? 'day active' : 'day');
        if (i === 1) b.style.gridColumnStart = String(offset + 1);
        b.style.setProperty('--heat', Math.min(19, 4 + Math.sqrt(counts.get(d)) * 1.4) + '%');
        b.append(el('b', Number(d.slice(8))), el('small', counts.get(d) + ' 条'));
        b.setAttribute('aria-label', d + ' 的消息');
        b.setAttribute('aria-pressed', String(selected === d));
        b.onclick = () => {
          selected = d;
          shown = PAGE_SIZE;
          $('#date').value = d;
          render();
        };
        days.append(b);
      }
      group.append(days);
      cal.append(group);
    }
  }
  $('#date').min = start;
  $('#date').max = today;
}
$('#load-more').onclick = () => {
  const oldCount = $('#articles').children.length;
  shown += PAGE_SIZE;
  render();
  $('#articles').children[oldCount]?.querySelector('.article-title')?.focus({ preventScroll: true });
};
function section(parent, title, text) {
  if (!text) return;
  const s = el('section', undefined, 'detail-section');
  s.append(el('h3', title), el('p', text));
  parent.append(s);
}
const GLOSSARY = [
  ['大模型', '用大量资料训练的 AI 模型，能处理语言、图像等任务；回答仍可能出错。'],
  ['Agent', '能按目标调用工具、执行多个步骤的 AI 助手。能做到哪一步，取决于权限、工具和任务。'],
  ['多模态', '能处理不止一种信息，例如同时理解文字、图片和声音。'],
  ['推理', '模型为解决问题进行的分析过程；“推理更强”不代表每次回答都正确。'],
  [
    '开源 / 开放权重',
    '开源通常涉及代码和许可；开放权重允许下载模型参数，两者并不完全相同，使用前要看许可证。',
  ],
  ['上下文窗口', '模型一次能参考的信息容量。可以想成它做这次任务时桌面上能摊开的资料。'],
  ['Token', '模型处理文字时使用的小片段，可能是一个字、词的一部分或标点；常用于计算容量和费用。'],
  ['API', '软件调用另一个服务的接口。例如把文本交给 AI，再把结果接回自己的程序。'],
];
function addGlossary(root) {
  const s = el('section', undefined, 'detail-section');
  s.append(el('h3', '随手查 · AI 小词典'));
  const chips = el('div', undefined, 'glossary-chips'),
    definition = el('p', undefined, 'glossary-definition');
  definition.hidden = true;
  definition.setAttribute('aria-live', 'polite');
  GLOSSARY.forEach(([word, text]) => {
    const b = el('button', word);
    b.onclick = () => {
      definition.textContent = word + '：' + text;
      definition.hidden = false;
    };
    chips.append(b);
  });
  s.append(chips, definition);
  root.append(s);
}
function openArticle(a, choice = language) {
  if (a.channel === 'story' && window.RizhiReading.stories[a.storyIndex])
    return window.RizhiDay.storyReader(a.storyIndex);
  if (a.channel === 'section') {
    const d = $('#detail'),
      r = $('#detail-body'),
      link = el(
        'a',
        a.category === '小说'
          ? '到中国作家网阅读 ↗'
          : a.releaseDate
            ? '查看电影介绍 ↗'
            : '到来源网站阅读全文 ↗',
        'resource-launch',
      );
    link.href = safeURL(a.sources[0].url);
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    r.replaceChildren(
      el('div', a.company + ' · ' + (a.releaseDate ? a.releaseDate + ' 上映' : a.eventDate), 'meta'),
      el('h2', a.title),
    );
    if (a.summary) r.append(el('p', a.summary, 'lead'));
    r.append(link);
    if (!d.open) d.showModal();
    d.scrollTop = 0;
    return;
  }
  if (rizhiContent.isToolUpdate(a)) {
    openTool(a, choice);
    return;
  }
  if (a.isResource) {
    openResource(a, choice);
    return;
  }
  const dialog = $('#detail'),
    root = $('#detail-body'),
    text = display(a, choice),
    wasOpen = dialog.open,
    oldScroll = dialog.scrollTop;
  root.replaceChildren();
  const controls = el('div', undefined, 'reader-controls');
  if (hasTranslation(a)) {
    for (const [value, title] of [
      ['zh', '中文整理'],
      ['original', '来源原文'],
    ]) {
      const b = el('button', title, choice === value ? 'active' : '');
      b.setAttribute('aria-pressed', String(choice === value));
      b.onclick = () => {
        openArticle(a, value);
        root.querySelector('.reader-controls .active')?.focus({ preventScroll: true });
      };
      controls.append(b);
    }
  } else
    controls.append(
      el(
        'span',
        a.mode === 'explained' ? '中文解说' : isForeign(a) ? '原文 · 等待翻译' : '中文来源摘要',
        'mode',
      ),
    );
  const save = el('button', saved.has(a.id) ? '已收藏' : '收藏这条');
  save.onclick = () => {
    const was = saved.has(a.id);
    was ? saved.delete(a.id) : saved.add(a.id);
    if (!was && !localArticles.some((x) => x.id === a.id)) localArticles.push(a);
    persist();
    save.textContent = was ? '收藏这条' : '已收藏';
    render();
  };
  controls.append(save);
  root.append(
    controls,
    el('div', a.company + ' · ' + a.eventDate + ' · ' + a.category, 'meta'),
    el('h2', text.title),
    el('p', text.summary, 'lead'),
  );
  if (hasTranslation(a))
    root.append(
      el(
        'p',
        'AI 中文整理 · 根据来源标题与摘要生成，产品名和版本号保留，可切换原文核对。',
        'translation-note',
      ),
    );
  else if (isForeign(a))
    root.append(
      el('p', '这条消息还在等待中文翻译，原始内容已保留；后续后台更新会继续补译。', 'translation-note'),
    );
  if (choice === 'zh' && hasTranslation(a) && a.translation?.simple && a.mode !== 'explained')
    section(root, '一句话看懂', a.translation.simple);
  if (a.mode === 'explained') {
    section(root, '一句话看懂', a.simple);
    section(root, '与你有什么关系', a.impact);
    section(root, '打个熟悉的比方', a.analogy);
    if (a.changes?.length) {
      const s = el('section', undefined, 'detail-section');
      s.append(el('h3', '前后有什么变化'));
      const table = el('table'),
        head = el('tr');
      head.append(el('th', '原来的方式'), el('th', '这次的变化'));
      table.append(head);
      a.changes.forEach((c) => {
        const tr = el('tr');
        tr.append(el('td', c.before), el('td', c.after));
        table.append(tr);
      });
      s.append(table);
      root.append(s);
    }
    if (a.diagram?.length) {
      const flow = el('div', undefined, 'flow');
      flow.append(el('strong', '工作流程 · 原创示意'));
      const nodes = el('div', undefined, 'nodes');
      a.diagram.forEach((n) => {
        const node = el('div', undefined, 'node');
        node.append(el('b', n.label), el('p', n.detail));
        nodes.append(node);
      });
      flow.append(nodes, el('small', '帮助理解的示意图，非产品实测截图。'));
      root.append(flow);
    }
    section(root, '工作里怎么用', a.example);
    if (a.steps?.length) {
      const s = el('section', undefined, 'detail-section');
      s.append(el('h3', '可以从这里开始'));
      const list = el('ol');
      a.steps.forEach((t) => list.append(el('li', t)));
      s.append(list);
      root.append(s);
    }
    section(root, '开放情况', a.availability);
    section(root, '需要留意', a.limits);
    if (a.explanationNote) root.append(el('small', a.explanationNote, 'note'));
  } else
    section(
      root,
      '接下来怎么看',
      '以上是来源提供的摘要' +
        (hasTranslation(a) ? '的中文整理' : '') +
        '。要确认完整功能、使用条件和开放范围，可以打开文末来源继续阅读。',
    );
  addGlossary(root);
  const sources = el('section', undefined, 'detail-section');
  sources.append(el('h3', '原始来源'));
  for (const s of a.sources) {
    const url = safeURL(s.url);
    if (!url) continue;
    const link = el('a', s.title || a.company + ' · 原文', 'source-link');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    sources.append(link);
    if (isForeign(a)) {
      const translatedLink = el('a', '用中文阅读这篇原文', 'source-link');
      translatedLink.href =
        'https://translate.google.com/translate?sl=auto&tl=zh-CN&u=' + encodeURIComponent(url);
      translatedLink.target = '_blank';
      translatedLink.rel = 'noopener noreferrer';
      sources.append(translatedLink);
    }
  }
  root.append(sources, el('small', '收录／检查：' + time(a.checkedAt || a.collectedAt), 'note'));
  if (!wasOpen) {
    dialog.showModal();
    dialog.scrollTop = 0;
  } else dialog.scrollTop = oldScroll;
}
function openTool(a, choice = language) {
  const dialog = $('#detail'),
    root = $('#detail-body'),
    text = rizhiContent.toolText(a),
    g = text.guide;
  root.replaceChildren();
  const controls = el('div', undefined, 'reader-controls');
  for (const [value, title] of [
    ['zh', '中文说明'],
    ['original', '开发者原文'],
  ]) {
    const b = el('button', title, value === choice ? 'active' : '');
    b.setAttribute('aria-pressed', String(value === choice));
    b.onclick = () => openTool(a, value);
    controls.append(b);
  }
  const save = el('button', saved.has(a.id) ? '已收藏' : '收藏这条');
  save.onclick = () => toggleSave(a, save);
  controls.append(save);
  root.append(
    controls,
    el('div', a.eventDate + ' · 工具版本记录', 'meta'),
    el('h2', choice === 'original' ? a.title : text.title),
  );
  if (choice === 'original') root.append(el('p', a.summary, 'lead'));
  else {
    section(root, '它是什么', g.what);
    section(root, '和我有什么关系', g.who);
    section(root, '这次先了解什么', text.nature.note);
    if (g.steps) {
      const flow = el('div', undefined, 'flow'),
        nodes = el('div', undefined, 'nodes');
      flow.append(el('strong', '工作方式 · 通用示意'));
      for (const label of g.steps) {
        const node = el('div', undefined, 'node');
        node.append(el('b', label));
        nodes.append(node);
      }
      flow.append(nodes);
      root.append(flow);
    }
    const details = el('details', undefined, 'technical-details');
    details.append(el('summary', '查看具体改动（偏技术）'));
    details.append(el('p', '记录版本：' + a.title));
    details.append(
      el(
        'p',
        hasTranslation(a)
          ? a.translation.summary
          : '这份发布说明还没有可读的中文细节，可以打开官方原文核对。',
      ),
    );
    root.append(details);
  }
  const related =
    a.relatedUpdates ||
    all().filter(
      (x) =>
        !x.isResource &&
        rizhiContent.isToolUpdate(x) &&
        rizhiContent.projectKey(x) === rizhiContent.projectKey(a),
    );
  if (related.length > 1) {
    const history = el('details', undefined, 'technical-details');
    history.append(el('summary', '这个项目的其他版本（' + related.length + ' 条）'));
    for (const row of related.slice(0, 12)) {
      const b = el('button', row.eventDate + ' · ' + row.title, 'version-row');
      b.onclick = () => openTool(row, 'zh');
      history.append(b);
    }
    root.append(history);
  }
  const key = rizhiContent.projectKey(a);
  if (/^[a-z0-9_.-]+\/[a-z0-9_.-]+$/i.test(key)) {
    const intro = el('a', '查看官方项目介绍', 'source-link');
    intro.href = 'https://github.com/' + key;
    intro.target = '_blank';
    intro.rel = 'noopener noreferrer';
    root.append(intro);
  }
  const link = el('a', '打开官方发布说明', 'source-link');
  link.href = safeURL(a.sources[0].url);
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  root.append(link, el('p', '项目介绍说明的是工具的一般用途；具体版本改动以官方发布说明为准。', 'note'));
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}

function openResource(a, choice = language, keepAdvanced = false) {
  const plain = a.kind === 'model' ? window.RizhiPlain.explain(a) : null;
  const advanced = el('details', undefined, 'technical-details');
  advanced.open = keepAdvanced;
  advanced.append(el('summary', '查看参数、版本区别与安装说明'));

  const root = $('#detail-body'),
    text = display(a, choice),
    dialog = $('#detail'),
    p = window.RizhiCatalog.profile(a);
  root.replaceChildren();
  const controls = el('div', undefined, 'reader-controls');
  for (const [value, title] of [
    ['zh', '中文整理'],
    ['original', '项目原文'],
  ]) {
    const b = el('button', title, value === choice ? 'active' : '');
    b.setAttribute('aria-pressed', String(value === choice));
    b.onclick = () => openResource(a, value);
    controls.append(b);
  }
  root.append(
    controls,
    el('div', a.platform + ' · ' + a.category + ' · ' + (a.assetType || '资源'), 'meta'),
    el('h2', text.title),
    el('p', text.summary, 'lead'),
  );
  if (plain) {
    if (choice === 'zh') root.append(el('p', plain.limit, 'plain-limit'));
    root.append(el('p', a.originalTitle, 'model-id'));
    if (a.variants) {
      const variants = el('section', undefined, 'variant-picker');
      variants.append(el('h3', '切换版本'));
      for (const v of a.variants) {
        const b = el('button', v.originalTitle.split('/').pop(), a.id === v.id ? 'active' : '');
        b.setAttribute('aria-pressed', String(a.id === v.id));
        b.onclick = () => openResource({ ...v, variants: a.variants }, choice, true);
        variants.append(b);
      }
      advanced.append(variants);
    }
    if (p) {
      section(advanced, '详细介绍', p.summary);
      section(advanced, '这个版本有什么不同', p.difference);
      section(advanced, '实际例子', p.example);
      section(advanced, '安装和使用', p.start);
      section(advanced, '需要准备什么', p.requirements);
    } else section(advanced, '从哪里开始', a.start);
    if (a.modelFacts?.length) {
      const specs = el('dl', undefined, 'model-specs');
      for (const fact of a.modelFacts) {
        specs.append(el('dt', fact.label), el('dd', fact.value));
      }
      advanced.append(specs, el('p', '文件大小和运行所需的内存可能不同。', 'note'));
    }
    if (a.downloads != null) advanced.append(el('p', '近月下载 ' + Number(a.downloads).toLocaleString()));
    section(advanced, '许可与访问条件', a.license + (a.gated ? ' · 模型需要申请访问。' : ''));
    if (a.gated) root.append(el('p', '需先申请访问。', 'note'));
  } else {
    section(root, '适合谁', a.fit);
    section(root, '怎样开始', a.start);
    section(root, '需要准备什么', a.requirements);
    section(root, '使用条件', a.license);
    if (a.stars != null) root.append(el('p', 'GitHub 星标 ' + Number(a.stars).toLocaleString(), 'note'));
  }
  if (a.resourceType === 'space')
    section(
      root,
      '在线体验状态',
      window.RizhiCatalog.state(a) + '；这是最近检查时的服务状态，打开后可能仍需登录、排队或等待唤醒。',
    );
  if (a.resourceType === 'workflow-file') {
    section(
      root,
      '文件与配套环境',
      a.workflowFormat + ' · ' + a.nodeCount + ' 个节点。JSON 保存流程连接，不包含模型权重。',
    );
    const nodes = el('details', undefined, 'technical-details');
    nodes.append(el('summary', '查看流程使用的节点类型'), el('p', (a.nodeTypes || []).join(' · ')));
    root.append(nodes);
  }
  function link(label, url, cls) {
    const href = safeURL(url);
    if (!href) return;
    const b = el('a', label, cls);
    b.href = href;
    b.target = '_blank';
    b.rel = 'noopener noreferrer';
    root.append(b);
  }
  link(
    a.resourceType === 'space'
      ? '打开在线体验'
      : a.resourceType === 'workflow-file'
        ? '查看流程原文件'
        : a.platform === 'GitHub'
          ? '打开 GitHub 项目'
          : '到 Hugging Face 看模型',
    a.url,
    'resource-launch',
  );
  if (a.downloadURL) {
    link('下载工作流 JSON', a.downloadURL, 'resource-launch secondary-launch');
    const download = root.querySelector('.secondary-launch');
    if (
      download &&
      download.href.startsWith('https://raw.githubusercontent.com/Comfy-Org/workflow_templates/')
    ) {
      download.onclick = async (event) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey) return;
        event.preventDefault();
        if (download.getAttribute('aria-busy') === 'true') return;
        download.setAttribute('aria-busy', 'true');
        download.textContent = '正在获取流程…';
        try {
          const file = await fetch(download.href, {
            credentials: 'omit',
            signal: AbortSignal.timeout(16000),
          });
          if (!file.ok) throw Error();
          const payload = await file.text(),
            graph = JSON.parse(payload);
          if (!Array.isArray(graph.nodes) || !graph.nodes.length || !Array.isArray(graph.links))
            throw Error();
          const a = el('a');
          a.download = download.href.split('/').pop();
          a.href = URL.createObjectURL(new Blob([payload], { type: 'application/json' }));
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 30000);
          download.textContent = '下载工作流 JSON';
        } catch {
          download.textContent = '直接打开 JSON，另存到本机 ↗';
          download.onclick = null;
        } finally {
          download.removeAttribute('aria-busy');
        }
      };
    }
  }
  for (const source of (a.sources || []).slice(1))
    link(source.title || '官方说明', source.url, 'source-link');
  if (a.kind === 'model') {
    const names = new Set([a.originalTitle, ...(a.variants || []).map((v) => v.originalTitle)]);
    const related = resources.filter(
      (r) => r.kind === 'workflow' && r.relatedModels?.some((n) => names.has(n)),
    );
    if (related.length) {
      const box = el('section', undefined, 'related-resources');
      box.append(el('h3', '配套工作流与在线体验'));
      for (const r of related) {
        const b = el('button', r.title + ' · ' + r.assetType);
        b.onclick = () => openResource(r, 'zh');
        box.append(b);
      }
      root.append(box);
    }
  }
  if (a.tags?.length) (plain ? advanced : root).append(el('p', '项目标签：' + a.tags.join(' · '), 'note'));
  if (plain) {
    root.append(advanced);
    addGlossary(advanced);
  }
  (plain ? advanced : root).append(
    el('p', a.verification, 'translation-note'),
    el(
      'p',
      (a.lastActivityAt ? '项目最近更新：' + time(a.lastActivityAt) : '项目未提供更新时间') +
        ' · 本站检查：' +
        time(a.checkedAt),
      'note',
    ),
  );
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
function setActive(nodes, current) {
  nodes.forEach((n) => {
    const active = n === current;
    n.classList.toggle('active', active);
    n.setAttribute('aria-pressed', String(active));
  });
}
function chooseView(value) {
  sectionFilter = '全部';
  if (value !== view) $('#search').value = '';
  view = value;
  calendarMonth = '';
  selected = '';
  cat = '全部';
  shown = PAGE_SIZE;
  $('#date').value = '';
  setActive(document.querySelectorAll('.tabs button'), document.querySelector('[data-view="' + value + '"]'));
  setActive($('#categories').querySelectorAll('button'), $('#categories').querySelector('button'));
  render();
  document.dispatchEvent(new CustomEvent('rizhi:view', { detail: value }));
}
$('.tabs').onclick = (ev) => {
  const b = ev.target.closest('[data-view]');
  if (!b) return;
  if (b.dataset.view === 'discover') {
    $('#resource-format').value = 'all';
    $('#resource-origin').value = 'all';
    setResourceKind('all');
  }
  chooseView(b.dataset.view);
};
document.addEventListener('rizhi:stories', () => {
  chooseView('books');
  sectionFilter = '每日故事';
  render();
  $('#reading').scrollIntoView();
});
document.addEventListener('rizhi:day', () => {
  today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  render();
});

$('#hero-archive').onclick = () => {
  chooseView('archive');
  $('#reading').scrollIntoView({
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
  });
};
function chooseCategory(value) {
  cat = value;
  shown = PAGE_SIZE;
  setActive(
    $('#categories').querySelectorAll('button'),
    [...$('#categories').querySelectorAll('button')].find((n) => n.dataset.category === value),
  );
  render();
}
$('#categories').onclick = (ev) => {
  const b = ev.target.closest('button');
  if (b) chooseCategory(b.dataset.category);
};
$('.discovery').onclick = (ev) => {
  const b = ev.target.closest('[data-resource-kind]');
  if (b) {
    $('#search').value = '';
    $('#resource-origin').value = 'all';
    $('#resource-format').value = 'all';
    chooseView('discover');
    setResourceKind(b.dataset.resourceKind);
    $('#reading').scrollIntoView({
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
  }
};
$('#search').oninput = () => {
  shown = PAGE_SIZE;
  render();
};
$('#date').onchange = (ev) => {
  selected = ev.target.value;
  calendarMonth = selected.slice(0, 7);
  shown = PAGE_SIZE;
  render();
};
$('#clear-date').onclick = () => {
  selected = '';
  $('#date').value = '';
  shown = PAGE_SIZE;
  render();
};
document.querySelectorAll('[data-months]').forEach(
  (b) =>
    (b.onclick = () => {
      months = Number(b.dataset.months);
      selected = '';
      shown = PAGE_SIZE;
      $('#date').value = '';
      setActive(document.querySelectorAll('[data-months]'), b);
      render();
    }),
);
$('#archive-tools').onchange = () => {
  shown = PAGE_SIZE;
  render();
};
$('#resource-extra').open = matchMedia('(min-width: 980px)').matches;
$('#language').value = language;
$('#language').onchange = (ev) => {
  language = ev.target.value;
  try {
    localStorage.setItem('rizhi-language', language);
  } catch {}
  render();
};
function themeUI() {
  window.RizhiStudio?.syncTheme();
  const theme = document.documentElement.dataset.theme;
  document
    .querySelectorAll('[data-theme-choice]')
    .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.themeChoice === theme)));
  const color = theme === 'night' ? '#101521' : theme === 'forest' ? '#edf4f0' : '#f3f6fc';
  if (!window.RizhiStudio) document.querySelector('meta[name="theme-color"]').content = color;
}
$('#themes').onclick = () => {
  const open = $('#theme-menu').hidden;
  $('#theme-menu').hidden = !open;
  $('#themes').setAttribute('aria-expanded', String(open));
};
$('#theme-menu').onclick = (ev) => {
  const b = ev.target.closest('[data-theme-choice]');
  if (!b) return;
  document.documentElement.dataset.theme = b.dataset.themeChoice;
  try {
    localStorage.setItem('rizhi-theme', b.dataset.themeChoice);
  } catch {}
  themeUI();
  $('#theme-menu').hidden = true;
  $('#themes').setAttribute('aria-expanded', 'false');
  $('#themes').focus();
};
document.addEventListener('click', (ev) => {
  if (!ev.target.closest('.theme-control')) {
    $('#theme-menu').hidden = true;
    $('#themes').setAttribute('aria-expanded', 'false');
  }
});
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && !$('#theme-menu').hidden) {
    $('#theme-menu').hidden = true;
    $('#themes').setAttribute('aria-expanded', 'false');
    $('#themes').focus();
  }
});
themeUI();
$('#show-status').onclick = () => {
  const body = $('#health-body');
  body.replaceChildren();
  body.append(
    el('p', '最近检查：' + time(status.lastCheckedAt)),
    el('p', '最近一次成功读取来源：' + time(status.lastSuccessfulAt)),
    el('p', '库内最新消息日期：' + (status.latestArticleDate || '暂无')),
  );
  for (const s of [...(status.sources || []), ...channelHealth]) {
    const box = el('div', undefined, 'source-status');
    box.append(
      el('strong', (s.ok ? '✓ ' : '! ') + s.name),
      el('p', s.ok ? '读取 ' + s.count + ' 条。' : s.error || '未能更新'),
      el('small', time(s.checkedAt)),
    );
    body.append(box);
  }
  const foreign = library.filter((a) => !rizhiContent.isToolUpdate(a) && isForeign(a)),
    translatedCount = foreign.filter(hasTranslation).length;
  section(
    body,
    '中文翻译',
    '已翻译 ' +
      translatedCount +
      ' / ' +
      foreign.length +
      ' 条外文消息。' +
      (foreign.length > translatedCount
        ? '待翻译内容会随后台更新继续处理；失败时保留原文。'
        : '当前库内外文标题与摘要已完成翻译。'),
  );
  if (status.translation)
    section(
      body,
      '新版中文整理',
      '已整理 ' +
        status.translation.translated +
        ' / ' +
        status.translation.total +
        ' 条外文消息。' +
        (status.translation.pending
          ? '其余旧稿会在免费后台继续处理；检查未通过时保留原文或早期译文。'
          : '当前外文标题和来源摘要已完成本轮整理。'),
    );
  const resourceHealth = discoveryStatus.status || {};
  section(
    body,
    '开源发现',
    '目录 ' +
      resources.length +
      ' 项；来源检查 ' +
      (resourceHealth.sourcesOk || 0) +
      ' / ' +
      (resourceHealth.sourcesTotal || 0) +
      ' 成功。最近一次成功：' +
      time(discoveryStatus.lastSuccessfulAt),
  );
  for (const item of resourceHealth.sources || []) {
    if (!item.ok) body.append(el('p', item.name + '：本次读取失败，已保留之前的资源。', 'note'));
  }
  const modelLink = el('a', '中文整理：Qwen 文字模型 · 模型与许可', 'source-link');
  modelLink.href = 'https://huggingface.co/Qwen/Qwen3-4B-GGUF';
  modelLink.target = '_blank';
  modelLink.rel = 'noopener noreferrer';
  body.append(modelLink);
  section(
    body,
    '更新方式',
    '后台约每 30 分钟采集公开新闻源，并使用离线 AI 翻译包处理英文标题与摘要。翻译完成后随网站发布；运行失败时会在后续计划重试。这里的刷新按钮只读取已发布数据。',
  );
  if (status.translation?.state === 'unavailable')
    body.append(el('p', '最近一次翻译服务未能完成运行，将在后续计划重试。'));
  $('#health').showModal();
};
$('#health-footer').onclick = () => $('#show-status').click();
$('#open-glossary').onclick = () => {
  const body = $('#glossary-body');
  body.replaceChildren();
  body.append(el('p', '几个常见词，用日常话说明白。'));
  GLOSSARY.forEach(([word, text]) => {
    const s = el('section', undefined, 'glossary-entry');
    s.append(el('h3', word), el('p', text));
    body.append(s);
  });
  $('#glossary').showModal();
};
for (const id of ['detail', 'health', 'glossary']) {
  $('#close-' + id).onclick = () => $('#' + id).close();
  const d = $('#' + id);
  d.addEventListener('click', (ev) => {
    if (ev.target === d) {
      const r = d.getBoundingClientRect();
      if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom)
        d.close();
    }
  });
}
$('#export').onclick = () => {
  const data = {
      format: 'ai-rizhi-independent',
      version: 2,
      articles: all(),
      daily: window.RizhiDay.backup(),
      saved: [...saved],
      exportedAt: new Date().toISOString(),
    },
    a = el('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  a.download = 'AI日知-完整备份.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$('#import').onchange = async (ev) => {
  try {
    const f = ev.target.files[0];
    if (!f) return;
    if (f.size > 12 * 1024 * 1024) throw Error('备份超过 12MB');
    const b = JSON.parse(await f.text()),
      items =
        b.format === 'ai-rizhi-independent'
          ? b.articles
          : b.format === 'ai-rizhi' && Array.isArray(b.issues)
            ? b.issues.flatMap((i) => i.articles)
            : null;
    if (!Array.isArray(items) || items.length > 10000 || !items.every(validArticle))
      throw Error('请选择有效的 AI 日知备份');
    const m = new Map(localArticles.map((a) => [a.id, a]));
    items.forEach((a) => m.set(a.id, { ...a, mode: a.mode || 'explained', localImport: true }));
    localArticles = [...m.values()];
    window.RizhiDay.restore(b.daily);
    for (const id of b.saved || b.bookmarks || []) if (typeof id === 'string') saved.add(id);
    persist();
    shown = PAGE_SIZE;
    render();
    notice('已导入本机，网站公共新闻不受影响。');
  } catch (err) {
    notice(err.message);
  } finally {
    ev.target.value = '';
  }
};
$('.file-button').onkeydown = (ev) => {
  if (ev.key === 'Enter' || ev.key === ' ') {
    ev.preventDefault();
    $('#import').click();
  }
};
const CATEGORIES = [
  '全部',
  '开源模型',
  '模型进展',
  'GitHub 软件',
  '图像与设计',
  '视频与动画',
  '音频与语音',
  '编程与 Agent',
  'ComfyUI 工作流',
  '自动化工作流',
  '本地部署',
  '数据与训练',
  '论文与研究',
  '产品动态',
  '行业观察',
];
function normalizedCategory(a) {
  if (a.category === '创作工具') {
    const t = (a.title + ' ' + a.summary).toLowerCase();
    return /video|视频|动画/.test(t)
      ? '视频与动画'
      : /audio|music|speech|语音|音频|音乐/.test(t)
        ? '音频与语音'
        : '图像与设计';
  }
  return a.category;
}
for (const value of CATEGORIES) {
  const b = el('button', value, value === '全部' ? 'active' : '');
  b.dataset.category = value;
  b.setAttribute('aria-pressed', String(value === '全部'));
  $('#categories').append(b);
}
function setResourceKind(value) {
  resourceKind = value;
  cat = '全部';
  shown = PAGE_SIZE;
  setActive(document.querySelectorAll('[data-kind]'), document.querySelector('[data-kind="' + value + '"]'));
  setActive($('#categories').querySelectorAll('button'), $('#categories').querySelector('button'));
  render();
}
$('.resource-kinds').onclick = (event) => {
  const b = event.target.closest('[data-kind]');
  if (b) {
    const source = $('#resource-origin');
    if (
      (source.value === 'Hugging Face' && b.dataset.kind === 'software') ||
      (source.value === 'GitHub' && b.dataset.kind === 'model')
    )
      source.value = 'all';
    $('#resource-format').value = 'all';
    setResourceKind(b.dataset.kind);
  }
};
$('#resource-format').onchange = (ev) => {
  const value = ev.target.value;
  setResourceKind(value === 'all' ? 'all' : value === 'weights' ? 'model' : 'workflow');
};
$('#resource-origin').onchange = () => {
  shown = PAGE_SIZE;
  render();
};
$('#resource-sort').onchange = () => {
  shown = PAGE_SIZE;
  render();
};
document.addEventListener('rizhi:topic', (event) => {
  const topic = event.detail;
  $('#search').value = '';
  $('#resource-origin').value = 'all';
  $('#resource-format').value = 'all';
  if (['开源模型', 'GitHub 软件', 'ComfyUI 工作流', '自动化工作流', '本地部署'].includes(topic)) {
    chooseView('discover');
    setResourceKind('all');
  } else chooseView('ai');
  if (topic === 'GitHub 软件') {
    $('#resource-origin').value = 'GitHub';
    setResourceKind('all');
  } else chooseCategory(topic);
  $('#reading').scrollIntoView({
    behavior: document.documentElement.dataset.motion === 'off' ? 'auto' : 'smooth',
  });
});
load();
setInterval(() => {
  if (!document.hidden && !busy && !document.querySelector('dialog[open]')) load();
}, 60000);

// The map and the regular tabs share one directory and one set of filters.
function mapItems(id) {
  const allItems = all();
  if (id === 'space') return allItems.filter((a) => a.resourceType === 'space');
  if (['model', 'workflow', 'software'].includes(id)) {
    return allItems.filter(
      (a) =>
        a.kind === id &&
        (id !== 'workflow' || a.resourceType === 'workflow-file') &&
        (id !== 'model' || window.RizhiPlain.explain(a).known) &&
        (a.curated || !isForeign(a) || hasTranslation(a)),
    );
  }
  if (id === 'story') return storyList();
  if (id === 'novel') return allItems.filter((a) => a.category === '小说');
  if (sections[id]) return allItems.filter((a) => sections[id].includes(a.category));
  return allItems.filter(
    (a) =>
      !a.channel &&
      !a.isResource &&
      !rizhiContent.isToolUpdate(a) &&
      (!isForeign(a) || hasTranslation(a)) &&
      a.eventDate <= today &&
      usableBrief(a),
  );
}
let lastPick = '';
window.RizhiAtlas = {
  preview(id) {
    const item = mapItems(id)[0];
    return item ? { title: display(item).title, open: () => openArticle(item) } : null;
  },
  random() {
    const pool = ['model', 'space', 'workflow', 'software', 'ai', 'games', 'world', 'films', 'story', 'novel']
      .map((k) =>
        mapItems(k)
          .slice(0, 16)
          .filter((a) => a.id !== lastPick),
      )
      .filter((group) => group.length);
    if (!pool.length) {
      notice('还在读取内容，请稍后再试。');
      return;
    }
    const group = pool[Math.floor(Math.random() * pool.length)];
    const article = group[Math.floor(Math.random() * group.length)];
    lastPick = article.id;
    openArticle(article);
  },
};
document.addEventListener('rizhi:explore', (event) => {
  const kind = event.detail?.kind;
  $('#search').value = '';
  $('#resource-origin').value = 'all';
  $('#resource-format').value = 'all';
  if (['model', 'software', 'workflow'].includes(kind)) {
    chooseView('discover');
    setResourceKind(kind);
  } else if (kind === 'space') document.querySelector('[data-hf-entry=space]').click();
  else if (['story', 'novel'].includes(kind)) {
    chooseView('books');
    sectionFilter = kind === 'story' ? '每日故事' : '小说';
    render();
  } else if (['ai', 'games', 'films', 'world'].includes(kind)) chooseView(kind);
  else return;
  $('#reading').scrollIntoView({
    behavior:
      document.documentElement.dataset.motion === 'off' ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'auto'
        : 'smooth',
  });
  $('#list-title').setAttribute('tabindex', '-1');
  $('#list-title').focus({ preventScroll: true });
});

document.querySelectorAll('[data-hf-entry]').forEach((b) =>
  b.addEventListener('click', () => {
    $('#search').value = '';
    $('#resource-origin').value = 'Hugging Face';
    $('#resource-format').value = b.dataset.hfEntry;
    chooseView('discover');
    setResourceKind(b.dataset.hfEntry === 'weights' ? 'model' : 'workflow');
  }),
);
