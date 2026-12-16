// Run from the repository root with a local static server or pass a published URL.
const { chromium } = require('../work/domqa/node_modules/playwright-core');
const assert = require('node:assert/strict'),
  fs = require('node:fs');
const out = 'work/browser/';
const url = process.argv[2] || 'http://127.0.0.1:8786/';
const artifacts = process.argv.includes('--snapshots');
fs.mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true });
  const errors = [];
  try {
    for (const width of [1440, 390, 320]) {
      const page = await browser.newPage({
        viewport: { width, height: width === 1440 ? 1000 : 844 },
        hasTouch: width < 500,
      });
      page.on('pageerror', (e) => errors.length < 3 && errors.push(e.stack));
      page.setDefaultTimeout(10000);
      const $ = (s) => page.locator(s).first(),
        click = (s) => $(s).click(),
        txt = (s) => $(s).textContent();
      const state = () => page.evaluate(() => window.RizhiDay.backup());
      const shot = async (name) => {
        if (artifacts) await page.screenshot({ path: out + name + width + '.png' });
      };
      const top = async () => {
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
        await page.waitForTimeout(150);
      };
      // Exercise the packaged fallback with both live endpoints unavailable.
      await page.route('**/live.json*', (route) => route.abort());
      await page.route('https://commons.wikimedia.org/**', (route) => route.abort());
      await page.goto(url, { timeout: 45000 });
      await $('.news-card').waitFor({ timeout: 25000 });
      await page.waitForTimeout(1100);
      await shot('home');
      const checkWidth = async () =>
        assert.ok(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          'no horizontal overflow at ' + width,
        );
      await checkWidth();
      assert.ok(
        await page.evaluate(
          () =>
            document.querySelector('.calendar-date').getBoundingClientRect().right <
            document.querySelector('.cover-tools').getBoundingClientRect().left,
        ),
      );
      assert.ok(!(await $('#galaxy').isVisible()));
      await click('#sky-switch');
      assert.ok(await $('#galaxy').isVisible());
      console.log(width, 'Home', await txt('#count'), await txt('#resource-count'));
      await click('#sky-switch');
      assert.ok(!(await $('#galaxy').isVisible()));
      await page.reload();
      await $('.news-card').waitFor({ timeout: 25000 });
      assert.ok(!(await $('#galaxy').isVisible()));
      await click('#sky-switch');
      await page.waitForTimeout(400);
      const center = async (selector) => {
        const b = await $(selector).boundingBox();
        return [b.x + b.width / 2, b.y + b.height / 2];
      };
      const sky = await $('.signal-art').boundingBox();
      assert.equal(await page.locator('.waypoint').count(), 10);
      const step = sky.width / (width === 1440 ? 5 : 3);
      await page.mouse.move(sky.x + sky.width * 0.65, sky.y + sky.height * 0.48);
      await page.mouse.down();
      await page.mouse.move(sky.x + sky.width * 0.65 - step, sky.y + sky.height * 0.48, { steps: 8 });
      assert.ok(await $('.signal-art.swirling').count());
      await page.mouse.up();
      await page.waitForTimeout(550);
      assert.equal(await $('.tabs .active').getAttribute('data-view'), 'all');
      assert.equal(await $('.signal-art').getAttribute('data-offset'), '-1');
      await page.mouse.move(sky.x + sky.width * 0.5, sky.y + sky.height * 0.48);
      await page.mouse.wheel(0, 63);
      await page.waitForFunction(() => document.querySelector('.signal-art').dataset.offset === '-2');
      assert.equal(await $('.signal-art').getAttribute('data-offset'), '-2');
      assert.ok(await page.evaluate(() => window.scrollY > 0));
      await top();
      await click('#explore-enter');
      await page.locator('dialog[open]').waitFor();
      await page.keyboard.press('Escape');
      const targets = {
        ai: 'ai',
        space: 'discover',
        novel: 'books',
        story: 'books',
        world: 'world',
        games: 'games',
        films: 'films',
        software: 'discover',
        workflow: 'discover',
        model: 'discover',
      };
      for (const [kind, view] of Object.entries(targets)) {
        const sel = '[data-explore=' + kind + ']';
        await top();
        for (let i = 0; i < 5 && (await $(sel).evaluate((b) => b.tabIndex < 0)); i++) {
          await click('#sky-next');
          await page.waitForTimeout(500);
        }
        assert.equal(await $(sel).evaluate((b) => b.tabIndex), 0);
        if (kind === 'model' || kind === 'films') {
          await page.mouse.move(...(await center('#explore-enter')));
          await page.mouse.down();
          await page.mouse.move(...(await center(sel)), { steps: 10 });
          await page.mouse.up();
        } else if (width < 500) {
          await $(sel).tap();
        } else {
          await click(sel);
        }
        await page.waitForTimeout(650);
        assert.equal(await $('.tabs .active').getAttribute('data-view'), view, kind);
        if (view === 'discover' && kind !== 'space')
          assert.equal(await $('[data-kind=' + kind + ']').getAttribute('aria-pressed'), 'true');
        if (kind === 'space') assert.equal(await $('#resource-format').inputValue(), 'space');
        if (kind === 'story' || kind === 'novel')
          assert.equal(await txt('#section-filters .active'), kind === 'story' ? '每日故事' : '小说');
        assert.ok(await page.evaluate(() => window.scrollY > 0), kind);
        assert.ok(await $('.news-card').count(), kind);
        await checkWidth();
      }
      await shot('model');
      console.log(
        width,
        'PASS panorama drag, passive wheel, random reading, tap, click, ten destinations and drop',
      );
      if (width === 320) {
        await page.close();
        continue;
      }
      await $('#search').fill('WeMM-Embedding-Omni-9B');
      assert.match(await txt('#articles'), /用一句话找照片/);
      assert.doesNotMatch(await txt('#articles'), /向量|框架|参数|嵌入/);
      await click('.resource-card .article-title');
      assert.equal(await $('#detail-body details').evaluate((e) => e.open), false);
      await click('#close-detail');
      for (const [view, filter] of [
        ['world', '国内要闻'],
        ['games', '主机游戏'],
        ['films', '即将上映'],
        ['books', '小说'],
      ]) {
        await click('.tabs [data-view=' + view + ']');
        await page.locator('#section-filters').getByText(filter, { exact: true }).click();
        assert.ok(await $('.news-card').count(), view);
        await checkWidth();
      }
      await click('.tabs [data-view=all]');
      await top();
      await click('#sky-switch');
      await $('#quote-source').selectOption('唐诗');
      const initial = await state();
      for (const mode of ['quote', 'wall']) {
        await click('#' + mode + '-next');
        if (mode === 'wall')
          await page.waitForFunction((id) => window.RizhiDay.backup().wall.id !== id, initial.wall.id);
        assert.notEqual((await state())[mode].id, initial[mode].id);
        await click('#' + mode + '-history');
        assert.ok((await page.locator('.day-row').count()) >= 2);
        await click('.day-actions button:first-child');
        await page.getByText('固定当前', { exact: true }).click();
        await page.getByText('喜欢的', { exact: true }).click();
        assert.equal(await page.locator('.day-row').count(), 1);
        await page.getByText('往期推荐', { exact: true }).click();
        assert.equal(await page.locator('.day-row').count(), 12);
        const date = (await txt('.day-row:nth-of-type(5) small')).slice(0, 10);
        await $('.day-tabs input').fill(date);
        assert.equal(await page.locator('.day-row').count(), 1);
        await page.getByText('看过的', { exact: true }).click();
        await shot(mode);
        assert.ok(await $('#day-dialog').evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
        await click('#day-close');
      }
      const pinned = await state();
      await page.reload();
      await $('.news-card').waitFor({ timeout: 25000 });
      for (const mode of ['quote', 'wall']) {
        assert.equal((await state())[mode].id, pinned[mode].id);
        assert.ok((await state())[mode].pinned);
        await click('#' + mode + '-history');
        await page
          .locator('.day-row')
          .nth(1)
          .getByText(mode === 'wall' ? '用这张' : '用这句')
          .click();
        if (mode === 'wall')
          await page.waitForFunction((id) => window.RizhiDay.backup().wall.id === id, initial.wall.id);
        assert.equal((await state())[mode].id, initial[mode].id);
      }
      if (width === 1440) {
        await click('#wall-view');
        assert.ok(await $('#day-body>img').isVisible());
        await click('#day-close');
        await $('#wall-source').selectOption('日知插画');
        await click('#wall-view');
        const [file] = await Promise.all([
          page.waitForEvent('download'),
          page.getByText('下载 4K 壁纸', { exact: true }).click(),
        ]);
        const buffer = fs.readFileSync(await file.path());
        assert.deepEqual([buffer.readUInt32BE(16), buffer.readUInt32BE(20)], [3840, 2160]);
        await click('#day-close');
        console.log('PASS actual wallpaper download', buffer.length);
        await click('#wall-history');
        await page.locator('.day-row').nth(1).getByText('用这张').click();
        await page.waitForFunction((id) => window.RizhiDay.backup().wall.id === id, initial.wall.id);
        const [backup] = await Promise.all([page.waitForEvent('download'), click('#export')]);
        const record = JSON.parse(fs.readFileSync(await backup.path(), 'utf8'));
        assert.equal(record.daily.wall.id, initial.wall.id);
        assert.equal(record.daily.quote.likes.length, 1);
        await page.evaluate(() => localStorage.clear());
        await page.reload();
        await $('.news-card').waitFor({ timeout: 25000 });
        await $('#import').setInputFiles(await backup.path());
        await $('#toast').waitFor();
        assert.match(await txt('#toast'), /已导入/);
        assert.equal((await state()).wall.likes[0], pinned.wall.id);
      }
      console.log(width, 'PASS categories, plain models, history, pin, apply, likes, dates');
      if (width === 1440) {
        await top();
        await click('#sky-switch');
        await page.evaluate(() => {
          const lines = Object.values(window.RizhiReading.quotes).flat();
          document.querySelector('#quote-text').textContent = lines.sort(
            (a, b) => b[0].length - a[0].length,
          )[0][0];
          document.querySelector('#quote-by').textContent = '李白《宣州谢朓楼饯别校书叔云》 · 已固定';
        });
        for (const testWidth of [861, 940, 1081, 1190, 1440, 1600]) {
          await page.setViewportSize({ width: testWidth, height: 900 });
          await page.waitForTimeout(100);
          const separate = await page.evaluate(() => {
            const rect = (s) => document.querySelector(s).getBoundingClientRect();
            return (
              rect('.verse').right < rect('.signal-art').left &&
              rect('.verse').top > rect('.star-preview').bottom
            );
          });
          assert.ok(separate, 'independent hit areas for long quotes and constellations at ' + testWidth);
        }
      }
      await page.close();
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
