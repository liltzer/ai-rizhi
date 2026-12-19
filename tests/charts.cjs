// Start site/ on port 8786 or pass a deployment URL.
const { chromium } = require('../work/domqa/node_modules/playwright-core');
const assert = require('node:assert/strict');
const target = new URL(process.argv[2] || 'http://127.0.0.1:8786/');
target.searchParams.set('view', 'discover');
(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true });
  try {
    for (const width of [1440, 390, 320]) {
      const p = await browser.newPage({
        viewport: { width, height: 890 },
        hasTouch: width < 500,
        isMobile: width < 500,
        locale: 'zh-CN',
      });
      const errors = [];
      p.on('pageerror', (e) => errors.push(e.message));
      p.setDefaultTimeout(15000);
      const $ = (s) => p.locator(s).first(),
        click = async (s) => $(s).click();
      const cards = p.locator('.resource-card');
      const check = async (mode) => {
        const brand = ['stars', 'forks', 'gh-hot'].includes(mode)
          ? 'GitHub'
          : ['downloads', 'likes', 'hf-hot'].includes(mode)
            ? 'Hugging Face'
            : null;
        const rows = await cards.evaluateAll((ns) =>
          ns.map((c) => [
            Number(c.dataset.metric),
            c.querySelector('.company').textContent,
            Number(c.querySelector('.rank-no')?.textContent),
            c.querySelector('.rank-facts .prime')?.textContent,
          ]),
        );
        assert.ok(rows.length > 1, mode);
        rows.forEach(([v, platform, no, metric], i) => {
          assert.ok(metric && Number.isFinite(v) && v >= 0, mode + ' ' + JSON.stringify(rows[i]));
          assert.equal(no, i + 1);
          if (brand) assert.equal(platform, brand);
          if (i) assert.ok(rows[i - 1][0] >= v, mode + ' order');
        });
        assert.ok(
          await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
          mode + ' ' + width,
        );
      };
      await p.goto(target.href, { waitUntil: 'domcontentloaded' });
      await $('#pick-info').waitFor();
      const pick = () => $('#pick-stage').getAttribute('data-pick');
      const initial = await pick();
      await click('.pick-nav button:nth-child(2)');
      assert.notEqual(await pick(), initial);
      await click('.pick-nav button:first-child');
      assert.equal(await pick(), initial);
      await click('.pick-nav button:nth-child(3)');
      assert.equal(await $('.pick-nav button:nth-child(3)').getAttribute('aria-pressed'), 'true');
      const titles = () => p.locator('.resource-card .article-title').allTextContents(),
        before = await titles();
      await click('#rotate-shelf');
      assert.notDeepEqual(await titles(), before);
      await click('#browse-projects');
      assert.ok(await $('#load-more').isVisible());
      assert.equal(await p.locator('.shelf-heading').count(), 0);
      for (const mode of ['stars', 'forks', 'fresh', 'updated', 'gh-hot', 'hf-hot', 'downloads', 'likes']) {
        if (mode === 'hf-hot') await click('[data-platform="Hugging Face"]');
        await click('[data-rank="' + mode + '"]');
        await check(mode);
        if (mode === 'stars') {
          const n = await cards.count();
          await click('#load-more');
          assert.ok((await cards.count()) > n);
          await check(mode);
          await click('.resource-card .save');
          assert.equal(await $('.resource-card .save').getAttribute('aria-pressed'), 'true');
          await click('.resource-card .article-title');
          await $('#detail[open]').waitFor();
          assert.match(await $('#detail-body').textContent(), /星标/);
          await click('#close-detail');
          await click('[data-purpose="games"]');
          await check(mode);
          await click('[data-purpose="all"]');
        }
        if (mode === 'downloads') {
          await click('#license-filter');
          await check(mode);
          await click('#license-filter');
          await click('.resource-card .article-title');
          assert.match(await $('#detail-body').textContent(), /近月下载/);
          await click('#close-detail');
        }
      }
      await click('#clear-resource');
      await $('#pick-info').waitFor();
      assert.deepEqual(errors, []);
      console.log(
        width,
        'PASS platform filters, ranking order, pagination, rotating projects, saving and details',
      );
      await p.close();
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
