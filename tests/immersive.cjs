// Browser checks for both a local checkout and a published Pages build.
// Run node tests/immersive.cjs http://127.0.0.1:8794/
const assert = require('node:assert/strict');
const { chromium } = require('../work/domqa/node_modules/playwright-core');
const base = new URL(process.argv[2] || 'http://127.0.0.1:8794/');
const origin = base.origin;
function site(args) {
  const u = new URL(base);
  for (const [k, v] of Object.entries(args)) u.searchParams.set(k, v);
  return u.href;
}
(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true });
  const errors = [];
  try {
    for (const width of (process.env.SIZES || '1440,390,320').split(',').map(Number)) {
      const mobile = width < 680;
      const page = await browser.newPage({
        viewport: { width, height: mobile ? 790 : 950 },
        isMobile: mobile,
        hasTouch: mobile,
        colorScheme: width === 390 ? 'dark' : 'light',
        locale: 'zh-CN',
      });
      const $ = (sel) => page.locator(sel).first(),
        click = (sel) => $(sel).click(),
        txt = (sel) => $(sel).innerText(),
        key = (k) => page.keyboard.press(k);
      page.setDefaultTimeout(15000);
      page.on('pageerror', (e) => errors.push(e.message));
      await page.route('**/*', (r) =>
        /^(blob|data):/.test(r.request().url()) || new URL(r.request().url()).origin === origin
          ? r.continue()
          : r.abort(),
      );
      const size = async () =>
        assert(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
          'outer width at ' + width,
        );
      const sleepTurn = () => page.waitForFunction(() => !document.querySelector('.rd-turn'));
      const textPage = () => page.waitForSelector('#ink-reader[open] .rd-view .rd-heading');
      const image = () =>
        page.waitForFunction(
          () => document.querySelector('#ink-reader[open] .rd-view img')?.naturalWidth > 5,
        );
      const settings = async (mode, paper) => {
        await click('.rd-prefs');
        assert.equal(await page.locator('.rd-mode button').count(), 5);
        assert.equal(await page.locator('.rd-colors button').count(), 6);
        await click('.rd-mode [data-value="' + mode + '"]');
        if (paper) await click('.rd-colors [data-paper="' + paper + '"]');
        await key('Escape');
        assert(await $('#ink-reader').isVisible(), 'close panel');
        assert.equal(await $('#ink-reader').getAttribute('data-mode'), mode);
      };
      await page.goto(site({ view: 'books', room: 'novels' }), { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#native-shelf .shelf-item');
      assert((await page.locator('#native-shelf .shelf-item').count()) >= 14);
      assert.equal(await page.locator('iframe').count(), 0);
      await size();
      await $('#shelf-search').fill('西游记 第十回');
      await click('#native-shelf [data-edition="xiyou"]');
      await textPage();
      assert.match(await txt('.rd-heading h1'), /^第十回/);
      if (width >= 1080) {
        await settings('flip');
        await click('.rd-prefs');
        await click('.rd-spread [data-value=double]');
        await key('Escape');
        const bounds = await $('.rd-view').boundingBox(),
          x = bounds.x + bounds.width - 65,
          y = bounds.y + bounds.height * 0.38;
        assert(bounds.width > 920, 'wide reading area');
        for (const [length, expected] of [
          [24, 1],
          [305, 2],
        ]) {
          await page.mouse.move(x, y);
          await page.mouse.down();
          await page.mouse.move(x - length, y, { steps: 5 });
          await page.waitForTimeout(115);
          assert.equal(await page.locator('.rd-turn').count(), 3, 'two hinged faces and stationary page');
          assert(
            await page
              .locator('.rd-turn')
              .nth(1)
              .evaluate((e) => e.getAnimations()[0].playState === 'paused'),
          );
          await page.mouse.up();
          await sleepTurn();
          assert.equal(Number((await txt('.rd-pos')).split('/')[0]), expected);
        }
        // Focus mode and a succession of reflows must not move the reader backwards.
        const before = await txt('.rd-pos');
        await page.waitForTimeout(400);
        const focusPoint = [bounds.x + bounds.width / 2, y];
        await page.mouse.click(...focusPoint);
        await page.waitForSelector('#ink-reader.rd-focus');
        await page.mouse.click(...focusPoint);
        await page.waitForSelector('#ink-reader.rd-focus', { state: 'detached' });
        assert.equal(await txt('.rd-pos'), before, 'toolbar round trip');
        await click('.rd-prefs');
        for (const n of ['25', '29', '18', '21']) await $('.rd-slider input[aria-label=字号]').fill(n);
        await key('Escape');
        assert.equal(await txt('.rd-pos'), before, 'font size round trip');
        await key('End');
        assert(
          await $('.rd-view').evaluate((e) => Math.abs(e.scrollWidth - e.scrollLeft - e.clientWidth) <= 1),
          'last spread aligned',
        );
        await key('Home');
        await click('.rd-prefs');
        await click('.rd-spread [data-value=single]');
        await key('Escape');
      }
      await click('.rd-exit');
      await $('#shelf-search').fill('');
      await click('#open-finder');
      await $('#desk-query').fill('西游记 10');
      await page.waitForFunction(() =>
        document.querySelector('.find-result')?.textContent.includes('老龙王'),
      );
      await key('Enter');
      await textPage();
      assert.match(await txt('.rd-heading h1'), /^第十回/);
      await key('ArrowRight');
      await sleepTurn();
      const first = await txt('.rd-pos');
      assert.match(first, /^2 \/ /);
      await click('.rd-mark');
      assert.equal(await $('.rd-mark').getAttribute('aria-pressed'), 'true');
      await settings('flip', 'bamboo');
      assert.equal(
        await $('#ink-reader').evaluate((el) => el.style.getPropertyValue('--rd-paper')),
        '#e1ece2',
      );
      await key('ArrowRight');
      await sleepTurn();
      assert.match(await txt('.rd-pos'), /^3 \/ /);
      await click('.rd-contents');
      await click('.rd-pane .rd-options button:nth-child(2)');
      await click('.rd-pane .rd-list:not([hidden]) button');
      assert.equal(await txt('.rd-pos'), first, 'bookmark should return to page 2');
      await click('.rd-exit');
      await page.reload({ waitUntil: 'domcontentloaded' });
      await click('#native-shelf [data-edition="xiyou"]');
      await textPage();
      assert.equal(await txt('.rd-pos'), first, 'resume after reload');
      assert.match(await txt('.rd-heading h1'), /^第十回/);
      assert.equal(await $('#ink-reader').getAttribute('data-mode'), 'flip');
      await size();
      await settings('fade');
      const view = await $('.rd-view').boundingBox();
      if (mobile) {
        const cdp = await page.context().newCDPSession(page);
        const touch = (type, x) =>
          cdp.send('Input.dispatchTouchEvent', {
            type,
            touchPoints: x == null ? [] : [{ x, y: view.y + view.height * 0.6 }],
          });
        await touch('touchStart', view.x + view.width * 0.8);
        for (let t = 1; t < 8; t++) await touch('touchMove', view.x + view.width * (0.8 - t * 0.08));
        await touch('touchEnd');
        await sleepTurn();
      } else {
        await page.mouse.move(view.x + view.width / 2, view.y + view.height / 2);
        await page.mouse.wheel(0, 124);
        await page.waitForTimeout(340);
      }
      assert.match(await txt('.rd-pos'), /^3 \/ /, 'wheel or swipe');
      await settings('snap');
      await key('ArrowRight');
      assert.match(await txt('.rd-pos'), /^4 \/ /);
      await settings('scroll');
      await page.waitForTimeout(240);
      assert(await $('.rd-view').evaluate((e) => e.scrollTop > 0), 'kept place entering scroll mode');
      await click('.rd-prefs');
      await click('[data-value="sans"]');
      await $('.rd-slider input[aria-label=字号]').fill('25');
      await $('.rd-picker input').fill('#253446');
      await key('Escape');
      assert.equal(
        await $('#ink-reader').evaluate((el) => el.style.getPropertyValue('--rd-paper')),
        '#253446',
      );
      await page.mouse.click(view.x + view.width / 2, view.y + view.height / 2);
      await page.waitForSelector('#ink-reader.rd-focus');
      assert((await $('.rd-view').boundingBox()).height > view.height, 'immersive mode uses more space');
      await key('Escape');
      await click('.rd-contents');
      await page.locator('.rd-list:not([hidden]) button').nth(99).click();
      assert.match(await txt('.rd-heading h1'), /^第一百回/);
      await key('End');
      await page.waitForTimeout(210);
      assert(await $('.rd-next').isDisabled(), 'cannot go past end');
      await click('.rd-contents');
      await click('.rd-credits-btn');
      assert.ok((await $('.rd-external').getAttribute('href')).startsWith('https://zh.wikisource.org/'));
      await key('Escape');
      await click('.rd-exit');
      await click('button[data-room=short]');
      await click('.micro-all');
      await textPage();
      assert.match(await txt('.rd-pane .rd-options'), /19/);
      await key('Escape');
      await click('.rd-exit');
      await click('button[data-room=comics]');
      await click('[data-edition=pepper]');
      await image();
      await size();
      assert.equal(await $('#ink-reader').getAttribute('data-kind'), 'comic');
      await settings('slide', 'white');
      await key('Home');
      const src = await $('.rd-view img').getAttribute('src');
      await key('ArrowRight');
      await sleepTurn();
      await image();
      assert.notEqual(await $('.rd-view img').getAttribute('src'), src);
      await click('.rd-prefs');
      await click('[data-value=width]');
      await $('.rd-slider input[aria-label=缩放]').fill('135');
      await key('Escape');
      await image();
      assert(
        await $('.rd-view').evaluate(
          (el) => el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth,
        ),
        'zoomed page can be panned',
      );
      await settings('scroll');
      await image();
      assert((await page.locator('.rd-body img').count()) > 1);
      await click('.rd-exit');
      await click('[data-edition=xkcd]');
      await image();
      await click('.rd-contents');
      await click('.rd-credits-btn');
      assert.match(await txt('.rd-pane'), /非商业/);
      await key('Escape');
      await click('.rd-exit');
      const record = await page.evaluate(() => window.RizhiReader.backup());
      assert.equal(record.marks.xiyou.length, 1);
      assert(!JSON.stringify(record).includes('local-'));
      await page.evaluate(() => {
        localStorage.removeItem('rizhi-reader-1-marks');
        localStorage.removeItem('rizhi-reader-1-places');
      });
      await page.goto(site({ view: 'books', room: 'novels', edition: 'volume-呐喊', chapter: 14 }), {
        waitUntil: 'domcontentloaded',
      });
      await textPage();
      assert.equal(await txt('.rd-heading h1'), '社戏');
      await click('.rd-exit');
      await page.evaluate((b) => {
        window.RizhiReader.restore(b);
        window.RizhiReader.restore(b);
      }, record);
      assert.equal(
        await page.evaluate(() => window.RizhiReader.backup().marks.xiyou.length),
        1,
        'merge is idempotent',
      );
      assert.deepEqual(errors, []);
      console.log(
        'PASS',
        width,
        'global + chapter search, modes, paper, bookmark, restore, text and illustrated originals',
      );
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
