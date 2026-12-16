// Run with the real feed on a local server or against a public Pages release.
const { chromium } = require('../work/domqa/node_modules/playwright-core');
const assert = require('node:assert/strict');
const url = process.argv[2] || 'http://127.0.0.1:8786/';
(async () => {
  const b = await chromium.launch({ channel: 'msedge', headless: true });
  const errors = [];
  try {
    for (const width of [1440, 390]) {
      const page = await b.newPage({
        viewport: { width, height: width === 390 ? 910 : 1030 },
        locale: 'zh-CN',
        hasTouch: width === 390,
        colorScheme: width === 1440 ? 'dark' : 'light',
      });
      page.on('pageerror', (e) => errors.push(e.message));
      page.setDefaultTimeout(25000);
      const q = (s) => page.locator(s).first();
      const wall = () => page.evaluate(() => window.RizhiDay.backup().wall);
      const wait = () =>
        page.waitForFunction(
          () =>
            document.querySelector('#wall-photo img')?.naturalWidth &&
            window.RizhiLive.candidates().length &&
            !document.querySelector('#feed-refresh').disabled,
        );
      const ids = () => page.locator('#stack .print').evaluateAll((bs) => bs.map((b) => b.dataset.id));
      const slide = async (s, dx) => {
        const r = await q(s).boundingBox();
        const x = r.x + r.width * 0.5,
          y = r.y + r.height * 0.5;
        await page.mouse.move(x, y);
        await page.waitForTimeout(480);
        await page.mouse.down();
        await page.mouse.move(x + dx, y, { steps: 12 });
        await page.mouse.up();
        await page.waitForTimeout(600);
      };
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 50000 });
      await q('.cover.starlit #galaxy').waitFor();
      await q('#sky-switch').click();
      assert.ok(!(await q('#galaxy').isVisible()));
      await wait();
      assert.equal((await ids()).length, 3);
      await page.waitForFunction(() =>
        window.RizhiLive.candidates().some((id) => !window.RizhiGallery.get(id)?.local),
      );
      const first = await ids(),
        initial = (await wall()).id;
      if (width === 1440) await slide('#stack .print[data-place="1"]', -130);
      else await q('#print-next').tap();
      assert.notDeepEqual(await ids(), first);
      assert.equal((await wall()).id, initial);
      await q('#print-prev').click();
      await page.waitForTimeout(800);
      assert.deepEqual(await ids(), first);
      const picked = first[1];
      if (width === 390) await q('#stack [data-place="1"]').tap();
      else await q('#stack [data-place="1"]').click();
      await page.waitForFunction((id) => window.RizhiDay.backup().wall.id === id, picked);
      await q('#quiet').click();
      assert.ok(!(await q('#prints').isVisible()));
      await q('#quiet').click();
      await q('#feed-panel').click();
      assert.equal(await page.locator('#feed-state div').count(), 4);
      console.log(
        width,
        await q('#feed-message').textContent(),
        await q('#feed-state')
          .innerText()
          .then((s) => s.slice(0, 110)),
      );
      await q('#feed-panel').click();
      await q('#reel').scrollIntoViewIfNeeded();
      await slide('#reel', -150);
      assert.ok(await q('#reel').evaluate((e) => e.scrollLeft > 65));
      assert.equal((await wall()).id, picked);
      const id = await page.evaluate(() =>
        window.RizhiLive.candidates().find((id) => !window.RizhiGallery.get(id)?.local),
      );
      await q('#reel [data-id="' + id + '"]').click();
      await page.waitForFunction((id) => window.RizhiDay.backup().wall.id === id, id);
      assert.ok((await wall()).photos.some((p) => p.id === id));
      await q('#wall-like').click();
      await q('#wall-history').click();
      await page.getByText('固定当前', { exact: true }).click();
      await q('#day-close').click();
      const before = Number((await q('#wall-library').textContent()).match(/\d+/)[0]);
      await q('#feed-refresh').click();
      await wait();
      const after = Number((await q('#wall-library').textContent()).match(/\d+/)[0]);
      assert.ok(after >= before);
      assert.equal((await wall()).id, id);
      assert.ok((await wall()).pinned);
      console.log('real sync', before, '->', after, await q('#feed-message').textContent());
      await q('#wall-library').click();
      await q('#live-only').click();
      assert.ok(parseInt(await q('#gallery-count').textContent()) > 0);
      assert.equal(await q('#live-only').getAttribute('aria-pressed'), 'true');
      await q('#gallery-close').click();
      await page.evaluate(() => localStorage.removeItem('rizhi-feed-v1'));
      await page.route('**/live.json*', (route) => route.abort());
      await page.route('https://commons.wikimedia.org/**', (route) => route.abort());
      await page.reload({ waitUntil: 'domcontentloaded' });
      await wait();
      assert.ok(await q('.cover:not(.starlit) #prints').isVisible());
      assert.equal((await wall()).id, id);
      assert.ok((await wall()).likes.includes(id));
      assert.ok((await wall()).pinned);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      console.log('PASS', width, 'photo prints, sync, drag, pin, reload and history when both feeds fail');
      await page.close();
    }
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
