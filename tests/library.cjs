// node tests/library.cjs [base URL]. Reads only the site's published snapshots.
const { chromium } = require('../work/domqa/node_modules/playwright-core');
const assert = require('node:assert/strict');
const base = new URL(process.argv[2] || 'http://127.0.0.1:8786/');
const entry = (room) => {
  const url = new URL(base);
  url.searchParams.set('view', 'books');
  url.searchParams.set('room', room);
  url.searchParams.delete('genre');
  url.hash = '';
  return url.href;
};

async function exercise(page, width) {
  const $ = (s) => page.locator(s).first();
  const click = (s) => (width < 500 ? $(s).tap() : $(s).click());
  const text = (s) => $(s).textContent();
  const button = (room) => '#library-nav [data-room="' + room + '"]';
  const visit = (room) => page.goto(entry(room), { waitUntil: 'domcontentloaded', timeout: 45000 });
  const selected = async (room) => {
    await $('#reading[data-room="' + room + '"] #library-nav').waitFor({ timeout: 20000 });
    assert.equal(await page.locator('#library-nav [aria-pressed=true]').count(), 1);
    assert.equal(await $(button(room)).getAttribute('aria-pressed'), 'true');
    assert.equal(await $('#book-feature').isVisible(), room === 'short');
    assert.equal(await $('#library-panel').isVisible(), room !== 'short');
  };
  const fit = async (stage) => {
    const overflow = await page.evaluate(() => {
      const nodes = document.querySelectorAll(
        [
          'html',
          '#reading',
          '#library-nav',
          '#library-panel',
          '.source-chips',
          '.press-entry',
          '.press-entry footer',
          'dialog[open]',
          '#press-stats',
          '.volume-card',
          '.volume-actions',
          '.web-card',
          '.web-foot',
          '.web-controls',
          '.web-genre',
          '#web-source',
          '#web-status',
          '#volume .dialog-top',
          '.chapter-list button',
          '#volume-page',
          '.chapter-turn',
        ].join(','),
      );
      return [...nodes]
        .filter((n) => n.clientWidth && n.scrollWidth > n.clientWidth + 1)
        .map((n) => [n.id || n.className || n.tagName, n.clientWidth, n.scrollWidth]);
    });
    assert.deepEqual(overflow, [], width + 'px horizontal overflow at ' + stage);
  };
  await page.route('**/live.json*', (r) => r.abort());
  await page.route('https://commons.wikimedia.org/**', (r) => r.abort());
  const serials = page.waitForResponse((r) => new URL(r.url()).pathname.endsWith('/serials.json'), {
    timeout: 30000,
  });
  await visit('press');
  const { sources } = await (await serials).json();
  const active = sources.filter((s) => s.items.length);
  assert.ok(active.length > 1, 'need several active sources');
  await $('.press-entry').waitFor({ timeout: 20000 });
  await selected('press');
  assert.deepEqual(
    await page.locator('#library-nav [data-room]').evaluateAll((nodes) => nodes.map((n) => n.dataset.room)),
    ['short', 'novels', 'comics', 'press', 'classics'],
  );
  assert.deepEqual(await page.locator('.source-chip').allTextContents(), [
    '全部来源',
    ...active.map((s) => s.name),
  ]);
  await fit('all publishers');
  if (await $('.press-more').isVisible()) {
    const before = await page.locator('.press-entry').count();
    await click('.press-more');
    assert.ok((await page.locator('.press-entry').count()) > before);
    await fit('more titles');
  }
  const titles = () => page.locator('.press-title').allTextContents();
  const checkSource = async (source) => {
    assert.equal(await text('.source-chip[aria-pressed=true]'), source.name);
    const cards = await page.locator('.press-entry').evaluateAll((nodes) =>
      nodes.map((n) => ({
        publisher: n.querySelector('header span').textContent,
        title: n.querySelector('.press-title').textContent,
        url: n.querySelector('footer a').href,
        kind: n.querySelector('header strong').textContent,
      })),
    );
    assert.ok(cards.length);
    for (const row of cards) {
      assert.equal(row.publisher, source.name);
      assert.ok(
        source.items.some(
          (a) => a.title === row.title && a.kind === row.kind && new URL(a.url).href === row.url,
        ),
      );
    }
  };
  await click('.source-chip:nth-child(2)');
  await checkSource(active[0]);
  await click('#press-health');
  await $('#periodical-info[open]').waitFor();
  assert.equal(await page.locator('#press-stats section').count(), sources.length);
  assert.deepEqual(
    await page.locator('#press-stats section a').evaluateAll((links) => links.map((a) => a.href)),
    sources.map((s) => new URL(s.url).href),
  );
  await fit('source status');
  await click('#press-stats section:nth-of-type(' + (sources.indexOf(active[1]) + 1) + ') button');
  await $('#periodical-info').waitFor({ state: 'hidden' });
  await checkSource(active[1]);
  await click('.source-chip');
  const kinds = [...new Set(active.flatMap((s) => s.items.map((a) => a.kind)))].sort();
  assert.deepEqual((await page.locator('#press-kind option').allTextContents()).slice(1).sort(), kinds);
  assert.ok(kinds.length > 1);
  const kind = kinds.includes('声音故事') ? '声音故事' : kinds[0];
  await $('#press-kind').selectOption(kind);
  const shown = await page.locator('.press-entry header strong').allTextContents();
  assert.ok(shown.length && shown.every((s) => s === kind), 'genre filter');
  await fit('filtered periodicals');
  const first = await text('.press-title');
  const href = await $('.press-entry footer a').getAttribute('href');
  await $('#search').fill(first);
  assert.equal(await text('.press-title'), first);
  assert.ok((await titles()).length < shown.length || shown.length === 1);
  await click('.press-title');
  await $('#detail[open]').waitFor();
  assert.equal(await text('#detail-body h2'), first);
  assert.equal(await $('#detail-body .resource-launch').getAttribute('href'), href);
  await click('#close-detail');
  await click('.press-entry .save');
  assert.equal(await $('.press-entry .save').getAttribute('aria-pressed'), 'true');
  await click('.tabs [data-view=saved]');
  assert.equal(await $('#library-nav').isVisible(), false);
  assert.equal(await text('#articles .article-title'), first);
  await click('.tabs [data-view=books]');
  await selected('short');
  if (width > 960) {
    await $('#incoming .incoming-item').waitFor();
    await click('.incoming-head button');
    await selected('press');
    await click(button('short'));
    await selected('short');
  }
  await fit('short stories');
  await click(button('classics'));
  await $('.volume-card').waitFor();
  await selected('classics');
  await fit('classic catalog');

  const chapter = () => text('.chapter-body h2');
  const fontSize = () => $('.chapter-body p').evaluate((p) => parseFloat(getComputedStyle(p).fontSize));
  const fraction = () => $('#volume').evaluate((v) => v.scrollTop / (v.scrollHeight - v.clientHeight));
  const closeBook = async () => {
    await click('#volume-close');
    await $('#volume').waitFor({ state: 'hidden' });
  };
  await click('.volume-contents');
  const chapters = await page.locator('.chapter-list button strong').allTextContents();
  assert.ok(chapters.length > 2);
  await fit('contents');
  await click('.chapter-list button');
  assert.equal(await chapter(), chapters[0]);
  assert.ok(await $('.chapter-turn button').isDisabled());
  await click('.chapter-turn button:has-text("下一篇")');
  assert.equal(await chapter(), chapters[1]);
  await click('.chapter-turn button:has-text("上一篇")');
  assert.equal(await chapter(), chapters[0]);
  await click('.chapter-menu');
  assert.equal(await text('.chapter-list [aria-current] strong'), chapters[0]);
  await click('.chapter-list button:nth-child(3)');
  assert.equal(await chapter(), chapters[2]);
  const initial = await fontSize();
  await click('#font-plus');
  const larger = await fontSize();
  assert.ok(larger > initial);
  await click('#font-minus');
  assert.equal(await fontSize(), initial);
  await click('#font-plus');
  await fit('larger type');
  await $('#volume').evaluate((v) => {
    v.scrollTop = (v.scrollHeight - v.clientHeight) * 0.43;
  });
  const at = await fraction();
  assert.ok(Math.abs(at - 0.43) < 0.01);
  await closeBook();
  await page.locator('.volume-start:has-text("接着读")').first().waitFor();
  assert.ok((await text('.volume-progress')).includes(chapters[2]));
  await visit('classics');
  await $('.volume-card').waitFor({ timeout: 20000 });
  await selected('classics');
  await click('.volume-start');
  assert.equal(await chapter(), chapters[2]);
  assert.equal(await fontSize(), larger);
  assert.ok(Math.abs((await fraction()) - at) < 0.01, 'position survives navigation');
  await $('#volume').evaluate((v) => {
    v.scrollTop = (v.scrollHeight - v.clientHeight) * 0.68;
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await $('.volume-start:has-text("接着读")').waitFor({ timeout: 20000 });
  await click('.volume-start');
  assert.equal(await chapter(), chapters[2]);
  assert.ok(Math.abs((await fraction()) - 0.68) < 0.01, 'position survives reload with reader open');
  await fit('resumed chapter');
  await closeBook();
  await click(button('press'));
  await selected('press');
  await $('#press-kind').waitFor();
  await $('#press-kind').selectOption(kind);
  assert.equal(await text('.press-title'), first);
  assert.equal(await $('.press-entry .save').getAttribute('aria-pressed'), 'true');
  await click('.press-entry .save');
  assert.equal(await $('#save-count').textContent(), '0');
  // Compare the live DOM with this visit's snapshot, not hard-coded rankings.
  const comics = page.waitForResponse((r) => new URL(r.url()).pathname.endsWith('/comics.json'), {
    timeout: 30000,
  });
  await visit('comics');
  await selected('comics');
  const providers = (await (await comics).json()).sources;
  const series = providers.flatMap((s) => s.items);
  assert.ok(providers.filter((s) => s.items.length).length >= 2);
  await $('.web-card').waitFor({ timeout: 20000 });
  assert.equal(await text('.web-caption h2'), '漫画馆');
  const firstPick = await text('.spot-open');
  await click('.spot-next');
  assert.notEqual(await text('.spot-open'), firstPick);
  await click('.spot-prev');
  assert.equal(await text('.spot-open'), firstPick);
  await click('.spot-open');
  assert.equal(await text('#detail-label'), '漫画馆');
  assert.equal(await text('#detail-body h2'), firstPick);
  await click('#close-detail');
  await fit('comic recommendations');
  await click('.shelf-layout');
  await $('.web-grid.web-list').waitFor();
  await fit('comic list');
  await click('.shelf-layout');
  await click('.more-publishers');
  assert.ok((await page.locator('#press-stats .outlets a').count()) >= 2);
  await click('#close-press');
  const comicTitle = await text('.web-title');
  await $('#shelf-search').fill(comicTitle);
  const current = series.find((s) => s.title === comicTitle);
  assert.equal(await $('.web-foot a').getAttribute('href'), current.url);
  await click('.web-card .save');
  await click('.tabs [data-view=saved]');
  assert.equal(await text('#articles .article-title'), comicTitle);
  await click('#articles .save');
  await click('.tabs [data-view=all]');
  if (width > 960) {
    await click('#web-comics-link');
    await selected('comics');
  }
  const fiction = page.waitForResponse((r) => new URL(r.url()).pathname.endsWith('/webfiction.json'), {
    timeout: 30000,
  });
  await visit('novels');
  await selected('novels');
  const { sources: catalogs } = await (await fiction).json();
  const boards = catalogs.filter((s) => s.items.length);
  assert.ok(boards.length > 1, 'multiple active rankings');
  const webCards = page.locator('#library-panel .web-card');
  await webCards.first().waitFor({ timeout: 20000 });
  const checkBooks = async (books) => {
    const cards = await webCards.evaluateAll((nodes) =>
      nodes.map((n) => ({
        title: n.querySelector('.web-title').textContent,
        status: n.querySelector('.web-byline small').textContent,
        href: n.querySelector('.web-foot a').href,
        target: n.querySelector('a').target,
        rel: n.querySelector('a').rel,
        text: n.innerText,
      })),
    );
    assert.ok(cards.length, 'at least one matching book');
    assert.equal(new Set(cards.map((a) => a.href)).size, cards.length, 'no duplicate books');
    const rows = [];
    for (const card of cards) {
      const match = books.find((b) => b.title === card.title && new URL(b.url).href === card.href);
      assert.ok(match, card.title + ' should be in the filtered rankings');
      assert.ok(card.text.includes(match.author), card.title + ' byline');
      assert.equal(card.status, match.status);
      assert.match(card.href, /^https:\/\//);
      assert.equal(card.target, '_blank');
      assert.match(card.rel, /noopener/);
      rows.push(match);
    }
    return rows;
  };
  const allBooks = boards.flatMap((b) => b.items);
  const firstBatch = await checkBooks(allBooks);
  const key = (b) => JSON.stringify([b.title.trim(), b.author.trim()]);
  const count = new Set(allBooks.map(key)).size;
  assert.equal(parseInt(await text('.web-caption span')), count, 'book count excludes cross-listed works');
  if (count > firstBatch.length) {
    await click('#library-panel .press-more');
    const secondBatch = await checkBooks(allBooks);
    assert.ok(secondBatch.length > firstBatch.length);
    assert.equal(new Set(secondBatch.map(key)).size, secondBatch.length);
  }
  await fit('web fiction');
  await click('#press-health');
  await $('#periodical-info[open]').waitFor();
  assert.deepEqual(
    await page.locator('#press-stats section a').evaluateAll((links) => links.map((a) => a.href)),
    catalogs.map((s) => new URL(s.url).href),
  );
  await fit('web fiction source status');
  await click('#press-stats section:nth-of-type(' + (catalogs.indexOf(boards[1]) + 1) + ') button');
  await $('#periodical-info').waitFor({ state: 'hidden' });
  assert.equal(await $('#web-source').inputValue(), boards[1].name);
  await checkBooks(boards[1].items);
  const testGenres = ['历史', '都市', '悬疑', '言情', '同人', '纯爱'];
  const board = boards.find((s) => s.items.some((b) => testGenres.includes(b.kind)));
  assert.ok(board, 'ranking with a named genre');
  const names = await page.locator('#web-source option').allTextContents();
  assert.ok(boards.every((b) => names.includes(b.name)));
  await $('#web-source').selectOption({ index: 0 });
  const completed = allBooks.filter((b) => b.status === '已完结');
  assert.ok(completed.length);
  await $('#web-status').selectOption({ label: '已完结' });
  await checkBooks(completed);
  await $('#web-status').selectOption({ index: 0 });
  await $('#web-source').selectOption({ label: board.name });
  await checkBooks(board.items);
  assert.equal(await $('.web-note a').getAttribute('href'), board.url);
  await fit('web fiction ranking');
  const genreNames = await page.locator('.web-genre').allTextContents();
  const sampleGenre = testGenres.find((g) => genreNames.includes(g) && board.items.some((b) => b.kind === g));
  assert.ok(sampleGenre);
  await click('.web-genre:has-text("' + sampleGenre + '")');
  assert.equal(await text('.web-genre[aria-pressed=true]'), sampleGenre);
  const filtered = await checkBooks(board.items.filter((b) => b.kind.includes(sampleGenre)));
  await fit('web fiction genre');
  const novel = filtered[0];
  await $('#shelf-search').fill(novel.author);
  assert.equal(await $('#search').inputValue(), novel.author);
  const matches = await checkBooks(filtered.filter((b) => b.author === novel.author));
  assert.ok(matches.some((b) => b.id === novel.id));
  await $('#search').fill(novel.title);
  assert.equal(await text('.web-title'), novel.title);
  await click('.web-title');
  await $('#detail[open]').waitFor();
  assert.equal(await text('#detail-label'), '网文追更');
  assert.equal(await text('#detail-body h2'), novel.title);
  assert.equal(await text('#detail-body .lead'), novel.summary);
  if (novel.latest) assert.ok((await text('#detail-body')).includes(novel.latest));
  assert.equal(await $('#detail-body a.text-button').getAttribute('href'), board.url);
  assert.ok((await text('#detail-body')).includes(novel.author));
  assert.equal(await $('#detail-body a.resource-launch').getAttribute('href'), novel.url);
  await fit('web fiction details');
  await click('#close-detail');
  await click('.web-card .save');
  assert.equal(await $('.web-card .save').getAttribute('aria-pressed'), 'true');
  await click('.tabs [data-view=saved]');
  assert.equal(await text('#articles .article-title'), novel.title);
  await click('.tabs [data-view=books]');
  await selected('short');
  await click(button('novels'));
  await selected('novels');
  assert.equal(await $('#search').inputValue(), '');
  await click('.web-follow');
  assert.equal(await $('.web-follow').getAttribute('aria-pressed'), 'true');
  assert.equal(await webCards.count(), 1);
  assert.equal(await text('.web-title'), novel.title);
  assert.equal(await $('.web-card .save').getAttribute('aria-pressed'), 'true');
  await click('.web-card .save');
  assert.equal(await text('#save-count'), '0');
  await $('#library-panel .library-empty').waitFor();
  await click('#library-panel .press-refresh');
  assert.equal(await $('.web-follow').getAttribute('aria-pressed'), 'false');
  assert.equal(await webCards.count(), firstBatch.length);
  await $('#search').fill('unmatched-fiction-578b9d1bd');
  await $('#library-panel .library-empty').waitFor();
  assert.equal(await webCards.count(), 0);
  await click('#library-panel .press-refresh');
  assert.equal(await $('#search').inputValue(), '');
  assert.equal(await webCards.count(), firstBatch.length);
  if (width > 960) {
    await click('.tabs [data-view=all]');
    await click('#web-novels-link');
    await selected('novels');
    await checkBooks(allBooks);
  }
  console.log(
    'PASS',
    width,
    'px',
    active.length,
    'publishers',
    kinds.length,
    'genres',
    boards.length,
    'rankings, favorites and classic reader',
  );
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true });
  try {
    for (const width of [1440, 390, 320]) {
      const page = await browser.newPage({
        viewport: { width, height: width === 1440 ? 1000 : 844 },
        hasTouch: width < 500,
        isMobile: width < 500,
      });
      page.setDefaultTimeout(8000);
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      try {
        await exercise(page, width);
        assert.deepEqual(errors, []);
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
