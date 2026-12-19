// Run against a local static server or pass the published site URL.
const { chromium } = require('../work/domqa/node_modules/playwright-core');
const assert = require('node:assert/strict');
const url = process.argv[2] || 'http://127.0.0.1:8786/';
const adult = '荤段子';

async function swipe(page, touch, dx) {
  const feature = page.locator('#book-feature');
  await feature.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const box = await feature.boundingBox();
  const x = box.x + (box.width - dx) / 2;
  const y = box.y + box.height * 0.41;
  if (touch) {
    const session = await page.context().newCDPSession(page);
    const send = (type, step) =>
      session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: step == null ? [] : [{ x: x + (dx * step) / 8, y }],
      });
    await send('touchStart', 0);
    for (let i = 1; i <= 8; i++) await send('touchMove', i);
    await send('touchEnd');
    await session.detach();
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y, { steps: 8 });
    await page.mouse.up();
  }
  assert.equal(await page.locator('dialog[open]').count(), 0, 'swiping must not open the reader');
}

async function exercise(page, width) {
  const touch = width < 500;
  const $ = (s) => page.locator(s).first();
  const click = (s) => (touch ? $(s).tap() : $(s).click());
  const text = (s) => $(s).textContent();
  const genre = (g) => '#section-filters [data-genre="' + g + '"]';
  const feature = () => text('#feature-read strong');
  const title = () => text('.reader-page h2');
  const font = () => $('.story-paragraph').evaluate((p) => parseFloat(getComputedStyle(p).fontSize));
  const count = async () => parseInt(await text('#count'), 10);
  const close = async () => {
    await click('#day-close');
    await $('#day-dialog').waitFor({ state: 'hidden' });
  };
  async function fit(stage) {
    const overflow = await page.evaluate(() => {
      const nodes = document.querySelectorAll(
        'html, #reading, #book-controls, #section-filters button, #day-dialog[open], .reader-bar, .story-turn',
      );
      return [...nodes]
        .filter((n) => n.clientWidth && n.scrollWidth > n.clientWidth + 1)
        .map((n) => [n.id || n.className || n.tagName, n.clientWidth, n.scrollWidth]);
    });
    assert.deepEqual(overflow, [], width + 'px horizontal overflow in ' + stage);
  }
  await page.route('**/live.json*', (route) => route.abort());
  await page.route('https://commons.wikimedia.org/**', (route) => route.abort());
  const start = new URL(url);
  start.searchParams.delete('view');
  start.searchParams.delete('genre');
  start.hash = '';
  const visit = async (link) => {
    await page.goto(link.href, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await $('#articles .news-card').waitFor({ timeout: 25000 });
  };
  await visit(start);

  // Use the whole local catalog as the oracle, not a few lucky random draws.
  const { rows, daily } = await page.evaluate(() => {
    const { rows, daily } = window.RizhiBooks;
    return { rows, daily: daily.map((a) => a.id) };
  });
  const safe = rows.filter((a) => a.author),
    restricted = rows.filter((a) => a.category === adult);
  assert.ok(restricted.length);
  assert.ok(
    rows.every((a) => /^\d{4}-\d{2}-\d{2}$/.test(a.eventDate)),
    'backup-compatible inclusion dates',
  );
  assert.deepEqual(daily.sort(), safe.map((a) => a.id).sort());
  assert.equal(await page.locator('#articles [data-edition="' + adult + '"]').count(), 0);
  const teaser = await text('#story-open strong');
  assert.ok(safe.some((a) => a.title === teaser));
  if (!touch) {
    await click('#story-shuffle');
    const newTeaser = await text('#story-open strong');
    assert.notEqual(newTeaser, teaser);
    assert.ok(safe.some((a) => a.title === newTeaser));
  }
  await click('.tabs [data-view="books"]');
  await $('#book-feature').waitFor();
  assert.equal(await $(genre('全部')).getAttribute('aria-pressed'), 'true');
  assert.match(await text(genre(adult)), /18\+/);
  const firstPick = await feature();
  assert.ok(safe.some((a) => a.title === firstPick));
  await fit('default shelf');
  if (!touch) {
    while (await $('#load-more').isVisible()) {
      const before = await page.locator('#articles article').count();
      await click('#load-more');
      assert.ok((await page.locator('#articles article').count()) > before);
    }
    const ids = await page
      .locator('#articles [data-story]')
      .evaluateAll((cards) => cards.map((c) => c.dataset.story));
    assert.deepEqual(ids.sort(), safe.map((a) => a.id).sort());
    assert.equal(await page.locator('#articles .article-title').last().textContent(), firstPick);
    assert.equal(await count(), await page.locator('#articles article').count());
  }
  await $('#story-source').selectOption('朱自清散文');
  assert.equal(await count(), 5);
  assert.equal(
    await page
      .locator('#articles .story-credit span')
      .evaluateAll((ns) => ns.every((n) => n.textContent.includes('朱自清'))),
    true,
  );
  await click(genre('全部'));
  assert.equal(await $('#story-source').inputValue(), '');
  await click('#surprise');
  const picked = await title();
  assert.ok(safe.some((a) => a.title === picked));
  await click('.story-turn button:has-text("随机")');
  const next = await title();
  assert.notEqual(picked, next);
  assert.ok(safe.some((a) => a.title === next));
  await close();

  for (const g of [
    '白话小说',
    '志怪传奇',
    '散文随笔',
    '古代笑话',
    '小说',
    adult,
    'AI 旧作',
    '唐传奇',
    '公案推理',
  ]) {
    await click(genre(g));
    assert.equal(await $(genre(g)).getAttribute('aria-pressed'), 'true');
    const cards = await page
      .locator('#articles article')
      .evaluateAll((cards) => cards.map((c) => c.dataset.edition));
    assert.ok(cards.length && cards.every((value) => value === g), g + ' filter');
    assert.equal(await $('#book-feature').getAttribute('data-genre'), g);
    assert.equal(await $('#book-controls').isVisible(), g !== '小说');
    if (g !== '小说') assert.equal(await count(), rows.filter((a) => a.category === g).length);
    await fit(g);
  }
  const original = await feature();
  await click('#story-next');
  const second = await feature();
  assert.notEqual(original, second);
  await click('#story-prev');
  assert.equal(await feature(), original);
  await swipe(page, touch, -115);
  assert.equal(await feature(), second, 'left swipe');
  await swipe(page, touch, 115);
  assert.equal(await feature(), original, 'right swipe');
  await click('#feature-read');
  assert.equal(await title(), original);
  assert.match(await $('.original-note a').getAttribute('href'), /^https:\/\/zh\.wikisource\.org/);
  assert.match(await text('.original-credits'), /CC BY-SA 4.0/);
  assert.match(await text('.reader-bar small'), /明代无名氏/);
  assert.equal(
    await page
      .locator('.reader-text p')
      .allTextContents()
      .then((lines) => lines.join('\n')),
    await page.evaluate((name) => window.RizhiStoryTexts.find((t) => t.title === name).text, original),
  );
  assert.match(await text('#day-title'), /\d+ 字.*(半分钟内|约 \d+ 分钟)/);
  await fit('reader');
  if (!touch) {
    await page.keyboard.press('ArrowRight');
    assert.equal(await title(), second);
    await page.keyboard.press('ArrowLeft');
    assert.equal(await title(), original);
  }
  const size = await font();
  await click('[aria-label="增大字号"]');
  const bigger = await font();
  assert.ok(bigger > size);
  await click('[aria-label="减小字号"]');
  assert.equal(await font(), size);
  await click('[aria-label="增大字号"]');
  await click('.reader-save');
  assert.equal(await $('.reader-save').getAttribute('aria-pressed'), 'true');
  await click('.story-turn button:has-text("下一篇")');
  assert.equal(await title(), second);
  assert.equal(await font(), bigger);
  await click('.story-turn button:has-text("上一篇")');
  assert.equal(await title(), original);
  await close();
  const seen = rows.find((a) => a.title === original);
  const card = '#articles [data-story="' + seen.id + '"]';
  assert.equal(await text(card + ' .read-flag'), '看过');
  assert.equal(await $(card + ' .save').getAttribute('aria-pressed'), 'true');
  await click('#fresh-only');
  assert.equal(await $(card).count(), 0);
  const unread = await count();
  const third = await text('#articles .article-title');
  await click('#articles .article-title');
  await close();
  await page.waitForFunction(
    (n) => parseInt(document.querySelector('#count').textContent, 10) === n,
    unread - 1,
  );

  const alreadyRead = new Set([picked, next, original, second, third]);
  await $('#book-length').selectOption('60');
  await click(genre('古代笑话'));
  assert.equal(await $('#fresh-only').isChecked(), true);
  assert.equal(await $('#book-length').inputValue(), '60');
  assert.equal(
    await count(),
    safe.filter((a) => a.category === '古代笑话' && a.seconds <= 60 && !alreadyRead.has(a.title)).length,
  );
  await click(genre('小说'));
  assert.equal(await $('#book-controls').isVisible(), false);
  assert.equal(await count(), Number(await $(genre('小说')).getAttribute('data-count')));
  await click(genre('全部'));
  assert.equal(await $('#fresh-only').isChecked(), false);
  assert.equal(await $('#book-length').inputValue(), 'all');
  await click('#fresh-only');
  assert.equal(await count(), safe.length - alreadyRead.size, 'only unread local titles');
  assert.equal(await page.locator('#articles [data-edition="小说"]').count(), 0);
  await click('#fresh-only');
  for (const value of ['30', '60', 'long']) {
    await $('#book-length').selectOption(value);
    const expected = safe.filter((a) => (value === 'long' ? a.seconds > 60 : a.seconds <= Number(value)));
    assert.ok(expected.length);
    assert.equal(await count(), expected.length);
    const shown = await page
      .locator('#articles article')
      .evaluateAll((cards) => cards.map((n) => n.dataset.story));
    assert.ok(shown.length && shown.every((id) => expected.some((a) => a.id === id)), value + ' duration');
  }
  await click(genre('全部'));
  await $('#story-source').selectOption('彷徨');
  await click('#feature-read');
  const readingName = await title();
  await $('#day-dialog').evaluate((d) => (d.scrollTop = (d.scrollHeight - d.clientHeight) * 0.43));
  await page.waitForFunction(() => Object.values(window.RizhiBooks.backup().positions).includes(43));
  await close();
  await click('#feature-read');
  assert.equal(await title(), readingName);
  await click('.resume-original');
  const restored = await $('#day-dialog').evaluate((d) => d.scrollTop / (d.scrollHeight - d.clientHeight));
  assert.ok(Math.abs(restored - 0.43) < 0.01);
  await close();
  await click('#density [data-density="list"]');
  assert.equal(await $('#articles').getAttribute('data-density'), 'list');
  assert.equal(await $('#articles .jacket-art').isVisible(), false);
  await fit('compact list');

  // A pasted URL must not bypass the explicit choice of the restricted category.
  start.searchParams.set('view', 'books');
  start.searchParams.set('genre', adult);
  start.hash = restricted[0].id;
  await visit(start);
  await $('#book-feature').waitFor();
  assert.equal(await $(genre('全部')).getAttribute('aria-pressed'), 'true');
  assert.equal(await $('#day-dialog').isVisible(), false);
  assert.equal(await $('#articles').getAttribute('data-density'), 'list');
  await click('#density [data-density="cards"]');
  assert.equal(await $('#articles .jacket-art').isVisible(), true);
  await click(genre('公案推理'));
  assert.equal(await text(card + ' .read-flag'), '看过');
  await click('.tabs [data-view="saved"]');
  assert.equal(await count(), 1);
  await click(card + ' .article-title');
  assert.equal(await title(), original);
  assert.equal(await font(), bigger);
  await click('.reader-save');
  await close();
  assert.equal(await count(), 0);
  await click('.tabs [data-view="books"]');
  await click(genre(adult));
  await click('#articles .save');
  await click('.tabs [data-view="saved"]');
  assert.equal(await count(), 0);
  await click('#saved-adult');
  assert.equal(await count(), 1);
  assert.equal(await $('#articles [data-edition]').getAttribute('data-edition'), adult);
  await click('#saved-adult');
  assert.equal(await count(), 0);
  await click('.tabs [data-view="ai"]');
  await click('#digest-tabs button:nth-child(2)');
  assert.equal(await $('#digest-tabs button:nth-child(2)').getAttribute('aria-pressed'), 'true');
  assert.ok((await count()) > 0);
  await click('.tabs [data-view="books"]');
  await $('#search').fill('水印以上');
  await page.waitForFunction(() => document.querySelector('#articles [data-story]') === null);
  assert.equal(await count(), 0);
  await click(genre('AI 旧作'));
  assert.equal(await count(), 1);
  assert.equal(await text('#articles .article-title'), '水印以上');
  assert.equal(await $('#book-feature').isVisible(), false);
  await click('#articles .article-title');
  assert.match(await text('.original-note'), /AI/);
  await close();
  console.log(
    'PASS',
    width,
    'px',
    safe.length,
    'general stories, restricted category, filters, swipes, reader and saved state',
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
      page.on('pageerror', (error) => errors.push(error.message));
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
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
