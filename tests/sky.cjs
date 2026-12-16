// Exercise the actual compositor, not just class names. Run with a static server.
const { chromium } = require('../work/domqa/node_modules/playwright-core');
const assert = require('node:assert/strict');
const url = process.argv[2] || 'http://127.0.0.1:8786/';
(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true });
  const errors = [];
  try {
    for (const touch of [false, true]) {
      const page = await browser.newPage({
        viewport: touch ? { width: 390, height: 860 } : { width: 1440, height: 970 },
        hasTouch: touch,
        isMobile: touch,
      });
      page.setDefaultTimeout(15000);
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('.news-card');
      await page.waitForTimeout(1200);
      const cover = await page.locator('.cover').boundingBox();
      const channel = async (key) => {
        const actual = await page.evaluate(() => [
          document.querySelector('.tabs .active').dataset.view,
          document.querySelector('[aria-current="true"][data-channel]').dataset.channel,
          document.querySelector('[aria-pressed="true"][data-sky-jump]').dataset.skyJump,
          document.getElementById('articles').dataset.view,
        ]);
        assert.deepEqual(actual, [key, key, key, key]);
      };
      const ticks = page.locator('[data-sky-jump]');
      const views = await page
        .locator('.tabs [data-view]')
        .evaluateAll((nodes) => nodes.map((n) => n.dataset.view));
      assert.deepEqual(await ticks.evaluateAll((nodes) => nodes.map((n) => n.dataset.skyJump)), views);
      assert.equal(views.length, 10);
      if (touch) {
        const client = await page.context().newCDPSession(page);
        const swipe = async (dx, dy, y = 0.36, cancel = false) => {
          const x = cover.x + cover.width * 0.54,
            top = cover.y + cover.height * y;
          const send = (type, i) =>
            client.send('Input.dispatchTouchEvent', {
              type,
              touchPoints: i == null ? [] : [{ x: x + (dx * i) / 10, y: top + (dy * i) / 10 }],
            });
          await send('touchStart', 0);
          for (let i = 1; i <= 10; i++) await send('touchMove', i);
          await send(cancel ? 'touchCancel' : 'touchEnd');
          await page.waitForTimeout(460);
        };
        await swipe(-105, 6);
        await channel('ai');
        await swipe(-105, 6, 0.36, true);
        await channel('ai');
        await swipe(108, 2, 0.57);
        await channel('all');
        await swipe(-184, 6);
        await channel('world');
        await page.tap('[data-sky-jump=saved]');
        await channel('saved');
        await page.tap('[data-sky-jump=all]');
        await channel('all');
        assert.equal(await page.evaluate(() => scrollY), 0);
        await swipe(2, -122);
        await channel('all');
        assert.ok(await page.evaluate(() => scrollY > 0));
        console.log('PASS touch swipe, cancel, swipe across labels and native vertical scroll');
      } else {
        const frame = () =>
          page.locator('#galaxy').evaluate((c) => {
            const small = document.createElement('canvas');
            small.width = 240;
            small.height = 96;
            const context = small.getContext('2d');
            context.drawImage(c, 0, 0, 240, 96);
            return Array.from(context.getImageData(0, 0, 240, 96).data.filter((_, i) => i % 4 === 2));
          });
        const before = await frame();
        assert.ok(before.filter((v) => v > 125).length > 260, 'visible spiral arms');
        await page.waitForTimeout(350);
        assert.notDeepEqual(before, await frame(), 'default animation');
        await page.mouse.move(cover.x + cover.width * 0.18, cover.y + cover.height * 0.45);
        await page.waitForTimeout(360);
        const hover = await frame();
        // Local blue glow in an otherwise quiet area on the left.
        const brightness = (pixels) =>
          pixels.reduce(
            (sum, v, i) => sum + (Math.hypot((i % 240) - 43, Math.floor(i / 240) - 43) < 11 ? v : 0),
            0,
          );
        assert.ok(brightness(hover) > brightness(before) * 1.4, 'pointer affects the nearby dust');
        await page.click('#sky-pause');
        await page.waitForTimeout(150);
        const paused = await frame();
        await page.waitForTimeout(250);
        assert.deepEqual(paused, await frame(), 'pause stops the scene');
        await page.click('#sky-pause');
        // During a long drag the label under the finger follows every reversal,
        // but a single reader update is dispatched only after release.
        await page.evaluate(() => {
          window.viewChanges = [];
          document.addEventListener('rizhi:view', (e) => window.viewChanges.push(e.detail));
        });
        const strip = await page.locator('#sky-channels').boundingBox();
        const pitch = strip.width / 5;
        const x = cover.x + cover.width * 0.68;
        const y = cover.y + cover.height * 0.36;
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x - pitch * 4, y, { steps: 10 });
        await page.waitForSelector('.selected[data-sky-jump=films]');
        await channel('all');
        await page.mouse.move(x + pitch, y, { steps: 8 });
        await page.waitForSelector('.selected[data-sky-jump=saved]');
        await page.mouse.move(x - pitch * 3.2, y, { steps: 8 });
        await page.waitForSelector('.selected[data-sky-jump=games]');
        const target = await page.locator('#sky-channels [data-channel=games]').boundingBox();
        assert.ok(Math.abs(target.x + target.width / 2 - (strip.x + strip.width / 2 - pitch * 0.2)) < 2);
        assert.deepEqual(await page.evaluate(() => window.viewChanges), []);
        await page.mouse.up();
        await channel('games');
        assert.deepEqual(await page.evaluate(() => window.viewChanges), ['games']);
        await page.mouse.down();
        await page.mouse.move(x - pitch * 3.2 - 36, y);
        await page.mouse.up();
        await channel('films');
        await page.click('[data-sky-jump=archive]');
        await channel('archive');
        await page.keyboard.press('Home');
        await channel('all');
        assert.equal(await page.evaluate(() => scrollY), 0);
        console.log(
          'PASS live multi-channel drag, reversal, wraparound, one commit, flick and direct selection',
        );
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.waitForTimeout(230);
        const still = await frame();
        await page.mouse.move(400, 300);
        await page.waitForTimeout(220);
        assert.deepEqual(still, await frame(), 'system motion preference respected');
        const name = page.locator('[aria-current=true][data-channel]');
        const center = await name.boundingBox();
        await page.mouse.move(center.x + center.width * 0.5, center.y + center.height * 0.5);
        await page.mouse.down();
        await page.mouse.move(center.x - 76, center.y + center.height * 0.5, { steps: 8 });
        await page.mouse.up();
        await channel('ai');
        assert.equal(await page.evaluate(() => scrollY), 0, 'drag across a button does not fire its click');
        await name.press('ArrowLeft');
        await channel('all');
        await name.press('ArrowLeft');
        await channel('saved');
        await name.press('ArrowRight');
        await channel('all');
        console.log('PASS motion, hover, pause, reduced motion, drag across a name, keyboard wrap');
      }
      await page.close();
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(
    e.message.slice(0, 600),
    e.stack.split('\n').filter((line) => line.includes('sky.cjs')),
  );
  process.exitCode = 1;
});
